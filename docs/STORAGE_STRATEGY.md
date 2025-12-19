# Storage Strategy & High-Performance Alternatives

## High-Performance Alternatives to SQLite

### Comparison Table

| Database | Speed | Bundle Size | Complexity | Node.js Support | Best For |
|----------|-------|-------------|------------|-----------------|----------|
| **SQLite (better-sqlite3)** | ⭐⭐⭐⭐ | ~500KB | Low | Excellent | **Our use case** ✅ |
| **LMDB** | ⭐⭐⭐⭐⭐ | ~200KB | Medium | Good (lmdb) | Key-value, read-heavy |
| **LevelDB** | ⭐⭐⭐⭐ | ~1MB | Medium | Good (level) | Key-value, write-heavy |
| **RocksDB** | ⭐⭐⭐⭐⭐ | ~5MB | High | Good (rocksdb) | Large scale, complex |
| **DuckDB** | ⭐⭐⭐⭐⭐ | ~10MB | Medium | Good | Analytics, OLAP |
| **UnQLite** | ⭐⭐⭐ | ~300KB | Low | Limited | Simple key-value |

### Detailed Analysis

#### 1. **LMDB (Lightning Memory-Mapped Database)**
- **Pros**:
  - Extremely fast (memory-mapped)
  - Small bundle size (~200KB)
  - ACID transactions
  - Zero-copy reads
- **Cons**:
  - Key-value only (no SQL, no relationships)
  - More complex API
  - Would need to build tree structure manually
  - Less mature Node.js bindings
- **Verdict**: ❌ Too complex for our tree structure needs

#### 2. **LevelDB / RocksDB**
- **Pros**:
  - Very fast writes
  - Good for large datasets
- **Cons**:
  - Key-value only (no SQL)
  - Larger bundle size
  - No relationships/joins
  - Would need custom tree implementation
- **Verdict**: ❌ Overkill, no SQL benefits

#### 3. **DuckDB**
- **Pros**:
  - Extremely fast analytics
  - SQL support
- **Cons**:
  - Large bundle size (~10MB)
  - Optimized for analytics, not our use case
  - Overkill for simple CRUD
- **Verdict**: ❌ Wrong tool for the job

#### 4. **SQLite (better-sqlite3)** ⭐
- **Pros**:
  - SQL queries (perfect for tree relationships)
  - Excellent performance for our use case
  - Small bundle (~500KB)
  - Mature, stable
  - ACID transactions
  - Indexes for fast queries
- **Cons**:
  - Single writer (but fine for our use case)
- **Verdict**: ✅ **Best choice**

## Storage Strategy: Single DB vs Multiple DBs

### Option 1: Single Global Database
```
~/.cursor/globalStorage/history-tree/history.db
```

**Pros**:
- ✅ Simple to manage
- ✅ Single file to backup
- ✅ Easy cross-workspace queries
- ✅ Better for analytics across all files

**Cons**:
- ❌ Can grow very large (all workspaces)
- ❌ Slower queries as it grows
- ❌ Harder to cleanup per-workspace
- ❌ No workspace isolation

### Option 2: Per-Workspace Database ⭐ RECOMMENDED
```
workspace/.vscode/history-tree.db
or
~/.cursor/workspaceStorage/{workspace-id}/history-tree.db
```

**Pros**:
- ✅ **Workspace isolation** (cleanup when workspace deleted)
- ✅ **Smaller databases** (faster queries)
- ✅ **Easy cleanup** (delete workspace = delete DB)
- ✅ **Better performance** (smaller = faster)
- ✅ **Privacy** (workspace data stays with workspace)

**Cons**:
- ❌ Multiple files to manage
- ❌ Can't query across workspaces easily

### Option 3: Per-File Database
```
~/.cursor/globalStorage/history-tree/{file-hash}.db
```

**Pros**:
- ✅ Smallest databases
- ✅ Fastest queries

**Cons**:
- ❌ Too many files (overhead)
- ❌ Complex file management
- ❌ Hard to query across files
- ❌ Overkill

### Option 4: Hybrid (Per-Workspace + Optional Global)
```
Workspace DB: workspace/.vscode/history-tree.db
Global DB: ~/.cursor/globalStorage/history-tree/global.db (optional)
```

**Pros**:
- ✅ Best of both worlds
- ✅ Workspace isolation + global analytics

**Cons**:
- ❌ More complex

## Recommendation: Per-Workspace Database ✅

**Use per-workspace databases** because:
1. **Isolation**: Each workspace has its own history
2. **Performance**: Smaller DBs = faster queries
3. **Cleanup**: Delete workspace = delete history
4. **Privacy**: Workspace data stays local
5. **Scalability**: Each workspace manageable size

## TTL Implementation Strategy

### TTL Options

#### Option 1: Query-Time Filtering
```typescript
// Filter expired nodes when querying
getFileNodes(uri: string): HistoryNode[] {
  const ttl = getTTLSetting(); // in milliseconds
  const cutoffTime = Date.now() - ttl;

  return this.db.prepare(`
    SELECT * FROM nodes
    WHERE uri = ? AND timestamp > ?
    ORDER BY sequence
  `).all(uri, cutoffTime);
}
```

**Pros**: Simple, automatic
**Cons**: Expired data still in DB (waste space)

#### Option 2: Scheduled Cleanup Job ⭐ RECOMMENDED
```typescript
// Periodic cleanup (on activation, on save, on close)
cleanupExpiredNodes(): void {
  const ttl = getTTLSetting();
  const cutoffTime = Date.now() - ttl;

  // Delete expired nodes (but keep saved ones)
  this.db.prepare(`
    DELETE FROM nodes
    WHERE timestamp < ? AND is_saved = 0
  `).run(cutoffTime);

  // Also cleanup orphaned nodes (children of deleted nodes)
  this.cleanupOrphans();
}
```

**Pros**: Actually removes data, saves space
**Cons**: Need to schedule cleanup

#### Option 3: Database Triggers
```sql
-- SQLite doesn't support TTL natively
-- Would need application-level triggers
```

**Pros**: Automatic
**Cons**: SQLite doesn't support this natively

### Recommended: Scheduled Cleanup + Query Filtering

Combine both:
1. **Query filtering**: Don't show expired nodes
2. **Scheduled cleanup**: Actually delete expired data periodically

## Configuration Settings

### Proposed Settings

```json
{
  "historyTree.storage.location": {
    "type": "string",
    "enum": ["workspace", "global"],
    "default": "workspace",
    "description": "Where to store history database"
  },
  "historyTree.storage.customPath": {
    "type": "string",
    "default": "",
    "description": "Custom path for history database (empty = default)"
  },
  "historyTree.ttl.days": {
    "type": "number",
    "default": 7,
    "minimum": 1,
    "maximum": 365,
    "description": "Time-to-live for history entries in days"
  },
  "historyTree.ttl.maxEntries": {
    "type": "number",
    "default": 1000,
    "minimum": 100,
    "maximum": 10000,
    "description": "Maximum number of history entries per file"
  },
  "historyTree.ttl.keepSaved": {
    "type": "boolean",
    "default": true,
    "description": "Keep saved states even if expired"
  },
  "historyTree.cleanup.onSave": {
    "type": "boolean",
    "default": true,
    "description": "Cleanup expired entries when file is saved"
  },
  "historyTree.cleanup.onClose": {
    "type": "boolean",
    "default": true,
    "description": "Cleanup expired entries when file is closed"
  }
}
```

## Implementation Plan

### Database Manager with TTL

```typescript
export class HistoryDatabase {
  private db: Database.Database;
  private readonly dbPath: string;
  private readonly config: StorageConfig;

  constructor(context: vscode.ExtensionContext, config: StorageConfig) {
    this.config = config;
    this.dbPath = this.getDatabasePath(context);
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.initializeSchema();

    // Cleanup on startup
    this.cleanupExpiredNodes();
  }

  private getDatabasePath(context: vscode.ExtensionContext): string {
    const customPath = this.config.customPath;
    if (customPath) {
      return path.join(customPath, 'history.db');
    }

    if (this.config.location === 'workspace') {
      // Per-workspace storage
      const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
      if (workspaceFolder) {
        const workspaceStorage = path.join(
          workspaceFolder.uri.fsPath,
          '.vscode',
          'history-tree'
        );
        if (!fs.existsSync(workspaceStorage)) {
          fs.mkdirSync(workspaceStorage, { recursive: true });
        }
        return path.join(workspaceStorage, 'history.db');
      }
    }

    // Global storage (fallback)
    const globalStorage = context.globalStorageUri.fsPath;
    if (!fs.existsSync(globalStorage)) {
      fs.mkdirSync(globalStorage, { recursive: true });
    }
    return path.join(globalStorage, 'history.db');
  }

  // TTL-aware query
  getFileNodes(uri: string): HistoryNode[] {
    const ttl = this.config.ttlDays * 24 * 60 * 60 * 1000;
    const cutoffTime = Date.now() - ttl;

    const stmt = this.db.prepare(`
      SELECT * FROM nodes
      WHERE uri = ?
        AND (
          timestamp > ? OR
          (is_saved = 1 AND ? = 1)
        )
      ORDER BY sequence
    `);

    return stmt.all(
      uri,
      cutoffTime,
      this.config.keepSaved ? 1 : 0
    ).map(row => this.rowToNode(row));
  }

  // Cleanup expired nodes
  cleanupExpiredNodes(): void {
    const ttl = this.config.ttlDays * 24 * 60 * 60 * 1000;
    const cutoffTime = Date.now() - ttl;

    const transaction = this.db.transaction(() => {
      // Delete expired non-saved nodes
      const deleteStmt = this.config.keepSaved
        ? this.db.prepare(`
            DELETE FROM nodes
            WHERE timestamp < ? AND is_saved = 0
          `)
        : this.db.prepare(`
            DELETE FROM nodes
            WHERE timestamp < ?
          `);

      deleteStmt.run(cutoffTime);

      // Cleanup orphaned nodes
      this.cleanupOrphans();

      // Enforce max entries per file
      this.enforceMaxEntries();
    });

    transaction();
  }

  // Enforce max entries per file
  private enforceMaxEntries(): void {
    const maxEntries = this.config.maxEntries;

    // Get files with too many entries
    const files = this.db.prepare(`
      SELECT uri, COUNT(*) as count
      FROM nodes
      GROUP BY uri
      HAVING count > ?
    `).all(maxEntries) as Array<{ uri: string; count: number }>;

    for (const file of files) {
      // Keep most recent N entries + saved entries
      const toDelete = file.count - maxEntries;

      this.db.prepare(`
        DELETE FROM nodes
        WHERE uri = ? AND id IN (
          SELECT id FROM nodes
          WHERE uri = ? AND is_saved = 0
          ORDER BY timestamp ASC
          LIMIT ?
        )
      `).run(file.uri, file.uri, toDelete);
    }
  }

  // Cleanup orphaned nodes (children of deleted nodes)
  private cleanupOrphans(): void {
    // Find nodes whose parent doesn't exist
    this.db.prepare(`
      DELETE FROM nodes
      WHERE parent_id IS NOT NULL
        AND parent_id NOT IN (SELECT id FROM nodes)
    `).run();
  }
}
```

## Performance Optimizations

### 1. **Indexes** (Already covered)
- Index on `uri` for file queries
- Index on `parent_id` for tree traversal
- Index on `timestamp` for TTL queries

### 2. **WAL Mode**
```typescript
this.db.pragma('journal_mode = WAL');
```
- Better concurrency
- Faster writes

### 3. **Vacuum Periodically**
```typescript
// Reclaim space after cleanup
this.db.prepare('VACUUM').run();
```

### 4. **Batch Operations**
```typescript
// Use transactions for multiple operations
const transaction = this.db.transaction(() => {
  // Multiple operations
});
transaction();
```

### 5. **Prepared Statements**
```typescript
// Reuse prepared statements
const stmt = this.db.prepare('SELECT * FROM nodes WHERE uri = ?');
// Reuse stmt multiple times
```

## Summary & Recommendations

### Database Choice
✅ **better-sqlite3** - Best balance of performance, features, and simplicity

### Storage Strategy
✅ **Per-Workspace Database** - Best isolation, performance, and cleanup

### TTL Implementation
✅ **Scheduled Cleanup + Query Filtering** - Best balance of performance and space

### Configuration
✅ **Flexible Settings** - Allow users to configure:
- Storage location (workspace/global/custom)
- TTL in days
- Max entries per file
- Keep saved states
- Cleanup triggers

This gives us:
- ⚡ High performance (SQLite + indexes)
- 🗂️ Good organization (per-workspace)
- 🧹 Automatic cleanup (TTL)
- ⚙️ User control (settings)
- 📦 Reasonable bundle size (~500KB)
