# GitLens UI Analysis

## Overview

Based on the screenshot and GitLens extension patterns, here's how the UI is structured:

## Activity Bar Icons (Left Side Toggles)

GitLens uses **two separate activity bar icons** that toggle different sidebar views:

### 1. **Source Control Icon** (Git Icon - Currently Selected)
- **Location**: Activity Bar (far left)
- **Icon**: Three interconnected circles / branching diagram
- **State**: Highlighted in purple when active
- **Purpose**: Shows Git-related views (CHANGES, GRAPH sections)
- **Contains**:
  - CHANGES section (top panel)
  - GRAPH section (bottom panel)

### 2. **Git History/Graph Icon** (Second Toggle)
- **Location**: Activity Bar, directly below the Source Control icon
- **Icon**: Stylized timeline or commit graph
- **State**: Not currently selected in screenshot
- **Purpose**: Dedicated Git history/graph view (alternative view)

## Sidebar Structure

When the Source Control icon is active, the sidebar shows:

### Top Panel: "CHANGES" Section
- **Title**: "CHANGES" with dropdown arrow (collapsible)
- **Badge**: Shows count of pending changes (e.g., "12")
- **Action Bar**: Horizontal row of icons:
  - List/menu icon (three horizontal lines)
  - Grid/layout icon (two squares)
  - Checkmark icon (stage all changes)
  - Circular arrow icon (refresh/undo)
  - Three-dot ellipsis menu
- **Commit Area**:
  - Commit message input field
  - AI lightning bolt icon (AI commit message generation)
  - "✓ Commit" button with dropdown
- **File List**:
  - "Changes" subsection with file list
  - Each file shows: icon, name, path, status indicator ("M" for Modified)
  - Action icons per file (diff, discard changes)
- **Agent Review Section**: Collapsed section for AI-powered code review

### Bottom Panel: "GRAPH" Section
- **Title**: "GRAPH" with dropdown arrow (collapsible)
- **Action Bar**: Icons for:
  - "Auto" branching icon (auto layout toggle)
  - Target/bullseye icon (focus on commit/branch)
  - Diverging arrows icon
  - Converging arrows icon
  - Up/down arrows (navigate chronologically)
  - Refresh icon
- **Commit Graph Visualization**:
  - Vertical commit graph with circles (filled/outlined)
  - Connecting lines showing branch/merge history
  - Commit messages and author names
  - Branch labels with icons
- **Status Bar**: Shows current branch, refresh icon, repository name, status indicators

## Implementation Pattern

### Activity Bar Icons (`viewsContainers`)

```json
"contributes": {
  "viewsContainers": {
    "activitybar": [
      {
        "id": "gitlens",
        "title": "GitLens",
        "icon": "resources/icons/gitlens.svg"
      },
      {
        "id": "gitlens-graph",
        "title": "Git Graph",
        "icon": "resources/icons/graph.svg"
      }
    ]
  }
}
```

### Views in Containers (`views`)

```json
"contributes": {
  "views": {
    "gitlens": [
      {
        "id": "gitlens.changes",
        "name": "CHANGES",
        "when": "gitOpenRepositoryCount > 0"
      },
      {
        "id": "gitlens.graph",
        "name": "GRAPH",
        "when": "gitOpenRepositoryCount > 0"
      }
    ],
    "gitlens-graph": [
      {
        "id": "gitlens.graph.dedicated",
        "name": "Commit Graph",
        "when": "gitOpenRepositoryCount > 0"
      }
    ]
  }
}
```

## Key UI Elements to Implement

### 1. **Activity Bar Icons**
- Use `viewsContainers.activitybar` to add icons to the left activity bar
- Each icon represents a different view container
- Icons can be SVG files or codicons

### 2. **View Containers**
- Each activity bar icon opens a view container
- View containers can have multiple views/sections
- Views are collapsible sections within the container

### 3. **View Actions**
- Action bars in view titles (icons next to section names)
- Context menus on items
- Commands accessible via icons

### 4. **Badges**
- Show counts/status on view titles
- Use `TreeView.badge` property or `Badge` API

### 5. **Status Bar**
- Bottom bar showing current state
- Can be part of the view or separate

## For Our History Tree Extension

### Proposed Structure

**Activity Bar Icon 1: "History Tree"**
- Icon: Tree/history visualization icon
- Contains:
  - **File History** section (top)
    - Shows history tree for active file
    - Action bar: refresh, filter, settings
    - Tree view of history states
  - **Timeline** section (bottom)
    - Chronological view of all changes
    - Grouped by time periods

**Activity Bar Icon 2: "History Graph"** (Optional)
- Icon: Graph/network icon
- Dedicated graph visualization view
- Visual representation of history branches

### Implementation Plan

1. **Create Activity Bar Container**
   ```json
   "viewsContainers": {
     "activitybar": [
       {
         "id": "historyTree",
         "title": "History Tree",
         "icon": "resources/icons/history-tree.svg"
       }
     ]
   }
   ```

2. **Define Views**
   ```json
   "views": {
     "historyTree": [
       {
         "id": "historyTree.fileHistory",
         "name": "File History",
         "when": "activeEditor"
       },
       {
         "id": "historyTree.timeline",
         "name": "Timeline",
         "when": "true"
       }
     ]
   }
   ```

3. **Add View Actions**
   ```json
   "menus": {
     "view/title": [
       {
         "command": "historyTree.refresh",
         "when": "view == historyTree.fileHistory",
         "group": "navigation"
       },
       {
         "command": "historyTree.filter",
         "when": "view == historyTree.fileHistory",
         "group": "navigation"
       }
     ]
   }
   ```

4. **Implement Tree Data Providers**
   - `FileHistoryTreeDataProvider` - for file history tree
   - `TimelineTreeDataProvider` - for timeline view

## Key Design References ⭐

### Graph Visualization (GRAPH Section)
**What to replicate:**
- Vertical commit graph with circles (nodes)
  - Filled circles for certain states
  - Outlined circles for other states
  - White/colored outlines for different types
- Connecting lines showing branch/merge history
  - Visual representation of relationships
  - Clear parent-child connections
- Commit messages and metadata displayed inline
- Branch labels with icons
- Action bar with navigation controls (up/down arrows, focus, etc.)
- Clean, minimal design that shows complex tree structure clearly

**For our extension:**
- Use similar visual style for history tree branches
- Show file states as nodes with connecting lines
- Display timestamps and change info inline
- Use visual indicators for saved states, current state, branches

### Tree UI Structure (CHANGES Section)
**What to replicate:**
- Collapsible sections with clear hierarchy
- Action bar in view title with multiple icons
- Badge showing count/status
- File list with:
  - File type icons
  - File name and truncated path
  - Status indicators (M for Modified, etc.)
  - Action icons per item (diff, discard, etc.)
- Clean, organized layout
- Context-aware actions

**For our extension:**
- Similar tree structure for history states
- Action bar for refresh, filter, settings
- Badge showing number of history states
- Each history node shows:
  - State indicator icon
  - Timestamp/sequence number
  - Change description
  - Action icons (restore, diff, etc.)

## Visual Elements

### Icons
- Use VS Code codicons or custom SVG icons
- Icons should be 16x16 or 24x24 pixels
- Support light/dark themes
- Match GitLens style for consistency

### Colors
- Use VS Code theme colors
- Highlight active/current states (like purple highlight in GitLens)
- Use badges for counts/status
- Different colors for different node types (saved, current, branch)

### Layout
- Collapsible sections (like CHANGES and GRAPH)
- Action bars in titles (horizontal icon row)
- Context menus on items
- Status indicators
- Clean spacing and organization

## References

- [VS Code Tree View API](https://code.visualstudio.com/api/extension-guides/tree-view)
- [VS Code Views Contribution](https://code.visualstudio.com/api/references/contribution-points#contributes.views)
- [VS Code Activity Bar](https://code.visualstudio.com/api/extension-guides/tree-view#view-containers)
