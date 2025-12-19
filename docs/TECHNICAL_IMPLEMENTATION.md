# Technical Implementation: How Undotree Works & VS Code Timeline

## How Vim Undotree Works Technically

### Core Concept: Tree-Based Undo System

Vim maintains a **tree structure** of undo states, not a linear stack. This allows branching when you undo and then make new edits.

### Internal Data Structure

```
Undo Tree Node Structure:
- Sequence number (unique ID)
- Timestamp
- Parent node reference
- Child nodes (array)
- Full document state (or diff from parent)
- Metadata (saved state, etc.)
```

### How Branches Are Created

**Linear Editing (No Branch):**
```
State 1 → State 2 → State 3 → State 4
```

**Branching (Undo + Edit):**
```
State 1 → State 2 → State 3
                    ↓
                 State 4 (undo to State 2)
                    ↓
                 State 5 (new edit after undo)
```

This creates a branch:
```
State 1 → State 2 → State 3
              ↓
           State 5
```

### Vim's Undo System Implementation

1. **Every Edit Creates a Node**
   - When you type/edit, Vim creates a new undo node
   - Node stores the change (insertion/deletion/replacement)
   - Node links to parent node

2. **Undo Operation**
   - Moves to parent node in tree
   - Doesn't delete nodes, just changes "current" pointer

3. **Redo Operation**
   - Moves forward to a child node
   - Only works if you haven't created new edits after undo

4. **Branch Creation**
   - When you edit after undoing, you create a new branch
   - Old branch remains accessible
   - New edits create new nodes branching from the undo point

### Undotree Plugin's Role

The undotree plugin:
- Accesses Vim's internal undo tree via `undotree()` function
- Visualizes the tree structure
- Allows clicking nodes to jump to any state
- Shows markers for current state, saved states, etc.

## How VS Code Timeline Works

### Built-in Local History

VS Code has a **Timeline** feature that tracks file history:

1. **Automatic Tracking**
   - Tracks file saves automatically
   - Stores local history entries
   - Default: 7 days retention, max 50 entries per file

2. **Storage Location**
   - Stored in VS Code's storage directory
   - Per-file history files
   - Uses diffs or snapshots (implementation detail)

3. **Timeline API**
   - Extensions can contribute to Timeline
   - Register `TimelineProvider`
   - Provide custom timeline sources (Git commits, test runs, etc.)

### Timeline API Structure

```typescript
interface TimelineItem {
  id: string;
  label: string;
  description?: string;
  timestamp: number;
  uri: Uri;
  // ... other properties
}

interface TimelineProvider {
  provideTimeline(uri: Uri, token: CancellationToken): Promise<TimelineItem[]>;
  onDidChange?: Event<TimelineItem | undefined>;
}
```

### VS Code Timeline Features

- **Chronological View**: Shows events in time order
- **Multiple Sources**: Git commits, local saves, extension-provided events
- **Diff View**: Click to compare with current version
- **Restore**: Right-click to revert to a version
- **Per-File**: Shows history for the active file

## Our Implementation: History Tree Per File

### Goal

Create a **history tree per file** similar to:
- Undotree's tree structure (branches, nodes)
- VS Code Timeline's per-file focus
- Complete history tracking (not just saves)

### Technical Approach

#### 1. **Event Tracking**

```typescript
// Track all document changes
vscode.workspace.onDidChangeTextDocument((event) => {
  const { document, contentChanges, reason } = event;

  // reason can be:
  // - undefined (normal edit)
  // - TextDocumentChangeReason.Undo
  // - TextDocumentChangeReason.Redo

  // Create history node
  createHistoryNode(document.uri, contentChanges, reason);
});

// Track saves
vscode.workspace.onDidSaveTextDocument((document) => {
  markCurrentStateAsSaved(document.uri);
});
```

#### 2. **Tree Data Structure**

```typescript
interface HistoryNode {
  id: string;                    // Unique identifier
  uri: string;                    // File URI
  timestamp: number;             // When change occurred
  sequence: number;              // Sequential number
  parentId?: string;             // Parent node (for tree structure)
  children: string[];            // Child node IDs
  content?: string;              // Full content (for snapshots)
  diff?: TextEdit[];            // Diff from parent (for efficiency)
  isSaved: boolean;              // Was this state saved?
  isCurrent: boolean;            // Is this the current state?
  changeReason?: TextDocumentChangeReason;
  branchId?: string;             // Which branch this belongs to
}

interface FileHistory {
  uri: string;
  nodes: Map<string, HistoryNode>;
  rootNodeId: string;            // Initial state
  currentNodeId: string;         // Current state
  lastSavedNodeId?: string;      // Most recent saved state
  branches: Map<string, Branch>;  // Branch information
}
```

#### 3. **Branch Detection Algorithm**

```typescript
function createHistoryNode(
  uri: string,
  changes: TextDocumentContentChangeEvent[],
  reason?: TextDocumentChangeReason
): void {
  const fileHistory = getFileHistory(uri);
  const currentNode = fileHistory.nodes.get(fileHistory.currentNodeId);

  if (reason === TextDocumentChangeReason.Undo) {
    // Moving to parent - no new node, just update current
    fileHistory.currentNodeId = currentNode.parentId!;
    return;
  }

  if (reason === TextDocumentChangeReason.Redo) {
    // Moving to child - no new node, just update current
    const childId = currentNode.children[0];
    fileHistory.currentNodeId = childId;
    return;
  }

  // Normal edit - create new node
  const newNode: HistoryNode = {
    id: generateId(),
    uri,
    timestamp: Date.now(),
    sequence: fileHistory.nodes.size + 1,
    parentId: fileHistory.currentNodeId,
    children: [],
    diff: changes, // Store changes as diff
    isSaved: false,
    isCurrent: true,
    changeReason: reason,
  };

  // Check if this creates a branch
  if (currentNode.children.length > 0) {
    // Parent already has children - this is a new branch!
    newNode.branchId = generateBranchId();
    fileHistory.branches.set(newNode.branchId, {
      id: newNode.branchId,
      rootNodeId: fileHistory.currentNodeId,
      nodes: [newNode.id],
    });
  }

  // Update parent's children
  currentNode.children.push(newNode.id);
  currentNode.isCurrent = false;

  // Add to history
  fileHistory.nodes.set(newNode.id, newNode);
  fileHistory.currentNodeId = newNode.id;
}
```

#### 4. **Storage Strategy**

**Hybrid Approach (Recommended):**

```typescript
// Store diffs for recent changes
// Store full snapshots periodically (every N changes or on save)

const SNAPSHOT_INTERVAL = 10; // Full snapshot every 10 changes

function storeNode(node: HistoryNode, fileHistory: FileHistory): void {
  const sequence = node.sequence;

  if (sequence % SNAPSHOT_INTERVAL === 0 || node.isSaved) {
    // Store full snapshot
    node.content = getDocumentContent(node.uri);
    node.diff = undefined;
  } else {
    // Store diff only
    node.diff = computeDiff(node.parentId, node.id);
    node.content = undefined;
  }

  // Persist to storage
  persistNode(node);
}
```

#### 5. **State Restoration**

```typescript
async function restoreToState(uri: string, nodeId: string): Promise<void> {
  const fileHistory = getFileHistory(uri);
  const targetNode = fileHistory.nodes.get(nodeId);

  if (!targetNode) {
    throw new Error('Node not found');
  }

  // Get full content (reconstruct from snapshots + diffs if needed)
  const content = await reconstructContent(targetNode);

  // Apply to editor
  const editor = await vscode.window.openTextDocument(uri);
  await vscode.window.showTextDocument(editor);

  const edit = new vscode.WorkspaceEdit();
  edit.replace(uri, new vscode.Range(0, 0, editor.lineCount, 0), content);
  await vscode.workspace.applyEdit(edit);

  // Update current state marker
  fileHistory.nodes.get(fileHistory.currentNodeId)!.isCurrent = false;
  targetNode.isCurrent = true;
  fileHistory.currentNodeId = nodeId;
}
```

#### 6. **Content Reconstruction**

```typescript
async function reconstructContent(node: HistoryNode): Promise<string> {
  // If node has full content, use it
  if (node.content) {
    return node.content;
  }

  // Otherwise, reconstruct from parent + diff
  if (!node.parentId) {
    throw new Error('Cannot reconstruct root node without content');
  }

  const parent = getNode(node.parentId);
  const parentContent = await reconstructContent(parent);

  // Apply diff
  return applyDiff(parentContent, node.diff!);
}
```

### Per-File History Tree Display

#### Tree Structure in UI

```
File History (src/example.ts)
├─ [1] Initial state (2024-01-01 10:00:00) [saved]
│  ├─ [2] Added function (2024-01-01 10:05:00)
│  │  ├─ [3] Fixed bug (2024-01-01 10:10:00) [saved]
│  │  │  └─ [4] Added comment (2024-01-01 10:15:00) [current] >
│  │  └─ [5] Alternative fix (2024-01-01 10:12:00) [branch]
│  └─ [6] Refactored (2024-01-01 10:20:00) [branch]
```

#### Tree View Implementation

```typescript
class FileHistoryTreeProvider implements vscode.TreeDataProvider<HistoryNodeItem> {
  private fileHistory: FileHistory | undefined;

  constructor(private uri: vscode.Uri) {
    this.fileHistory = getFileHistory(uri.toString());
  }

  getChildren(element?: HistoryNodeItem): HistoryNodeItem[] {
    if (!element) {
      // Root - show root node
      const root = this.fileHistory!.nodes.get(
        this.fileHistory!.rootNodeId
      );
      return [new HistoryNodeItem(root!)];
    }

    // Return children of this node
    return element.node.children
      .map(id => this.fileHistory!.nodes.get(id)!)
      .map(node => new HistoryNodeItem(node));
  }

  getTreeItem(element: HistoryNodeItem): vscode.TreeItem {
    const node = element.node;
    const item = new vscode.TreeItem(
      formatNodeLabel(node),
      node.children.length > 0
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None
    );

    // Add markers
    if (node.isCurrent) {
      item.label = `> ${item.label} <`;
    }
    if (node.isSaved) {
      item.label = `${item.label} [s]`;
    }
    if (node.branchId) {
      item.label = `${item.label} [branch]`;
    }

    // Add command to restore
    item.command = {
      command: 'historyTree.restore',
      title: 'Restore to this state',
      arguments: [node.uri, node.id],
    };

    return item;
  }
}
```

### Key Differences from VS Code Timeline

| Feature | VS Code Timeline | Our History Tree |
|---------|-----------------|------------------|
| **Structure** | Linear (chronological) | Tree (with branches) |
| **Tracking** | Saves only | All changes (edits, saves, undos) |
| **Branches** | No | Yes (when editing after undo) |
| **Storage** | Built-in | Custom (extension storage) |
| **Display** | Timeline view | Tree view |
| **Restoration** | Revert file | Navigate tree, restore any state |

### Integration with VS Code Timeline (Optional)

We can also contribute to VS Code's Timeline:

```typescript
class HistoryTreeTimelineProvider implements vscode.TimelineProvider {
  async provideTimeline(
    uri: vscode.Uri,
    token: vscode.CancellationToken
  ): Promise<vscode.TimelineItem[]> {
    const fileHistory = getFileHistory(uri.toString());
    const items: vscode.TimelineItem[] = [];

    for (const node of fileHistory.nodes.values()) {
      items.push({
        id: node.id,
        label: `State ${node.sequence}`,
        description: node.isSaved ? 'Saved' : 'Edited',
        timestamp: node.timestamp,
        uri: uri,
        command: {
          command: 'historyTree.restore',
          title: 'Restore',
          arguments: [uri, node.id],
        },
      });
    }

    return items.sort((a, b) => b.timestamp - a.timestamp);
  }
}

// Register provider
context.subscriptions.push(
  vscode.workspace.registerTimelineProvider('*', new HistoryTreeTimelineProvider())
);
```

## Summary

### How Undotree Works
1. Vim maintains tree structure internally
2. Every edit creates a node
3. Undo moves to parent, doesn't delete
4. Editing after undo creates branches
5. Undotree visualizes and allows navigation

### How VS Code Timeline Works
1. Tracks file saves automatically
2. Stores local history (7 days, 50 entries)
3. Provides Timeline API for extensions
4. Shows chronological list per file
5. Allows diff and restore

### Our Implementation
1. Track all changes (not just saves)
2. Build tree structure with branches
3. Store efficiently (diffs + snapshots)
4. Display as tree view per file
5. Allow navigation and restoration
6. Optionally contribute to Timeline API

This gives us the best of both worlds: undotree's tree structure with VS Code Timeline's per-file focus!
