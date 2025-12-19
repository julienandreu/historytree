import * as vscode from 'vscode';
import { HistoryTreeProvider } from './treeViewProvider.js';
import { Logger } from './logger.js';

let logger: Logger | undefined;

export function activate(context: vscode.ExtensionContext): void {
  logger = new Logger('History Tree');
  logger.info('History Tree extension is now active');

  const treeProvider = new HistoryTreeProvider(logger);

  const treeView = vscode.window.createTreeView('historyTree', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });

  const refreshCommand = vscode.commands.registerCommand(
    'historyTree.refresh',
    () => {
      logger?.info('Refresh command executed');
      treeProvider.refresh();
    },
  );

  context.subscriptions.push(
    logger,
    treeView,
    refreshCommand,
  );

  logger.info('History Tree extension initialized successfully');
}

export function deactivate(): void {
  logger?.info('History Tree extension is deactivating');
  logger?.dispose();
  logger = undefined;
}
