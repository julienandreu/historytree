# History Tree Feature Analysis

## Core Concept: Complete File History Tracking

This extension tracks the **complete history** of file changes, not just the undo stack. It maintains a persistent history tree showing all edits, saves, and states of files over time - similar to Git's file history but for local editing.

## Core Features from Vim Undotree Plugin (Adapted for Full History)

### 1. **Complete File History Tracking**
   - **Vim Implementation**: Accesses Vim's built-in tree-based undo system via `undotree()` function
   - **Our Approach**: Track **all** document changes using `onDidChangeTextDocument` and build a comprehensive history tree
   - **Key Difference**: We track every change, not just undo operations - creating a complete timeline of file evolution

### 2. **Tree Structure Display**
   - **Vim**: Shows undo history as a tree with branches (non-linear)
   - **Features**:
     - Root node (initial file state when first opened/tracked)
     - Branch nodes (diverging edit paths - when edits happen after undoing)
     - Leaf nodes (current and historical end states)
     - Linear nodes (sequential edits)
   - **Our Approach**: Build tree structure from **all tracked changes**, display in VS Code TreeView
   - **History Branches**: When user undoes changes and then makes new edits, this creates a branch in history

### 3. **Visual Markers**
   - **`> number <`**: Current state marker
   - **`{ number }`**: Next state (what redo will restore)
   - **`[ number ]`**: Most recent change marker
   - **`s`**: Saved changes marker
   - **`S`**: Most recent saved change marker
   - **Our Approach**: Use TreeItem icons and labels to show markers

### 4. **State Navigation**
   - **Vim**: Click on any node to jump to that undo state
   - **Features**:
     - Navigate to any historical state in the file's complete history
     - Switch between branches (different edit paths)
     - Restore file content to any point in time
     - Compare any two historical states
   - **Our Approach**: Store complete document states (or efficient diffs), allow clicking tree items to restore content
   - **History Preservation**: All states remain accessible, not just the undo stack

### 5. **Toggle Command**
   - **Vim**: `:UndotreeToggle` command to show/hide panel
   - **Our Approach**: VS Code command `historyTree.toggle` to show/hide tree view

### 6. **Keyboard Navigation**
   - **Vim**: Arrow keys, Enter to navigate and select states
   - **Our Approach**: VS Code tree view supports keyboard navigation natively

### 7. **Help System**
   - **Vim**: Press `?` in undotree window for quick help
   - **Our Approach**: Add help command or info panel

### 8. **Persistent History Storage**
   - **Vim**: Can save undo history to disk across sessions
   - **Features**:
     - Store **complete file history** in persistent storage
     - Restore history when reopening files (even after closing Cursor)
     - Configurable storage location (workspace or global)
     - History survives editor restarts
     - Efficient storage (diffs vs full snapshots)
   - **Our Approach**: Store file history in extension storage (workspaceState or globalState) or file system
   - **Storage Strategy**: Use diffs/patches to minimize storage, with periodic full snapshots

### 9. **Diff Visualization**
   - **Vim**: Shows differences between states
   - **Our Approach**: Use VS Code's diff API to show changes between states

### 10. **Timestamp Display**
   - **Vim**: Shows timestamps for each change
   - **Our Approach**: Include timestamps in tree item labels

### 11. **Sequence Numbers**
   - **Vim**: Each change has a sequence number
   - **Our Approach**: Track sequence numbers for each edit

### 12. **Save State Tracking**
   - **Vim**: Marks which states correspond to saved file versions
   - **Our Approach**: Track when `onDidSaveTextDocument` fires and mark those states

### 13. **Diff Highlighting**
   - **Vim**: Highlights differences in the tree
   - **Our Approach**: Use different icons/colors for changed vs unchanged states

### 14. **Auto-refresh**
   - **Vim**: Updates when undo/redo operations occur
   - **Our Approach**: Listen to **all** document change events and refresh tree
   - **Real-time Tracking**: Every edit, save, undo, redo is tracked and reflected immediately

### 15. **Multi-file Support**
   - **Vim**: Each buffer has its own undo tree
   - **Our Approach**: Track **complete history** per document URI
   - **File Tracking**:
     - Track all open files
     - Persist history for files even when closed
     - Show history tree for currently active file
     - Switch between files' histories

### 16. **Configuration Options**
   - **Vim**: Various settings for tree width, diff panel, etc.
   - **Our Approach**: VS Code settings for:
     - Max history depth (how many states to keep)
     - Max history age (days to keep history)
     - Storage location (workspace vs global)
     - Storage strategy (diffs vs snapshots)
     - Auto-refresh behavior
     - Show timestamps
     - Show diffs
     - Track on save only vs all changes
     - File size limits (don't track huge files)
     - Exclude patterns (don't track certain file types)

### 17. **Debug Mode**
   - **Vim**: Can enable debug logging to file
   - **Our Approach**: Use our Logger class, add debug setting

## Additional Features for Complete History Tracking

### 18. **Change Event Tracking**
   - Track all `TextDocumentChangeEvent` events
   - Capture: insertions, deletions, replacements
   - Track change reasons: Edit, Undo, Redo, etc.
   - Store metadata: timestamp, user actions, file path

### 19. **History Timeline**
   - Show chronological timeline of all changes
   - Group changes by time periods (today, yesterday, this week)
   - Filter by change type (edits, saves, undos)

### 20. **Diff View**
   - Show diff between any two states
   - Show diff from current state to any historical state
   - Use VS Code's built-in diff editor

### 21. **History Search**
   - Search through historical file contents
   - Find when specific text was added/removed
   - Search by date/time range

### 22. **History Cleanup**
   - Automatic cleanup of old history
   - Manual cleanup commands
   - Configurable retention policies

### 23. **File State Snapshots**
   - Take manual snapshots (like Git commits)
   - Tag important states
   - Compare snapshots

## Implementation Strategy

### Phase 1: Core Functionality
1. Track **all** document changes using `onDidChangeTextDocument`
2. Build complete history tree structure (not just undo)
3. Store file states efficiently (diffs + periodic snapshots)
4. Display tree in VS Code TreeView
5. Implement state navigation (click to restore any historical state)

### Phase 2: Visual Enhancements
1. Add markers (current, saved, branches)
2. Add timestamps and sequence numbers
3. Add icons for different node types (edit, save, branch)
4. Highlight current state
5. Show file name and path in tree

### Phase 3: Persistent Storage
1. Implement persistent history storage (survives restarts)
2. Efficient storage strategy (diffs vs full snapshots)
3. Load history when files are reopened
4. Storage cleanup and management

### Phase 4: Advanced Features
1. Diff visualization between states
2. Configuration options
3. History search functionality
4. Manual snapshots/tags
5. Help/documentation

### Phase 5: Polish
1. Keyboard shortcuts
2. Multi-file support improvements
3. Performance optimization (large files, many edits)
4. Error handling and recovery
5. History export/import

## Technical Challenges

1. **Complete Change Tracking**: Track every change, not just undo operations
2. **State Storage Efficiency**: Need efficient way to store document states
   - Option A: Store full text snapshots (simple but memory-intensive)
   - Option B: Store diffs/patches (efficient but complex)
   - Option C: Hybrid approach (diffs + periodic snapshots)
3. **Performance**: Large files with many edits could be memory/disk-intensive
4. **Branch Detection**: Detect when edits create branches (edit after undo creates new branch)
5. **History Synchronization**: Keep our history tree in sync with actual document state
6. **Storage Management**: Clean up old history, manage storage limits
7. **Multi-file Tracking**: Efficiently track history for multiple files simultaneously
8. **State Restoration**: Safely restore file content without losing current work

## VS Code APIs to Use

- `vscode.workspace.onDidChangeTextDocument` - Track **all** document changes
- `vscode.workspace.onDidSaveTextDocument` - Track saves (mark as checkpoints)
- `vscode.workspace.onDidOpenTextDocument` - Initialize tracking for new files
- `vscode.workspace.onDidCloseTextDocument` - Persist history when file closes
- `TextDocumentChangeEvent` - Get change details (content, range, text)
- `TextDocumentChangeReason` - Detect Edit/Undo/Redo operations
- `vscode.window.activeTextEditor` - Get active editor
- `TextEditor.edit()` - Apply edits to restore historical states
- `vscode.TreeView` - Display tree structure
- `vscode.ExtensionContext.globalState` or `workspaceState` - Persistent storage
- `vscode.workspace.fs` - File system API for custom storage location
- `vscode.diff` - Show diffs between states
- `TextDocument.getText()` - Get current document content
- `TextDocument.lineCount` - Get document size info

## Data Structures

### History Node
```typescript
interface HistoryNode {
  id: string;                    // Unique identifier
  timestamp: number;              // When this state occurred
  sequence: number;               // Sequential number
  content?: string;               // Full content (for snapshots)
  diff?: string;                 // Diff from parent (for efficiency)
  parentId?: string;             // Parent node ID (for tree structure)
  children: string[];             // Child node IDs
  isSaved: boolean;              // Was this state saved to disk?
  isCurrent: boolean;            // Is this the current state?
  changeReason?: TextDocumentChangeReason; // Why this change happened
  fileUri: string;                // Which file this belongs to
}
```

### File History
```typescript
interface FileHistory {
  uri: string;                    // File URI
  nodes: Map<string, HistoryNode>; // All history nodes
  rootNodeId: string;             // Root node ID
  currentNodeId: string;          // Current state node ID
  lastSavedNodeId?: string;      // Most recent saved state
}
```
