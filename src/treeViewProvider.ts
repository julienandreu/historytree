import * as vscode from 'vscode';
import { Logger } from './logger.js';

export class HistoryTreeItem extends vscode.TreeItem {
  public override readonly label: string;
  public override readonly collapsibleState: vscode.TreeItemCollapsibleState;

  constructor(
    label: string,
    collapsibleState: vscode.TreeItemCollapsibleState,
    command?: vscode.Command,
  ) {
    super(label, collapsibleState);
    this.label = label;
    this.collapsibleState = collapsibleState;
    if (command !== undefined) {
      this.command = command;
    }
  }
}

export class HistoryTreeProvider implements vscode.TreeDataProvider<HistoryTreeItem> {
  private readonly _onDidChangeTreeData: vscode.EventEmitter<
    HistoryTreeItem | undefined | null
  > = new vscode.EventEmitter<HistoryTreeItem | undefined | null>();
  public readonly onDidChangeTreeData: vscode.Event<
    HistoryTreeItem | undefined | null
  > = this._onDidChangeTreeData.event;

  private readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  public refresh(): void {
    this.logger.info('Refreshing History Tree');
    this._onDidChangeTreeData.fire(undefined);
  }

  public getTreeItem(element: HistoryTreeItem): HistoryTreeItem {
    return element;
  }

  public getChildren(element?: HistoryTreeItem): Thenable<HistoryTreeItem[]> {
    if (element === undefined) {
      this.logger.debug('Getting root children');
      return Promise.resolve(this.getRootItems());
    }

    this.logger.debug(`Getting children for: ${element.label}`);
    return Promise.resolve(this.getChildItems(element));
  }

  private getRootItems(): HistoryTreeItem[] {
    return [
      new HistoryTreeItem(
        'History Tree',
        vscode.TreeItemCollapsibleState.Expanded,
      ),
      new HistoryTreeItem(
        'Sample Item',
        vscode.TreeItemCollapsibleState.Collapsed,
      ),
    ];
  }

  private getChildItems(parent: HistoryTreeItem): HistoryTreeItem[] {
    if (parent.label === 'Sample Item') {
      return [
        new HistoryTreeItem(
          'Child 1',
          vscode.TreeItemCollapsibleState.None,
        ),
        new HistoryTreeItem(
          'Child 2',
          vscode.TreeItemCollapsibleState.None,
        ),
      ];
    }

    return [];
  }
}
