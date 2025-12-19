# Additional Considerations & Enhancements

## 1. Database Migration & Schema Versioning

### Problem
- Schema changes over time (new columns, indexes, etc.)
- Need to upgrade existing databases
- Handle missing/corrupted databases

### Solution: Versioned Schema

```typescript
class HistoryDatabase {
  private readonly SCHEMA_VERSION = 2; // Increment on schema changes

  private initializeSchema(): void {
    // Check current version
    const currentVersion = this.getSchemaVersion();

    if (currentVersion === 0) {
      // New database
      this.createSchema();
      this.setSchemaVersion(this.SCHEMA_VERSION);
    } else if (currentVersion < this.SCHEMA_VERSION) {
      // Migrate
      this.migrateSchema(currentVersion, this.SCHEMA_VERSION);
    }
  }

  private migrateSchema(from: number, to: number): void {
    // Migration logic
    if (from === 1 && to === 2) {
      // Example: Add new column
      this.db.exec(`
        ALTER TABLE nodes ADD COLUMN metadata TEXT;
        CREATE INDEX IF NOT EXISTS idx_nodes_metadata ON nodes(metadata);
      `);
    }
    this.setSchemaVersion(to);
  }
}
```

**Settings**:
- `historyTree.database.autoMigrate` (default: true)
- `historyTree.database.backupBeforeMigrate` (default: true)

## 2. Backup & Recovery

### Problem
- Database corruption
- Accidental deletion
- Need to restore history

### Solution: Automatic Backups

```typescript
class HistoryDatabase {
  private backupDatabase(): void {
    const backupPath = `${this.dbPath}.backup`;
    const backup = this.db.backup(backupPath);

    backup.step(-1); // Backup entire database
    backup.finish();
  }

  // Rotate backups (keep last N)
  private rotateBackups(): void {
    const backups = fs.readdirSync(path.dirname(this.dbPath))
      .filter(f => f.endsWith('.backup'))
      .sort()
      .reverse();

    // Keep last 5 backups
    backups.slice(5).forEach(backup => {
      fs.unlinkSync(path.join(path.dirname(this.dbPath), backup));
    });
  }

  // Restore from backup
  restoreFromBackup(backupPath: string): void {
    // Close current DB
    this.db.close();

    // Copy backup to main DB
    fs.copyFileSync(backupPath, this.dbPath);

    // Reopen
    this.db = new Database(this.dbPath);
  }
}
```

**Settings**:
- `historyTree.backup.enabled` (default: true)
- `historyTree.backup.interval` (default: "daily" | "weekly" | "onSave")
- `historyTree.backup.keepCount` (default: 5)
- `historyTree.backup.location` (default: "same" | "custom")

## 3. Compression for Storage Efficiency

### Problem
- Large files with many edits = large database
- Diffs and content take space
- Need to optimize storage

### Solution: Compress Large Content

```typescript
import { gzipSync, gunzipSync } from 'zlib';

class HistoryDatabase {
  private compressContent(content: string): Buffer {
    if (content.length > 1024) { // Compress if > 1KB
      return gzipSync(Buffer.from(content, 'utf-8'));
    }
    return Buffer.from(content, 'utf-8');
  }

  private decompressContent(data: Buffer): string {
    try {
      // Try to decompress
      return gunzipSync(data).toString('utf-8');
    } catch {
      // Not compressed, return as-is
      return data.toString('utf-8');
    }
  }

  insertNode(node: HistoryNode): void {
    const compressedContent = node.content
      ? this.compressContent(node.content)
      : null;

    // Store compressed content
    this.db.prepare(`
      INSERT INTO nodes (id, uri, content, ...)
      VALUES (?, ?, ?, ...)
    `).run(node.id, node.uri, compressedContent, ...);
  }
}
```

**Settings**:
- `historyTree.compression.enabled` (default: true)
- `historyTree.compression.threshold` (default: 1024 bytes)
- `historyTree.compression.algorithm` (default: "gzip")

## 4. Export/Import Functionality

### Problem
- Users want to backup history
- Share history between workspaces
- Migrate to new machine

### Solution: Export/Import Commands

```typescript
// Export history for a file or workspace
async exportHistory(uri: vscode.Uri, format: 'json' | 'sql'): Promise<string> {
  const nodes = this.getFileNodes(uri.toString());

  if (format === 'json') {
    return JSON.stringify({
      version: 1,
      uri: uri.toString(),
      nodes: nodes.map(n => ({
        id: n.id,
        timestamp: n.timestamp,
        sequence: n.sequence,
        content: n.content,
        // ... other fields
      })),
    }, null, 2);
  } else {
    // SQL dump
    return this.exportSQL(uri);
  }
}

// Import history
async importHistory(filePath: string): Promise<void> {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

  const transaction = this.db.transaction(() => {
    for (const node of data.nodes) {
      this.insertNode(node);
    }
  });

  transaction();
}
```

**Commands**:
- `historyTree.export` - Export history
- `historyTree.import` - Import history
- `historyTree.exportWorkspace` - Export all workspace history

## 5. Multi-Editor Conflict Resolution

### Problem
- File open in multiple editors
- Changes from different editors
- Need to merge or track separately

### Solution: Editor-Aware Tracking

```typescript
interface HistoryNode {
  // ... existing fields
  editorId?: string; // Track which editor made the change
  sessionId?: string; // Track editing session
}

// Track active editors
private activeEditors = new Map<string, Set<string>>();

onDidChangeTextDocument(event: TextDocumentChangeEvent): void {
  const uri = event.document.uri.toString();
  const editorId = this.getActiveEditorId(uri);

  // Create node with editor context
  this.createNode({
    ...nodeData,
    editorId,
    sessionId: this.getSessionId(),
  });
}

// Show editor info in tree
getTreeItem(node: HistoryNode): vscode.TreeItem {
  const item = new vscode.TreeItem(label);

  if (node.editorId) {
    item.description = `Editor ${node.editorId}`;
  }

  return item;
}
```

**Settings**:
- `historyTree.tracking.trackEditor` (default: false)
- `historyTree.tracking.trackSession` (default: true)

## 6. Lazy Loading & Virtual Scrolling

### Problem
- Large files with thousands of edits
- Loading all nodes at once is slow
- UI becomes unresponsive

### Solution: Pagination & Virtual Scrolling

```typescript
class FileHistoryTreeProvider {
  // Load nodes in chunks
  getChildren(element?: HistoryNodeItem, limit = 50): HistoryNodeItem[] {
    if (!element) {
      // Root - load first N nodes
      return this.db.getFileNodes(this.uri, { limit, offset: 0 });
    }

    // Load children in chunks
    return this.db.getChildren(element.node.id, { limit, offset: 0 });
  }

  // Load more on demand
  async loadMore(parentId: string, offset: number): Promise<HistoryNodeItem[]> {
    return this.db.getChildren(parentId, { limit: 50, offset });
  }
}
```

**Settings**:
- `historyTree.ui.pageSize` (default: 50)
- `historyTree.ui.virtualScrolling` (default: true)
- `historyTree.ui.lazyLoad` (default: true)

## 7. Memory Management for Large Files

### Problem
- Reconstructing content from diffs requires memory
- Large files = large memory usage
- Need to limit memory footprint

### Solution: Streaming & Caching

```typescript
class HistoryDatabase {
  private contentCache = new LRUCache<string, string>({
    max: 100, // Cache 100 most recent nodes
    ttl: 1000 * 60 * 5, // 5 minutes
  });

  async reconstructContent(nodeId: string): Promise<string> {
    // Check cache first
    const cached = this.contentCache.get(nodeId);
    if (cached) {
      return cached;
    }

    // Reconstruct from snapshots + diffs
    const content = await this.reconstructFromSnapshots(nodeId);

    // Cache result
    this.contentCache.set(nodeId, content);

    return content;
  }

  // Clear cache when memory pressure
  clearCache(): void {
    this.contentCache.clear();
  }
}
```

**Settings**:
- `historyTree.cache.enabled` (default: true)
- `historyTree.cache.maxSize` (default: 100 nodes)
- `historyTree.cache.ttl` (default: 5 minutes)

## 8. Performance Monitoring & Analytics

### Problem
- Need to track performance
- Identify slow queries
- Monitor database size
- User feedback on issues

### Solution: Metrics Collection

```typescript
class HistoryDatabase {
  private metrics = {
    queryCount: 0,
    queryTime: 0,
    insertCount: 0,
    insertTime: 0,
    dbSize: 0,
  };

  getFileNodes(uri: string): HistoryNode[] {
    const start = Date.now();
    const result = this.db.prepare('SELECT * FROM nodes WHERE uri = ?').all(uri);
    const duration = Date.now() - start;

    this.metrics.queryCount++;
    this.metrics.queryTime += duration;

    // Log slow queries
    if (duration > 100) {
      this.logger.warn(`Slow query: getFileNodes took ${duration}ms`);
    }

    return result;
  }

  getMetrics() {
    return {
      ...this.metrics,
      avgQueryTime: this.metrics.queryTime / this.metrics.queryCount,
      dbSize: this.getDatabaseSize(),
    };
  }
}
```

**Settings**:
- `historyTree.metrics.enabled` (default: false)
- `historyTree.metrics.logSlowQueries` (default: true)
- `historyTree.metrics.slowQueryThreshold` (default: 100ms)

## 9. Error Handling & Recovery

### Problem
- Database corruption
- Disk full
- Permission errors
- Need graceful degradation

### Solution: Robust Error Handling

```typescript
class HistoryDatabase {
  private isCorrupted = false;

  getFileNodes(uri: string): HistoryNode[] {
    try {
      return this.db.prepare('SELECT * FROM nodes WHERE uri = ?').all(uri);
    } catch (error) {
      if (this.isCorruptionError(error)) {
        this.handleCorruption();
        return []; // Graceful degradation
      }
      throw error;
    }
  }

  private handleCorruption(): void {
    this.logger.error('Database corruption detected');
    this.isCorrupted = true;

    // Try to restore from backup
    const backups = this.findBackups();
    if (backups.length > 0) {
      this.restoreFromBackup(backups[0]);
      this.isCorrupted = false;
    } else {
      // Recreate database
      this.recreateDatabase();
    }
  }

  private recreateDatabase(): void {
    this.db.close();
    fs.renameSync(this.dbPath, `${this.dbPath}.corrupted`);
    this.db = new Database(this.dbPath);
    this.initializeSchema();
  }
}
```

## 10. Testing Strategy

### Problem
- Need to test database operations
- Test TTL cleanup
- Test migrations
- Test error scenarios

### Solution: Test Utilities

```typescript
// Test helper
class TestHistoryDatabase extends HistoryDatabase {
  constructor(testDbPath: string) {
    super(testDbPath);
  }

  // Override for testing
  getDatabasePath(): string {
    return this.testDbPath;
  }
}

// Test scenarios
describe('HistoryDatabase', () => {
  it('should cleanup expired nodes', () => {
    const db = new TestHistoryDatabase(':memory:');
    // Create expired node
    db.insertNode({ timestamp: Date.now() - 8 * 24 * 60 * 60 * 1000 });
    // Cleanup
    db.cleanupExpiredNodes();
    // Verify deleted
    expect(db.getFileNodes(uri)).toHaveLength(0);
  });
});
```

## 11. User Documentation & Help

### Problem
- Users need to understand features
- Troubleshooting guides
- Configuration help

### Solution: Comprehensive Help

```typescript
// Help command
vscode.commands.registerCommand('historyTree.help', () => {
  const helpDoc = `
# History Tree Help

## Features
- Complete file history tracking
- Tree visualization with branches
- TTL-based cleanup
- Export/import functionality

## Settings
- \`historyTree.ttl.days\`: How long to keep history
- \`historyTree.storage.location\`: Where to store database

## Troubleshooting
- Database corruption: Use restore command
- Performance issues: Reduce TTL or max entries
  `;

  vscode.workspace.openTextDocument({
    content: helpDoc,
    language: 'markdown',
  }).then(doc => vscode.window.showTextDocument(doc));
});
```

## 12. Incremental Snapshots Strategy

### Problem
- Reconstructing from diffs can be slow
- Need efficient snapshot strategy
- Balance storage vs reconstruction speed

### Solution: Smart Snapshot Strategy

```typescript
class HistoryDatabase {
  // Snapshot strategy:
  // 1. Every N changes
  // 2. On save
  // 3. On branch creation
  // 4. Periodically (every hour)

  shouldCreateSnapshot(node: HistoryNode, fileHistory: FileHistory): boolean {
    // Every 10 changes
    if (node.sequence % 10 === 0) return true;

    // On save
    if (node.isSaved) return true;

    // On branch creation
    if (node.branchId && !fileHistory.hasSnapshot(node.parentId)) {
      return true;
    }

    // Periodically (check last snapshot time)
    const lastSnapshot = fileHistory.getLastSnapshotTime();
    if (Date.now() - lastSnapshot > 60 * 60 * 1000) { // 1 hour
      return true;
    }

    return false;
  }
}
```

**Settings**:
- `historyTree.snapshots.interval` (default: 10 changes)
- `historyTree.snapshots.onSave` (default: true)
- `historyTree.snapshots.onBranch` (default: true)
- `historyTree.snapshots.periodic` (default: "1 hour")

## 13. Search & Filter Capabilities

### Problem
- Need to find specific states
- Filter by date, change type, etc.
- Search content in history

### Solution: Advanced Queries

```typescript
class HistoryDatabase {
  searchHistory(uri: string, query: {
    dateRange?: [number, number];
    changeReason?: TextDocumentChangeReason;
    content?: string; // Search in content
    savedOnly?: boolean;
  }): HistoryNode[] {
    let sql = 'SELECT * FROM nodes WHERE uri = ?';
    const params: any[] = [uri];

    if (query.dateRange) {
      sql += ' AND timestamp BETWEEN ? AND ?';
      params.push(query.dateRange[0], query.dateRange[1]);
    }

    if (query.changeReason) {
      sql += ' AND change_reason = ?';
      params.push(query.changeReason);
    }

    if (query.savedOnly) {
      sql += ' AND is_saved = 1';
    }

    if (query.content) {
      // Full-text search (requires FTS5 extension)
      sql += ' AND content MATCH ?';
      params.push(query.content);
    }

    return this.db.prepare(sql).all(...params);
  }
}
```

**Settings**:
- `historyTree.search.enableFullText` (default: false)
- `historyTree.search.maxResults` (default: 100)

## Summary of Additional Features

1. ✅ **Schema Versioning** - Handle migrations gracefully
2. ✅ **Backup & Recovery** - Protect user data
3. ✅ **Compression** - Optimize storage
4. ✅ **Export/Import** - User data portability
5. ✅ **Multi-Editor Support** - Track editor context
6. ✅ **Lazy Loading** - Handle large histories
7. ✅ **Memory Management** - Cache & limit memory
8. ✅ **Performance Monitoring** - Track & optimize
9. ✅ **Error Recovery** - Handle corruption gracefully
10. ✅ **Testing Strategy** - Ensure reliability
11. ✅ **User Documentation** - Help users
12. ✅ **Smart Snapshots** - Balance storage/speed
13. ✅ **Search & Filter** - Find specific states

These enhancements make the extension production-ready, user-friendly, and maintainable!
