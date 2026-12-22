import { execFile, spawn, ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { DockerEvent, parseEvent } from './events';
import { ImageInfo, parseImage, parseVolume, VolumeInfo } from './extras';
import { classifyFailure, ContainerInfo, DockerFailure, parseContainer } from './parse';
import { mergeLogs } from './problems';
import { parseStats, scaleCpu, Usage } from './stats';

export class DockerError extends Error {
  constructor(
    message: string,
    readonly kind: DockerFailure,
  ) {
    super(message);
  }
}

export const dockerPath = (): string => vscode.workspace.getConfiguration('dockion').get<string>('dockerPath', 'docker');

export const dockerEnv = (): NodeJS.ProcessEnv => {
  const home = os.homedir();
  const extra =
    process.platform === 'win32'
      ? ['C:\\Program Files\\Docker\\Docker\\resources\\bin']
      : ['/usr/local/bin', '/opt/homebrew/bin', path.join(home, '.orbstack', 'bin'), '/Applications/Docker.app/Contents/Resources/bin'];
  return { ...process.env, PATH: [...extra, process.env.PATH ?? ''].join(path.delimiter) };
};

export const run = (args: string[], cwd?: string, timeout?: number): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(dockerPath(), args, { cwd, env: dockerEnv(), maxBuffer: 64 * 1024 * 1024, timeout }, (error, stdout, stderr) => {
      if (error) {
        const message = (stderr || error.message).trim();
        reject(new DockerError(message, classifyFailure(message, (error as NodeJS.ErrnoException).code)));
        return;
      }
      resolve(stdout);
    });
  });

export const listContainers = async (): Promise<ContainerInfo[]> => {
  const output = await run(['ps', '-a', '--no-trunc', '--format', '{{json .}}']);
  return output
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => parseContainer(JSON.parse(line)));
};

const rows = (output: string): Array<Record<string, string>> =>
  output
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));

export const listVolumes = async (): Promise<VolumeInfo[]> => rows(await run(['volume', 'ls', '--format', '{{json .}}'], undefined, 15000)).map(parseVolume);

export const listImages = async (): Promise<ImageInfo[]> => rows(await run(['image', 'ls', '--format', '{{json .}}'], undefined, 15000)).map(parseImage);

let cpuCache: { path: string; at: number; count: number } | undefined;

const cpuCount = async (): Promise<number> => {
  const now = Date.now();
  if (cpuCache && cpuCache.path === dockerPath() && now - cpuCache.at < 60000) return cpuCache.count;
  let count = 1;
  try {
    const value = Number((await run(['info', '--format', '{{.NCPU}}'], undefined, 15000)).trim());
    if (Number.isFinite(value) && value >= 1) count = Math.floor(value);
  } catch {
    count = cpuCache?.count ?? 1;
  }
  cpuCache = { path: dockerPath(), at: now, count };
  return count;
};

export const listStats = async (): Promise<Map<string, Usage>> => {
  const [output, cpus] = await Promise.all([run(['stats', '--no-stream', '--no-trunc', '--format', '{{json .}}'], undefined, 15000), cpuCount()]);
  return scaleCpu(parseStats(output), cpus);
};

export const recentLogs = (id: string, count = 5): Promise<string[]> =>
  new Promise((resolve) => {
    execFile(dockerPath(), ['logs', '--tail', String(count), '--timestamps', id], { env: dockerEnv(), maxBuffer: 4 * 1024 * 1024, timeout: 10000 }, (_error, stdout, stderr) => {
      resolve(mergeLogs(stdout ?? '', stderr ?? '', count));
    });
  });

export const isDockerUp = async (): Promise<boolean> => {
  try {
    await run(['info', '--format', '{{.ServerVersion}}']);
    return true;
  } catch {
    return false;
  }
};

export const watchEvents = (onEvent: (event: DockerEvent) => void, onClose: () => void, since?: number): ChildProcess => {
  const args = ['events', '--format', '{{json .}}', '--filter', 'type=container', '--filter', 'type=volume', '--filter', 'type=image'];
  if (since !== undefined) args.push('--since', String(since));
  const child = spawn(dockerPath(), args, { env: dockerEnv() });
  let pending = '';
  child.stdout.on('data', (chunk: Buffer) => {
    pending += chunk.toString('utf8');
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) {
      const event = parseEvent(line);
      if (event) onEvent(event);
    }
  });
  child.on('error', onClose);
  child.on('close', onClose);
  return child;
};

export interface Engine {
  id: string;
  label: string;
  start: () => Promise<void>;
}

const which = (command: string): Promise<boolean> =>
  new Promise((resolve) => {
    execFile(process.platform === 'win32' ? 'where' : 'which', [command], { env: dockerEnv() }, (error) => resolve(!error));
  });

const launch = (command: string, args: string[]): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: dockerEnv(), detached: true, stdio: 'ignore' });
    child.on('error', reject);
    child.unref();
    resolve();
  });

export const detectEngines = async (): Promise<Engine[]> => {
  const engines: Engine[] = [];
  if (process.platform === 'darwin') {
    if (existsSync('/Applications/OrbStack.app')) {
      engines.push({ id: 'orbstack', label: 'OrbStack', start: () => launch('open', ['-g', '-a', 'OrbStack']) });
    }
    if (existsSync('/Applications/Docker.app')) {
      engines.push({ id: 'docker-desktop', label: 'Docker Desktop', start: () => launch('open', ['-g', '-a', 'Docker']) });
    }
    if (await which('colima')) {
      engines.push({ id: 'colima', label: 'Colima', start: () => launch('colima', ['start']) });
    }
  } else if (process.platform === 'win32') {
    const exe = 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe';
    if (existsSync(exe)) engines.push({ id: 'docker-desktop', label: 'Docker Desktop', start: () => launch(exe, []) });
  } else {
    if (await which('systemctl')) {
      engines.push({
        id: 'systemd',
        label: vscode.l10n.t('Docker service (systemd, asks for sudo)'),
        start: async () => {
          const terminal = vscode.window.createTerminal({ name: vscode.l10n.t('Start Docker') });
          terminal.show();
          terminal.sendText('sudo systemctl start docker');
        },
      });
    }
  }
  return engines;
};

export const waitForDocker = async (timeoutMs: number, token: vscode.CancellationToken): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !token.isCancellationRequested) {
    if (await isDockerUp()) return true;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return false;
};
