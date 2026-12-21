import * as vscode from 'vscode';
import { ChildProcess, spawn } from 'child_process';
import { dockerEnv, dockerPath, run } from './docker';
import { detailsStrings, renderDetails, renderShell } from './details-render';
import { escapeHtml } from './render';
import { Model } from './model';
import { parseInspect } from './parse';

export class DetailsPanel {
  private panel: vscode.WebviewPanel | undefined;
  private current: string | undefined;
  private tab: 'info' | 'logs' = 'info';
  private logs: ChildProcess | undefined;
  private logsDone = false;
  private brandBase = '';

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly model: Model,
    private readonly onAction: (action: string, id: string) => void,
    private readonly onUrl: (url: string) => void,
  ) {
    model.onChange(() => {
      if (this.panel && this.current) this.render();
    });
  }

  async show(id: string, tab?: 'info' | 'logs'): Promise<void> {
    const changed = this.current !== id;
    this.current = id;
    if (tab) this.tab = tab;
    if (!this.panel) this.create();
    else if (changed) this.panel.reveal(undefined, true);
    if (changed) {
      this.stopLogs();
      this.panel?.webview.postMessage({ type: 'reset' });
    }
    if (changed) this.logsDone = false;
    if (tab) this.panel?.webview.postMessage({ type: 'tab', tab });
    await this.render();
  }

  private create(): void {
    const media = vscode.Uri.joinPath(this.extensionUri, 'media');
    const panel = vscode.window.createWebviewPanel('dockion.details', vscode.l10n.t('Container'), { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [media],
    });
    this.panel = panel;
    const webview = panel.webview;
    const nonce = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    const uri = (...parts: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(media, ...parts));
    this.brandBase = uri('brands').toString();
    webview.html =
      `<!DOCTYPE html><html><head><meta charset="UTF-8">` +
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data:;">` +
      `<link rel="stylesheet" href="${uri('details.css')}"><link rel="stylesheet" href="${uri('brands.css')}"></head>` +
      `<body data-i18n="${escapeHtml(JSON.stringify(detailsStrings()))}">${renderShell()}<script nonce="${nonce}" src="${uri('details.js')}"></script></body></html>`;
    webview.onDidReceiveMessage(async (message) => {
      if (message.type === 'ready') {
        this.panel?.webview.postMessage({ type: 'tab', tab: this.tab });
        this.render();
      }
      else if (message.type === 'tab') {
        this.tab = message.tab;
        if (this.tab === 'logs') this.startLogs();
        else this.stopLogs();
      } else if (message.type === 'action' && this.current) this.onAction(message.action, this.current);
      else if (message.type === 'url') this.onUrl(message.url);
      else if (message.type === 'terminal' && this.current) this.onAction('logsTerminal', this.current);
      else if (message.type === 'save') await this.save(message.text);
      else if (message.type === 'copy') {
        await vscode.env.clipboard.writeText(message.value);
        vscode.window.setStatusBarMessage(vscode.l10n.t('Copied'), 2000);
      }
    });
    panel.onDidDispose(() => {
      this.stopLogs();
      this.panel = undefined;
      this.current = undefined;
    });
  }

  private async render(): Promise<void> {
    const id = this.current;
    const panel = this.panel;
    if (!id || !panel) return;
    const info = this.model.container(id)?.info;
    if (!info) {
      panel.webview.postMessage({ type: 'render', head: `<p>${escapeHtml(vscode.l10n.t('This container no longer exists.'))}</p>`, info: '' });
      this.stopLogs();
      return;
    }
    try {
      const raw = JSON.parse(await run(['inspect', id]))[0];
      panel.title = info.service ?? info.name;
      const rendered = renderDetails(parseInspect(raw), info.status, (brand) => `${this.brandBase}/${brand}.svg`, Date.now(), this.model.isBusy(id));
      panel.webview.postMessage({ type: 'render', head: rendered.head, info: rendered.info });
      if (this.tab === 'logs' && !this.logs && (info.state === 'running' || !this.logsDone)) this.startLogs();
    } catch (error) {
      panel.webview.postMessage({ type: 'render', head: `<p>${(error as Error).message.replace(/</g, '&lt;')}</p>`, info: '' });
    }
  }

  private startLogs(): void {
    this.stopLogs();
    this.logsDone = false;
    const id = this.current;
    const panel = this.panel;
    if (!id || !panel) return;
    panel.webview.postMessage({ type: 'reset' });
    let buffer = '';
    let timer: NodeJS.Timeout | undefined;
    const flush = () => {
      timer = undefined;
      if (buffer) panel.webview.postMessage({ type: 'log', text: buffer });
      buffer = '';
    };
    const child = spawn(dockerPath(), ['logs', '-f', '--timestamps', '--tail', '500', id], { env: dockerEnv() });
    const push = (chunk: Buffer) => {
      buffer += chunk.toString();
      if (!timer) timer = setTimeout(flush, 80);
    };
    child.stdout.on('data', push);
    child.stderr.on('data', push);
    child.on('error', () => undefined);
    child.on('close', () => {
      if (this.logs !== child) return;
      flush();
      this.logs = undefined;
      this.logsDone = true;
      panel.webview.postMessage({ type: 'logend' });
    });
    this.logs = child;
  }

  private async save(text: string): Promise<void> {
    const name = this.model.container(this.current ?? '')?.info.name ?? 'container';
    const target = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(`${name}.log`), filters: { [vscode.l10n.t('Logs')]: ['log', 'txt'] } });
    if (target) await vscode.workspace.fs.writeFile(target, Buffer.from(text, 'utf8'));
  }

  private stopLogs(): void {
    this.logs?.removeAllListeners();
    this.logs?.stdout?.removeAllListeners();
    this.logs?.stderr?.removeAllListeners();
    this.logs?.kill();
    this.logs = undefined;
  }
}
