import * as vscode from 'vscode';

export class Logger {
  private readonly outputChannel: vscode.OutputChannel;

  constructor(outputChannelName: string) {
    this.outputChannel = vscode.window.createOutputChannel(outputChannelName);
  }

  public log(message: string): void {
    const timestamp = new Date().toISOString();
    this.outputChannel.appendLine(`[${timestamp}] ${message}`);
  }

  public error(message: string, error?: unknown): void {
    const timestamp = new Date().toISOString();
    const errorMessage = error instanceof Error ? error.message : String(error);
    this.outputChannel.appendLine(`[${timestamp}] ERROR: ${message}`);
    if (error !== undefined) {
      this.outputChannel.appendLine(`[${timestamp}] ${errorMessage}`);
      if (error instanceof Error && error.stack !== undefined) {
        this.outputChannel.appendLine(error.stack);
      }
    }
  }

  public warn(message: string): void {
    const timestamp = new Date().toISOString();
    this.outputChannel.appendLine(`[${timestamp}] WARN: ${message}`);
  }

  public info(message: string): void {
    const timestamp = new Date().toISOString();
    this.outputChannel.appendLine(`[${timestamp}] INFO: ${message}`);
  }

  public debug(message: string): void {
    const timestamp = new Date().toISOString();
    this.outputChannel.appendLine(`[${timestamp}] DEBUG: ${message}`);
  }

  public show(): void {
    this.outputChannel.show();
  }

  public dispose(): void {
    this.outputChannel.dispose();
  }
}
