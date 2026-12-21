import * as vscode from 'vscode';
import { Model } from './model';
import { escapeHtml, glyph, renderBody, viewStrings } from './render';
import { t } from './i18n';

const searchIcon = glyph('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>');
const closeIcon = glyph('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 14);
const gearIcon = glyph('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>');

export interface ViewMessage {
  type: 'ready' | 'filter' | 'action' | 'global' | 'url' | 'select' | 'copy' | 'extras';
  value?: string;
  action?: string;
  kind?: 'container' | 'project';
  id?: string;
  url?: string;
  filter?: string;
  extras?: string[];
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
      `<body data-i18n="${escapeHtml(JSON.stringify(viewStrings()))}"><div class="bar"><div class="find"><span class="mag" aria-hidden="true">${searchIcon}</span><input id="search" type="text" placeholder="${escapeHtml(t('Search containers'))}" spellcheck="false" aria-label="${escapeHtml(t('Search containers'))}"><button class="clear" id="clear" title="${escapeHtml(t('Clear search'))}" aria-label="${escapeHtml(t('Clear search'))}">${closeIcon}</button></div><button id="gear" title="${escapeHtml(t('Choose what to show'))}" aria-label="${escapeHtml(t('Choose what to show'))}">${gearIcon}</button>` +
      `</div>` +
      `<div id="root"></div><script nonce="${nonce}" src="${js}"></script></body></html>`;
    view.webview.onDidReceiveMessage((message: ViewMessage) => {
      if (message.type === 'ready') {
        this.model.setExtras(message.extras ?? []);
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
