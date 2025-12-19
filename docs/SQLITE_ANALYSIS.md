# SQLite Implementation Analysis

## Should We Use SQLite?

**Yes, SQLite makes excellent sense for this use case!** Here's why:

## Advantages of SQLite for History Tree

### 1. **Efficient Querying**
- **Problem**: With JSON files, finding a node by ID requires loading entire file
- **Solution**: SQLite indexes allow O(log n) lookups
- **Use Cases**:
  - Find node by ID: `SELECT * FROM nodes WHERE id = ?`
  - Get children: `SELECT * FROM nodes WHERE parent_id = ?`
  - Find by file URI: `SELECT * FROM nodes WHERE uri = ?`
  - Query by timestamp range: `SELECT * FROM nodes WHERE timestamp BETWEEN ? AND ?`

### 2. **Natural Relationships**
- **Problem**: Parent-child relationships in JSON require manual traversal
- **Solution**: SQL foreign keys and JOINs
- **Use Cases**:
  - Get full tree path: `WITH RECURSIVE ...` queries
  - Find all descendants: Recursive CTEs
  - Get branch information: JOINs between nodes and branches

### 3. **Performance at Scale**
- **Problem**: JSON files become slow with thousands of nodes
- **Solution**: SQLite handles millions of rows efficiently
- **Reality**: A file with 1000 edits = 1000+ nodes. Multiple files = tens of thousands of nodes
- **SQLite**: Handles this easily with proper indexing

### 4. **ACID Transactions**
- **Problem**: JSON writes can corrupt on crash
- **Solution**: SQLite transactions ensure atomicity
- **Critical**: When creating a node, we need to:
  1. Insert node
  2. Update parent's children array
  3. Update current state
  - **With SQLite**: All or nothing - no partial states

### 5. **Storage Efficiency**
- **Problem**: JSON stores everything as text (inefficient)
- **Solution**: SQLite binary format + compression
- **Benefit**: Diffs stored as BLOB, content as TEXT with compression

### 6. **Complex Queries**
- Find all branches for a file
- Get timeline (chronological order)
- Find nodes by change reason (Edit, Undo, Redo)
- Count nodes per file
- Cleanup old history efficiently

## Database Schema Design

### Core Tables

```sql
-- History nodes (the tree structure)
CREATE TABLE nodes (
  id TEXT PRIMARY KEY,
  uri TEXT NOT NULL,
  timestamp INTEGER NOT NULL,
  sequence INTEGER NOT NULL,
  parent_id TEXT REFERENCES nodes(id),
  content TEXT,                    -- Full content (for snapshots)
  diff BLOB,                       -- Diff from parent (for efficiency)
  is_saved INTEGER DEFAULT 0,       -- Boolean (0/1)
  is_current INTEGER DEFAULT 0,     -- Boolean (0/1)
  change_reason TEXT,              -- 'Edit', 'Undo', 'Redo', NULL
  branch_id TEXT,
  created_at INTEGER DEFAULT (strftime('%s', 'now'))
);

-- Branches (for branch tracking)
CREATE TABLE branches (
  id TEXT PRIMARY KEY,
  uri TEXT NOT NULL,
  root_node_id TEXT REFERENCES nodes(id),
  created_at INTEGER DEFAULT (strftime('%s', 'now'))
);

-- File metadata
CREATE TABLE files (
  uri TEXT PRIMARY KEY,
  root_node_id TEXT REFERENCES nodes(id),
  current_node_id TEXT REFERENCES nodes(id),
  last_saved_node_id TEXT REFERENCES nodes(id),
  node_count INTEGER DEFAULT 0,
  last_updated INTEGER DEFAULT (strftime('%s', 'now'))
);
```

### Indexes for Performance

```sql
-- Fast lookups by URI (most common query)
CREATE INDEX idx_nodes_uri ON nodes(uri);

-- Fast parent-child traversal
CREATE INDEX idx_nodes_parent ON nodes(parent_id);

-- Fast chronological queries
CREATE INDEX idx_nodes_timestamp ON nodes(uri, timestamp DESC);

-- Fast current state lookup
CREATE INDEX idx_nodes_current ON nodes(uri, is_current) WHERE is_current = 1;

-- Fast saved state lookup
CREATE INDEX idx_nodes_saved ON nodes(uri, is_saved) WHERE is_saved = 1;

-- Fast branch queries
CREATE INDEX idx_nodes_branch ON nodes(branch_id) WHERE branch_id IS NOT NULL;
```

## Implementation with better-sqlite3

### Why better-sqlite3?

1. **Synchronous API** - Simpler code, no callback hell
2. **Performance** - Faster than node-sqlite3 for CPU-bound operations
3. **Memory Management** - Automatic, aligns with JavaScript GC
4. **Full Transactions** - Better control
5. **No Native Dependencies** - Easier to bundle (though it does have native bindings)

### Installation

```bash
npm install better-sqlite3
npm install --save-dev @types/better-sqlite3
```

### Database Manager Class

```typescript
import Database from 'better-sqlite3';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

export class HistoryDatabase {
  private db: Database.Database;
  private readonly dbPath: string;

  constructor(context: vscode.ExtensionContext) {
    // Store in extension's global storage
    const storagePath = context.globalStorageUri.fsPath;
    if (!fs.existsSync(storagePath)) {
      fs.mkdirSync(storagePath, { recursive: true });
    }

    this.dbPath = path.join(storagePath, 'history.db');
    this.db = new Database(this.dbPath);

    // Enable WAL mode for better concurrency
    this.db.pragma('journal_mode = WAL');

    // Initialize schema
    this.initializeSchema();
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY,
        uri TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        sequence INTEGER NOT NULL,
        parent_id TEXT REFERENCES nodes(id),
        content TEXT,
        diff BLOB,
        is_saved INTEGER DEFAULT 0,
        is_current INTEGER DEFAULT 0,
        change_reason TEXT,
        branch_id TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      );

      CREATE TABLE IF NOT EXISTS branches (
        id TEXT PRIMARY KEY,
        uri TEXT NOT NULL,
        root_node_id TEXT REFERENCES nodes(id),
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      );

      CREATE TABLE IF NOT EXISTS files (
        uri TEXT PRIMARY KEY,
        root_node_id TEXT REFERENCES nodes(id),
        current_node_id TEXT REFERENCES nodes(id),
        last_saved_node_id TEXT REFERENCES nodes(id),
        node_count INTEGER DEFAULT 0,
        last_updated INTEGER DEFAULT (strftime('%s', 'now'))
      );

      CREATE INDEX IF NOT EXISTS idx_nodes_uri ON nodes(uri);
      CREATE INDEX IF NOT EXISTS idx_nodes_parent ON nodes(parent_id);
      CREATE INDEX IF NOT EXISTS idx_nodes_timestamp ON nodes(uri, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_nodes_current ON nodes(uri, is_current) WHERE is_current = 1;
      CREATE INDEX IF NOT EXISTS idx_nodes_saved ON nodes(uri, is_saved) WHERE is_saved = 1;
      CREATE INDEX IF NOT EXISTS idx_nodes_branch ON nodes(branch_id) WHERE branch_id IS NOT NULL;
    `);
  }

  // Insert a new history node
  insertNode(node: {
    id: string;
    uri: string;
    timestamp: number;
    sequence: number;
    parentId?: string;
    content?: string;
    diff?: Buffer;
    isSaved: boolean;
    isCurrent: boolean;
    changeReason?: string;
    branchId?: string;
  }): void {
    const stmt = this.db.prepare(`
      INSERT INTO nodes (
        id, uri, timestamp, sequence, parent_id, content, diff,
        is_saved, is_current, change_reason, branch_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const transaction = this.db.transaction(() => {
      // Insert node
      stmt.run(
        node.id,
        node.uri,
        node.timestamp,
        node.sequence,
        node.parentId || null,
        node.content || null,
        node.diff || null,
        node.isSaved ? 1 : 0,
        node.isCurrent ? 1 : 0,
        node.changeReason || null,
        node.branchId || null
      );

      // Update parent's children (if parent exists)
      if (node.parentId) {
        // Note: We don't store children array in DB, we query it
        // But we could add a children table if needed
      }

      // Update file metadata
      this.updateFileMetadata(node.uri, node.id, node.isSaved);
    });

    transaction();
  }

  // Get node by ID
  getNode(id: string): HistoryNode | undefined {
    const stmt = this.db.prepare('SELECT * FROM nodes WHERE id = ?');
    const row = stmt.get(id) as any;
    return row ? this.rowToNode(row) : undefined;
  }

  // Get children of a node
  getChildren(parentId: string): HistoryNode[] {
    const stmt = this.db.prepare('SELECT * FROM nodes WHERE parent_id = ? ORDER BY sequence');
    const rows = stmt.all(parentId) as any[];
    return rows.map(row => this.rowToNode(row));
  }

  // Get all nodes for a file (for tree display)
  getFileNodes(uri: string): HistoryNode[] {
    const stmt = this.db.prepare(`
      SELECT * FROM nodes
      WHERE uri = ?
      ORDER BY sequence
    `);
    const rows = stmt.all(uri) as any[];
    return rows.map(row => this.rowToNode(row));
  }

  // Get root node for a file
  getRootNode(uri: string): HistoryNode | undefined {
    const stmt = this.db.prepare(`
      SELECT * FROM nodes
      WHERE uri = ? AND parent_id IS NULL
      LIMIT 1
    `);
    const row = stmt.get(uri) as any;
    return row ? this.rowToNode(row) : undefined;
  }

  // Get current node for a file
  getCurrentNode(uri: string): HistoryNode | undefined {
    const stmt = this.db.prepare(`
      SELECT * FROM nodes
      WHERE uri = ? AND is_current = 1
      LIMIT 1
    `);
    const row = stmt.get(uri) as any;
    return row ? this.rowToNode(row) : undefined;
  }

  // Update current state (mark old as not current, new as current)
  updateCurrentState(uri: string, newNodeId: string): void {
    const transaction = this.db.transaction(() => {
      // Unmark old current
      this.db.prepare(`
        UPDATE nodes SET is_current = 0
        WHERE uri = ? AND is_current = 1
      `).run(uri);

      // Mark new current
      this.db.prepare(`
        UPDATE nodes SET is_current = 1
        WHERE id = ?
      `).run(newNodeId);

      // Update file metadata
      this.db.prepare(`
        UPDATE files SET current_node_id = ?, last_updated = strftime('%s', 'now')
        WHERE uri = ?
      `).run(newNodeId, uri);
    });

    transaction();
  }

  // Get timeline (chronological order)
  getTimeline(uri: string, limit?: number): HistoryNode[] {
    const stmt = limit
      ? this.db.prepare(`
          SELECT * FROM nodes
          WHERE uri = ?
          ORDER BY timestamp DESC
          LIMIT ?
        `)
      : this.db.prepare(`
          SELECT * FROM nodes
          WHERE uri = ?
          ORDER BY timestamp DESC
        `);

    const rows = limit
      ? (stmt.all(uri, limit) as any[])
      : (stmt.all(uri) as any[]);

    return rows.map(row => this.rowToNode(row));
  }

  // Cleanup old history
  cleanupOldHistory(uri: string, maxAge: number): void {
    const cutoffTime = Date.now() - maxAge;
    this.db.prepare(`
      DELETE FROM nodes
      WHERE uri = ? AND timestamp < ? AND is_saved = 0
    `).run(uri, cutoffTime);
  }

  // Helper: Convert DB row to HistoryNode
  private rowToNode(row: any): HistoryNode {
    return {
      id: row.id,
      uri: row.uri,
      timestamp: row.timestamp,
      sequence: row.sequence,
      parentId: row.parent_id || undefined,
      content: row.content || undefined,
      diff: row.diff ? Buffer.from(row.diff) : undefined,
      isSaved: row.is_saved === 1,
      isCurrent: row.is_current === 1,
      changeReason: row.change_reason || undefined,
      branchId: row.branch_id || undefined,
    };
  }

  // Helper: Update file metadata
  private updateFileMetadata(uri: string, nodeId: string, isSaved: boolean): void {
    const fileStmt = this.db.prepare(`
      INSERT INTO files (uri, root_node_id, current_node_id, last_saved_node_id, node_count)
      VALUES (?, ?, ?, ?, 1)
      ON CONFLICT(uri) DO UPDATE SET
        current_node_id = ?,
        last_saved_node_id = CASE WHEN ? = 1 THEN ? ELSE last_saved_node_id END,
        node_count = node_count + 1,
        last_updated = strftime('%s', 'now')
    `);

    // Get or create file record
    const fileRecord = this.db.prepare('SELECT * FROM files WHERE uri = ?').get(uri) as any;

    if (!fileRecord) {
      // First node - it's the root
      fileStmt.run(uri, nodeId, nodeId, isSaved ? nodeId : null, nodeId, isSaved ? 1 : 0, nodeId);
    } else {
      fileStmt.run(
        uri,
        fileRecord.root_node_id,
        nodeId,
        isSaved ? nodeId : fileRecord.last_saved_node_id,
        nodeId,
        isSaved ? 1 : 0,
        nodeId
      );
    }
  }

  // Close database
  close(): void {
    this.db.close();
  }
}
```

## Comparison: SQLite vs JSON Files

| Feature | JSON Files | SQLite |
|---------|-----------|--------|
| **Query Performance** | O(n) - load all, parse, filter | O(log n) - indexed lookups |
| **Relationships** | Manual traversal | JOINs, foreign keys |
| **Transactions** | None (corruption risk) | ACID compliant |
| **Scalability** | Poor (1000+ nodes slow) | Excellent (millions of rows) |
| **Storage** | Text (inefficient) | Binary (efficient) |
| **Complex Queries** | Manual code | SQL |
| **Concurrency** | File locking issues | Built-in (WAL mode) |
| **Setup Complexity** | Simple | Moderate |
| **Bundle Size** | None | ~500KB (better-sqlite3) |

## Recommendation

**Use SQLite** because:

1. ✅ **Scale**: Files can have 1000+ edits = 1000+ nodes
2. ✅ **Performance**: Fast queries with indexes
3. ✅ **Relationships**: Natural parent-child queries
4. ✅ **Integrity**: Transactions prevent corruption
5. ✅ **Queries**: Complex queries (timeline, branches, etc.)
6. ✅ **Storage**: Efficient binary format

**Bundle Size**: ~500KB is acceptable for the benefits

**Alternative**: If bundle size is critical, we could use `@vscode/sqlite3` (VS Code's bundled SQLite), but `better-sqlite3` is simpler and more performant.

## Migration Path

If we start with JSON and want to migrate later:
1. SQLite schema can import JSON data
2. Migration script can convert existing data
3. No data loss

## Conclusion

**SQLite is the right choice** for this extension. It provides:
- Efficient storage and querying
- Natural tree relationship handling
- Scalability for many files and edits
- Data integrity with transactions
- Complex query capabilities

The small bundle size increase is worth the significant benefits!
