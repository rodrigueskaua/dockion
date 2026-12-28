import * as vscode from 'vscode';
import * as path from 'path';
import { existsSync } from 'fs';
import { ChildProcess } from 'child_process';
import { checkUp, logsArgs } from './compose';
import { changesList } from './events';
import { createNotifier } from './notifier';
import { findConflicts, wantedPorts } from './ports';
import { detectEngines, DockerError, dockerPath, Engine, isDockerUp, listStats, outputTerminal, run, startEngine, watchEvents } from './docker';
import { portUrl, webPorts } from './parse';
import { ContainerNode, Model, ProjectNode } from './model';
import { STANDALONE } from './nodes';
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
    vscode.commands.executeCommand('setContext', 'dockion.hasRunning', state === 'ok' && model.runningCount() > 0);
    // Once Docker answers again, the next time it goes down is worth asking about.
    if (state === 'ok') prompted = false;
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
            return await startEngine(engine, token);
          } catch (error) {
            vscode.window.showErrorMessage(vscode.l10n.t('Could not start {0}: {1}', engine.label, (error as Error).message));
            return undefined;
          }
        },
      );
      if (ready === undefined) return;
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

  const act = async (title: string, args: string[], options: { cwd?: string; busy?: string[]; recover?: { label: string; run: () => unknown } } = {}) => {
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
          const { recover } = options;
          // Not awaited: the row must stop loading while the message is still open.
          void vscode.window.showErrorMessage((error as Error).message, ...(recover ? [recover.label] : [])).then((choice) => {
            if (choice) recover?.run();
          });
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
  const printed = new WeakSet<vscode.Terminal>();

  const terminal = (name: string, args: string[], icon: string, keepOpen = false) => {
    const existing = terminals.get(name);
    if (existing && existing.exitStatus === undefined) {
      // One that only printed is not following anything, and would show old lines.
      if (!keepOpen && !printed.has(existing)) {
        existing.show();
        return;
      }
      if (printed.has(existing)) existing.dispose();
    }
    const inEditor = settings().get<string>('terminalLocation', 'editor') === 'editor';
    const options = {
      name,
      iconPath: new vscode.ThemeIcon(icon),
      ...(inEditor ? { location: { viewColumn: vscode.ViewColumn.Beside } } : {}),
    };
    // A terminal running docker closes as soon as it exits. Logs that are not followed exit right away.
    const created = keepOpen
      ? vscode.window.createTerminal({ ...options, pty: outputTerminal(args) })
      : vscode.window.createTerminal({ ...options, shellPath: dockerPath(), shellArgs: args });
    if (keepOpen) printed.add(created);
    terminals.set(name, created);
    created.show();
  };

  const ids = (target: Target): string[] => (target instanceof ProjectNode ? target.containers.map((container) => container.id) : [target.info.id]);

  const projectKeys = (node: ProjectNode): string[] => [`project:${node.name}`, ...ids(node)];

  const projectArgs = (node: ProjectNode, ...rest: string[]) => ['compose', '-p', node.name, ...rest];

  const upArgs = (node: ProjectNode, ...rest: string[]) => {
    const args = ['compose', '-p', node.name];
    if (node.workingDir) args.push('--project-directory', node.workingDir);
    const found = (files: string[]) => files.map((file) => path.resolve(node.workingDir ?? '', file)).filter((file) => existsSync(file));
    for (const file of found(node.configFiles)) args.push('-f', file);
    // Without these, a project created with --env-file comes up with other values.
    for (const file of found(node.envFiles)) args.push('--env-file', file);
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

  const startExisting = (node: ProjectNode) => act(vscode.l10n.t('Starting {0}', node.name), ['start', ...ids(node)], { busy: projectKeys(node) });

  const composeUp = async (node: ProjectNode) => {
    const workingDir = node.workingDir;
    if (!workingDir) return startExisting(node);
    const check = checkUp(workingDir, [...node.configFiles, ...node.envFiles], existsSync);
    const existing = vscode.l10n.t('Start existing containers');
    if (check.kind === 'no-folder') {
      const choice = await vscode.window.showWarningMessage(vscode.l10n.t('The folder of {0} was not found: {1}', node.name, workingDir), existing);
      return choice ? startExisting(node) : undefined;
    }
    if (check.kind === 'missing-files') {
      const anyway = vscode.l10n.t('Start anyway');
      const choice = await vscode.window.showWarningMessage(
        vscode.l10n.t('Some Compose files of {0} were not found', node.name),
        { modal: true, detail: check.files.join('\n') },
        existing,
        anyway,
      );
      if (choice === existing) return startExisting(node);
      if (choice !== anyway) return;
    }
    if (!(await confirmPorts(node))) return;
    await act(vscode.l10n.t('Starting {0}', node.name), upArgs(node, 'up', '-d'), {
      cwd: workingDir,
      busy: projectKeys(node),
      recover: { label: vscode.l10n.t('Open Compose file'), run: () => vscode.commands.executeCommand('dockion.openComposeFile', node) },
    });
  };

  // The row loads from the click on, since checking the ports can take a while.
  const projectUp = async (node: ProjectNode) => {
    const key = `project:${node.name}`;
    if (model.isBusy(key)) return;
    model.setBusy(projectKeys(node), true);
    try {
      await composeUp(node);
    } finally {
      model.setBusy(projectKeys(node), false);
    }
  };

  const projectLogs = async (node: ProjectNode) => {
    const services = [...new Set(node.containers.flatMap((container) => container.service ?? []))].sort();
    let chosen = services;
    if (services.length > 1) {
      const picked = await vscode.window.showQuickPick(
        services.map((label) => ({ label, picked: true })),
        { canPickMany: true, placeHolder: vscode.l10n.t('Show the logs of which services?') },
      );
      if (!picked || picked.length === 0) return;
      chosen = picked.map((item) => item.label);
    }
    const all = chosen.length === services.length;
    const follow = node.containers.some((container) => container.state === 'running' && (all || chosen.includes(container.service ?? '')));
    const name = `${node.name} (${all ? 'logs' : chosen.join(', ')})`;
    terminal(name, logsArgs(node.name, all ? [] : chosen, follow), 'output', !follow);
  };

  const attach = async (node: ContainerNode) => {
    const extension = 'ms-vscode-remote.remote-containers';
    if (vscode.extensions.getExtension(extension)) {
      await vscode.commands.executeCommand('remote-containers.attachToRunningContainer', node.info.id);
      return;
    }
    const install = vscode.l10n.t('Install');
    const choice = await vscode.window.showInformationMessage(vscode.l10n.t('Attaching to a container needs the Dev Containers extension.'), install);
    if (choice === install) await vscode.commands.executeCommand('workbench.extensions.installExtension', extension);
  };

  const stopAll = async () => {
    await reloadNow();
    if (model.failure !== undefined) return;
    const running = model.all().filter((container) => container.state === 'running');
    if (running.length === 0) {
      vscode.window.showInformationMessage(vscode.l10n.t('No containers are running.'));
      return;
    }
    const stop = vscode.l10n.t('Stop all');
    const choice = await vscode.window.showWarningMessage(
      vscode.l10n.t('Stop all running containers ({0})?', running.length),
      { modal: true, detail: running.map((container) => container.name).join('\n') },
      stop,
    );
    if (choice !== stop) return;
    const containers = running.map((container) => container.id);
    const projects = running.map((container) => `project:${container.project ?? STANDALONE}`);
    await act(vscode.l10n.t('Stopping all containers'), ['stop', ...containers], { busy: [...new Set(projects), ...containers] });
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
  register('dockion.projectUp', projectUp);
  register('dockion.projectLogs', projectLogs);
  register('dockion.attach', attach);
  register('dockion.stopAll', stopAll);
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
        { label: vscode.l10n.t('Show project logs'), command: 'projectLogs' },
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
      ...(running ? [{ label: vscode.l10n.t('Attach Visual Studio Code'), command: 'attach' }] : []),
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
