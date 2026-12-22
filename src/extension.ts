import * as vscode from 'vscode';
import * as path from 'path';
import { existsSync } from 'fs';
import { ChildProcess } from 'child_process';
import { changesList } from './events';
import { createNotifier } from './notifier';
import { findConflicts, wantedPorts } from './ports';
import { detectEngines, DockerError, dockerPath, Engine, isDockerUp, listStats, run, watchEvents, waitForDocker } from './docker';
import { portUrl, webPorts } from './parse';
import { ContainerNode, Model, ProjectNode } from './model';
import { DetailsPanel } from './details';
import { DockerView, ViewMessage } from './view';
import { setTranslator } from './i18n';
import { isWebUrl } from './extras';

type Target = ContainerNode | ProjectNode;

export function activate(context: vscode.ExtensionContext): void {
  setTranslator((message, ...args) => vscode.l10n.t(message, ...args));
  const model = new Model();
  const settings = () => vscode.workspace.getConfiguration('dockion');
  let refreshTimer: NodeJS.Timeout | undefined;
  let retryTimer: NodeJS.Timeout | undefined;
  let events: ChildProcess | undefined;
  let retryDelay = 3000;
  let disposed = false;
  let prompted = false;
  let starting = false;

  const setState = (state: string) => vscode.commands.executeCommand('setContext', 'dockion.state', state);

  const promptStart = async () => {
    if (prompted || starting || !settings().get<boolean>('promptToStartDocker', true)) return;
    prompted = true;
    const start = vscode.l10n.t('Start Docker');
    const choice = await vscode.window.showInformationMessage(vscode.l10n.t('Docker is not running. Start it now?'), start, vscode.l10n.t('Not now'));
    if (choice === start) await startDocker();
  };

  const reloadNow = async () => {
    await model.refresh();
    const state = model.failure ?? 'ok';
    setState(state);
    if (state === 'down') promptStart();
  };

  const reload = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(reloadNow, 250);
  };

  let lastEventAt = 0;
  const notifyProblem = createNotifier((id) => details.show(id, 'logs'));

  const startEvents = () => {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    events?.removeAllListeners();
    events?.kill();
    events = watchEvents(
      (event) => {
        retryDelay = 3000;
        lastEventAt = Math.max(lastEventAt, event.time);
        void notifyProblem(event);
        if (changesList(event)) reload();
      },
      () => {
        reload();
        if (disposed || retryTimer) return;
        retryTimer = setTimeout(startEvents, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30000);
      },
      lastEventAt > 0 ? Math.floor(lastEventAt / 1000) : undefined,
    );
  };

  const pickEngine = async (engines: Engine[]): Promise<Engine | undefined> => {
    if (engines.length === 1) return engines[0];
    const remembered = context.globalState.get<string>('dockion.engine');
    const sorted = [...engines].sort((a, b) => (a.id === remembered ? -1 : b.id === remembered ? 1 : 0));
    const picked = await vscode.window.showQuickPick(
      sorted.map((engine) => ({ label: engine.label, engine })),
      { placeHolder: vscode.l10n.t('Which Docker engine should be started?') },
    );
    if (picked) await context.globalState.update('dockion.engine', picked.engine.id);
    return picked?.engine;
  };

  const startDocker = async () => {
    if (starting) return;
    starting = true;
    try {
      if (await isDockerUp()) {
        startEvents();
        await reloadNow();
        return;
      }
      const engines = await detectEngines();
      if (engines.length === 0) {
        const choice = await vscode.window.showErrorMessage(vscode.l10n.t('No Docker engine was found on this machine.'), vscode.l10n.t('Install Docker'));
        if (choice) vscode.env.openExternal(vscode.Uri.parse('https://docs.docker.com/get-docker/'));
        return;
      }
      const engine = await pickEngine(engines);
      if (!engine) return;
      const ready = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: vscode.l10n.t('Starting {0}', engine.label), cancellable: true },
        async (_progress, token) => {
          try {
            await engine.start();
          } catch (error) {
            vscode.window.showErrorMessage(vscode.l10n.t('Could not start {0}: {1}', engine.label, (error as Error).message));
            return false;
          }
          return waitForDocker(120000, token);
        },
      );
      if (ready) {
        startEvents();
        await reloadNow();
        vscode.window.setStatusBarMessage(vscode.l10n.t('Docker is running'), 4000);
      } else {
        vscode.window.showWarningMessage(vscode.l10n.t('Docker did not become ready in time. Try again or start it manually.'));
      }
    } finally {
      starting = false;
    }
  };

  const act = async (title: string, args: string[], options: { cwd?: string; busy?: string[] } = {}) => {
    const keys = options.busy ?? [];
    model.setBusy(keys, true);
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title }, async () => {
      try {
        await run(args, options.cwd);
      } catch (error) {
        if (error instanceof DockerError && error.kind === 'down') {
          prompted = false;
          promptStart();
        } else {
          vscode.window.showErrorMessage((error as Error).message);
        }
      }
    });
    try {
      await reloadNow();
    } finally {
      model.setBusy(keys, false);
    }
  };

  const terminals = new Map<string, vscode.Terminal>();

  const terminal = (name: string, args: string[], icon: string) => {
    const existing = terminals.get(name);
    if (existing && existing.exitStatus === undefined) {
      existing.show();
      return;
    }
    const inEditor = settings().get<string>('terminalLocation', 'editor') === 'editor';
    const created = vscode.window.createTerminal({
      name,
      shellPath: dockerPath(),
      shellArgs: args,
      iconPath: new vscode.ThemeIcon(icon),
      ...(inEditor ? { location: { viewColumn: vscode.ViewColumn.Beside } } : {}),
    });
    terminals.set(name, created);
    created.show();
  };

  const ids = (target: Target): string[] => (target instanceof ProjectNode ? target.containers.map((container) => container.id) : [target.info.id]);

  const projectKeys = (node: ProjectNode): string[] => [`project:${node.name}`, ...ids(node)];

  const projectArgs = (node: ProjectNode, ...rest: string[]) => ['compose', '-p', node.name, ...rest];

  const upArgs = (node: ProjectNode, ...rest: string[]) => {
    const args = ['compose', '-p', node.name];
    if (node.workingDir) args.push('--project-directory', node.workingDir);
    for (const file of node.configFiles.filter((item) => existsSync(item))) args.push('-f', file);
    return [...args, ...rest];
  };

  const confirmPorts = async (node: ProjectNode): Promise<boolean> => {
    if (!settings().get<boolean>('warnPortConflicts', true) || !node.workingDir) return true;
    let wanted;
    try {
      wanted = wantedPorts(JSON.parse(await run(upArgs(node, 'config', '--format', 'json'), node.workingDir, 15000)));
    } catch {
      return true;
    }
    const conflicts = findConflicts(wanted, model.all(), node.name);
    if (conflicts.length === 0) return true;
    const start = vscode.l10n.t('Start anyway');
    const detail = conflicts.map((item) => vscode.l10n.t('Port {0} ({1}) is in use by {2}', item.port, item.service, item.holder)).join('\n');
    const choice = await vscode.window.showWarningMessage(vscode.l10n.t('{0} needs ports that are already in use', node.name), { modal: true, detail }, start);
    return choice === start;
  };

  const openUrl = (url: string) => {
    if (isWebUrl(url)) vscode.env.openExternal(vscode.Uri.parse(url));
  };

  const pickUrl = async (node: ContainerNode): Promise<string | undefined> => {
    const urls = webPorts(node.info.ports).map(portUrl);
    if (urls.length <= 1) return urls[0];
    return vscode.window.showQuickPick(urls, { placeHolder: vscode.l10n.t('Open {0} at', node.info.service ?? node.info.name) });
  };

  const projectFile = (node: ProjectNode): string | undefined => {
    const files = node.configFiles;
    if (files.length > 0) return files[0];
    return node.workingDir ? path.join(node.workingDir, 'docker-compose.yml') : undefined;
  };

  const register = (command: string, handler: (...args: any[]) => unknown) => context.subscriptions.push(vscode.commands.registerCommand(command, handler));

  register('dockion.refresh', reloadNow);
  register('dockion.startDocker', startDocker);
  register('dockion.start', (node: ContainerNode) => act(vscode.l10n.t('Starting container'), ['start', ...ids(node)], { busy: ids(node) }));
  register('dockion.stop', (node: ContainerNode) => act(vscode.l10n.t('Stopping container'), ['stop', ...ids(node)], { busy: ids(node) }));
  register('dockion.restart', (node: ContainerNode) => act(vscode.l10n.t('Restarting container'), ['restart', ...ids(node)], { busy: ids(node) }));
  register('dockion.logs', (node: ContainerNode) => details.show(node.info.id, 'logs'));
  register('dockion.logsTerminal', (node: ContainerNode) =>
    terminal(`${node.info.service ?? node.info.name} (logs)`, ['logs', '-f', '--tail', '200', node.info.id], 'output'),
  );
  register('dockion.shell', (node: ContainerNode) =>
    terminal(`${node.info.service ?? node.info.name} (shell)`, ['exec', '-it', node.info.id, 'sh', '-c', 'command -v bash >/dev/null && exec bash || exec sh'], 'terminal'),
  );
  register('dockion.openBrowser', async (node: ContainerNode) => {
    const url = await pickUrl(node);
    if (url) openUrl(url);
  });
  register('dockion.openUrl', (url: string) => openUrl(url));
  register('dockion.copyUrl', async (node: ContainerNode) => {
    const url = await pickUrl(node);
    if (url) {
      await vscode.env.clipboard.writeText(url);
      vscode.window.setStatusBarMessage(vscode.l10n.t('Copied {0}', url), 3000);
    }
  });
  register('dockion.copyId', async (node: ContainerNode) => {
    await vscode.env.clipboard.writeText(node.info.id);
    vscode.window.setStatusBarMessage(vscode.l10n.t('Copied container id'), 3000);
  });
  register('dockion.inspect', async (node: ContainerNode) => {
    try {
      const content = await run(['inspect', node.info.id]);
      const document = await vscode.workspace.openTextDocument({ language: 'json', content });
      vscode.window.showTextDocument(document, { preview: true });
    } catch (error) {
      vscode.window.showErrorMessage((error as Error).message);
    }
  });
  register('dockion.projectUp', (node: ProjectNode) =>
    node.workingDir
      ? confirmPorts(node).then((go) => (go ? act(vscode.l10n.t('Starting {0}', node.name), upArgs(node, 'up', '-d'), { cwd: node.workingDir, busy: projectKeys(node) }) : undefined))
      : act(vscode.l10n.t('Starting {0}', node.name), ['start', ...ids(node)], { busy: projectKeys(node) }),
  );
  register('dockion.projectStop', (node: ProjectNode) => act(vscode.l10n.t('Stopping {0}', node.name), projectArgs(node, 'stop'), { busy: projectKeys(node) }));
  register('dockion.projectRestart', (node: ProjectNode) => act(vscode.l10n.t('Restarting {0}', node.name), projectArgs(node, 'restart'), { busy: projectKeys(node) }));
  register('dockion.openComposeFile', async (node: ProjectNode) => {
    const file = projectFile(node);
    if (!file) return;
    try {
      await vscode.window.showTextDocument(vscode.Uri.file(file));
    } catch {
      vscode.window.showWarningMessage(vscode.l10n.t('Compose file not found: {0}', file));
    }
  });
  register('dockion.openProjectFolder', (node: ProjectNode) => {
    if (node.workingDir) vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(node.workingDir), { forceNewWindow: true });
  });
  register('dockion.revealProject', (node: ProjectNode) => {
    if (node.workingDir) vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(node.workingDir));
  });

  const moreItems = (message: ViewMessage): Array<{ label: string; command: string }> => {
    if (message.kind === 'project') {
      return [
        { label: vscode.l10n.t('Restart project'), command: 'projectRestart' },
        { label: vscode.l10n.t('Open Compose file'), command: 'openComposeFile' },
        { label: vscode.l10n.t('Open project folder in new window'), command: 'openProjectFolder' },
        { label: vscode.l10n.t('Reveal in Finder'), command: 'revealProject' },
      ];
    }
    const node = model.container(message.id ?? '');
    const running = node?.info.state === 'running';
    const web = node ? webPorts(node.info.ports).length > 0 : false;
    return [
      { label: vscode.l10n.t('Show details'), command: 'openDetails' },
      ...(running ? [{ label: vscode.l10n.t('Restart'), command: 'restart' }] : []),
      { label: vscode.l10n.t('Show logs'), command: 'logs' },
      { label: vscode.l10n.t('Show logs in terminal'), command: 'logsTerminal' },
      ...(running ? [{ label: vscode.l10n.t('Open shell'), command: 'shell' }] : []),
      ...(running && web ? [{ label: vscode.l10n.t('Open in browser'), command: 'openBrowser' }, { label: vscode.l10n.t('Copy URL'), command: 'copyUrl' }] : []),
      { label: vscode.l10n.t('Copy container ID'), command: 'copyId' },
      { label: vscode.l10n.t('Inspect'), command: 'inspect' },
    ];
  };

  const handle = async (message: ViewMessage) => {
    if (message.type === 'filter') {
      model.setFilter(message.value ?? '');
      return;
    }
    if (message.type === 'extras') {
      model.setExtras(message.extras ?? []);
      return;
    }
    if (message.type === 'copy' && message.value) {
      await vscode.env.clipboard.writeText(message.value);
      vscode.window.setStatusBarMessage(vscode.l10n.t('Copied {0}', message.value.length > 40 ? `${message.value.slice(0, 40)}…` : message.value), 2000);
      return;
    }
    if (message.type === 'select' && message.id) {
      details.show(message.id);
      return;
    }
    if (message.type === 'url' && message.url) {
      openUrl(message.url);
      return;
    }
    if (message.type === 'global') {
      if (message.action === 'startDocker') startDocker();
      else if (message.action === 'refresh') reloadNow();
      else if (message.action === 'openSettings') vscode.commands.executeCommand('workbench.action.openSettings', 'dockion.dockerPath');
      else if (message.action === 'customize') vscode.commands.executeCommand('workbench.action.openSettings', '@ext:rodrigueskaua.dockion');
      else if (message.action === 'install') openUrl('https://docs.docker.com/get-docker/');
      return;
    }
    if (message.type !== 'action' || !message.id || !message.action) return;
    const node = message.kind === 'project' ? model.project(message.id) : model.container(message.id);
    if (!node) return;
    if (message.action === 'more') {
      const picked = await vscode.window.showQuickPick(moreItems(message), { placeHolder: vscode.l10n.t('More actions') });
      if (picked) vscode.commands.executeCommand(`dockion.${picked.command}`, node);
      return;
    }
    vscode.commands.executeCommand(`dockion.${message.action}`, node);
  };

  const details = new DetailsPanel(
    context.extensionUri,
    model,
    (action, id) => {
      const node = model.container(id);
      if (node) vscode.commands.executeCommand(`dockion.${action}`, node);
    },
    openUrl,
  );
  register('dockion.openDetails', (node: ContainerNode) => details.show(node.info.id));

  const dockerView = new DockerView(context.extensionUri, model, handle);

  let usageTimer: NodeJS.Timeout | undefined;
  let polling = false;
  const wantUsage = () => settings().get<boolean>('showUsage', true) && dockerView.visible && model.failure === undefined && model.runningCount() > 0;
  const scheduleUsage = (delay: number) => {
    if (usageTimer || polling || disposed || !wantUsage()) return;
    usageTimer = setTimeout(tickUsage, delay);
  };
  const tickUsage = async () => {
    usageTimer = undefined;
    if (disposed || polling) return;
    if (!wantUsage()) {
      model.setUsage(new Map());
      return;
    }
    polling = true;
    try {
      model.setUsage(await listStats());
    } catch {
      model.setUsage(new Map());
    }
    polling = false;
    scheduleUsage(3000);
  };
  const syncUsage = () => {
    if (wantUsage()) {
      scheduleUsage(400);
      return;
    }
    clearTimeout(usageTimer);
    usageTimer = undefined;
    model.setUsage(new Map());
  };
  const syncShown = () =>
    model.setShown([['volumes', 'showVolumes'], ['images', 'showImages']].filter(([, key]) => settings().get<boolean>(key, true)).map(([kind]) => kind));
  syncShown();
  model.onChange(syncUsage);
  dockerView.onVisibility(syncUsage);
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('dockion.showUsage')) syncUsage();
      if (event.affectsConfiguration('dockion.showVolumes') || event.affectsConfiguration('dockion.showImages')) syncShown();
    }),
  );

  context.subscriptions.push(vscode.window.registerWebviewViewProvider('dockion.containers', dockerView, { webviewOptions: { retainContextWhenHidden: true } }), {
    dispose: () => {
      disposed = true;
      events?.removeAllListeners();
      events?.kill();
      clearTimeout(refreshTimer);
      clearTimeout(retryTimer);
      clearTimeout(usageTimer);
    },
  });
  const safetyTimer = setInterval(reload, 60000);
  reloadNow();
  startEvents();
  context.subscriptions.push({ dispose: () => clearInterval(safetyTimer) });
}

export function deactivate(): void {}
