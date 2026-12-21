import * as vscode from 'vscode';
import { Model } from './model';
import { renderBody } from './render';

export interface ViewMessage {
  type: 'ready' | 'filter' | 'action' | 'global' | 'url' | 'select';
  value?: string;
  action?: string;
  kind?: 'container' | 'project';
  id?: string;
  url?: string;
  filter?: string;
}

export class DockerView implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private brandBase = '';
  private visibility: Array<() => void> = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly model: Model,
    private readonly onMessage: (message: ViewMessage) => void,
  ) {
    model.onChange(() => this.render());
    model.onUsage(() => this.postUsage());
  }

  get visible(): boolean {
    return this.view?.visible ?? false;
  }

  onVisibility(listener: () => void): void {
    this.visibility.push(listener);
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const media = vscode.Uri.joinPath(this.extensionUri, 'media');
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const nonce = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    const css = view.webview.asWebviewUri(vscode.Uri.joinPath(media, 'view.css'));
    const js = view.webview.asWebviewUri(vscode.Uri.joinPath(media, 'view.js'));
    const brandsCss = view.webview.asWebviewUri(vscode.Uri.joinPath(media, 'brands.css'));
    this.brandBase = view.webview.asWebviewUri(vscode.Uri.joinPath(media, 'brands')).toString();
    view.webview.html =
      `<!DOCTYPE html><html><head><meta charset="UTF-8">` +
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${view.webview.cspSource}; script-src 'nonce-${nonce}'; img-src ${view.webview.cspSource} data:;">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${brandsCss}"></head>` +
      `<body><div class="bar"><input id="search" type="text" placeholder="Search containers" spellcheck="false">` +
      `</div>` +
      `<div id="root"></div><script nonce="${nonce}" src="${js}"></script></body></html>`;
    view.webview.onDidReceiveMessage((message: ViewMessage) => {
      if (message.type === 'ready') {
        this.model.setFilter(message.filter ?? '');
        this.render();
        this.postUsage();
        return;
      }
      this.onMessage(message);
    });
    view.onDidChangeVisibility(() => this.visibility.forEach((listener) => listener()));
    view.onDidDispose(() => {
      this.view = undefined;
      this.visibility.forEach((listener) => listener());
    });
    this.visibility.forEach((listener) => listener());
  }

  postUsage(): void {
    this.view?.webview.postMessage({ type: 'usage', ...this.model.usageText() });
  }

  render(): void {
    this.view?.webview.postMessage({ type: 'render', html: renderBody(this.model.snapshot(), (brand) => `${this.brandBase}/${brand}.svg`) });
  }
}
