import { parseMounts } from './extras';

export interface PortMapping {
  host: number;
  container: number;
  protocol: string;
}

export interface ContainerInfo {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  ports: PortMapping[];
  project: string | undefined;
  service: string | undefined;
  workingDir: string | undefined;
  configFiles: string[];
  envFiles: string[];
  mounts: string[];
}

const NON_WEB_PORTS = new Set([
  22, 25, 53, 110, 143, 465, 587, 993, 995, 1025, 1433, 1521, 2181, 3306, 4222, 5432, 5433, 5672, 6379, 6380, 9042, 9092, 11211, 27017,
]);

export const parseLabels = (raw: string): Record<string, string> => {
  const labels: Record<string, string> = {};
  let key: string | undefined;
  for (const part of raw.split(',')) {
    const index = part.indexOf('=');
    if (index > 0) {
      key = part.slice(0, index);
      labels[key] = part.slice(index + 1);
    } else if (key !== undefined) {
      labels[key] += `,${part}`;
    }
  }
  return labels;
};

export const parsePorts = (raw: string): PortMapping[] => {
  const seen = new Set<string>();
  const result: PortMapping[] = [];
  for (const part of raw.split(',')) {
    const match = part.trim().match(/(?:.*:)?(\d+)(?:-(\d+))?->(\d+)(?:-(\d+))?\/(tcp|udp|sctp)$/);
    if (!match) continue;
    const hostStart = Number(match[1]);
    const hostEnd = match[2] ? Number(match[2]) : hostStart;
    const containerStart = Number(match[3]);
    const protocol = match[5];
    for (let offset = 0; offset <= hostEnd - hostStart && offset < 32; offset += 1) {
      const key = `${hostStart + offset}:${containerStart + offset}/${protocol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ host: hostStart + offset, container: containerStart + offset, protocol });
    }
  }
  return result;
};

export const webPorts = (ports: PortMapping[]): PortMapping[] =>
  ports.filter((port) => port.protocol === 'tcp' && !NON_WEB_PORTS.has(port.container));

export const portUrl = (port: PortMapping): string => {
  const secure = port.container === 443 || port.container === 8443 || port.host === 443;
  const scheme = secure ? 'https' : 'http';
  const defaultPort = secure ? 443 : 80;
  return port.host === defaultPort ? `${scheme}://localhost` : `${scheme}://localhost:${port.host}`;
};

export const parseContainer = (row: Record<string, string>): ContainerInfo => {
  const labels = parseLabels(row.Labels ?? '');
  return {
    id: row.ID,
    name: row.Names,
    image: row.Image,
    state: row.State,
    status: row.Status,
    ports: parsePorts(row.Ports ?? ''),
    project: labels['com.docker.compose.project'],
    service: labels['com.docker.compose.service'],
    workingDir: labels['com.docker.compose.project.working_dir'],
    configFiles: (labels['com.docker.compose.project.config_files'] ?? '').split(',').filter(Boolean),
    envFiles: (labels['com.docker.compose.project.environment_file'] ?? '').split(',').filter(Boolean),
    mounts: parseMounts(row.Mounts ?? ''),
  };
};

export type DockerFailure = 'missing' | 'down' | 'other';

export const classifyFailure = (message: string, code?: string): DockerFailure => {
  if (code === 'ENOENT') return 'missing';
  if (/cannot connect to the docker daemon|is the docker daemon running|error during connect|docker\.sock|pipe\/docker|no such file or directory/i.test(message)) {
    return 'down';
  }
  return 'other';
};

export interface MountInfo {
  type: string;
  source: string;
  destination: string;
  writable: boolean;
}

export interface Details {
  id: string;
  name: string;
  image: string;
  state: string;
  health: string | undefined;
  created: string;
  startedAt: string;
  restartPolicy: string;
  command: string;
  networks: Array<{ name: string; ip: string }>;
  ports: PortMapping[];
  mounts: MountInfo[];
  env: Array<{ key: string; value: string }>;
  labels: Array<{ key: string; value: string }>;
}

const pairs = (entries: Array<[string, string]>): Array<{ key: string; value: string }> =>
  entries.map(([key, value]) => ({ key, value })).sort((a, b) => a.key.localeCompare(b.key));

export const parseInspect = (raw: any): Details => {
  const ports: PortMapping[] = [];
  for (const [key, bindings] of Object.entries<any>(raw?.NetworkSettings?.Ports ?? {})) {
    const [containerPort, protocol] = key.split('/');
    for (const binding of bindings ?? []) {
      const host = Number(binding.HostPort);
      if (host && !ports.some((port) => port.host === host && port.container === Number(containerPort))) {
        ports.push({ host, container: Number(containerPort), protocol: protocol ?? 'tcp' });
      }
    }
  }
  const env = (raw?.Config?.Env ?? []).map((line: string): [string, string] => {
    const index = line.indexOf('=');
    return index < 0 ? [line, ''] : [line.slice(0, index), line.slice(index + 1)];
  });
  return {
    id: raw?.Id ?? '',
    name: String(raw?.Name ?? '').replace(/^\//, ''),
    image: raw?.Config?.Image ?? '',
    state: raw?.State?.Status ?? '',
    health: raw?.State?.Health?.Status,
    created: raw?.Created ?? '',
    startedAt: raw?.State?.StartedAt ?? '',
    restartPolicy: raw?.HostConfig?.RestartPolicy?.Name || 'no',
    command: [...(raw?.Config?.Entrypoint ?? []), ...(raw?.Config?.Cmd ?? [])].join(' '),
    networks: Object.entries<any>(raw?.NetworkSettings?.Networks ?? {}).map(([name, value]) => ({ name, ip: value?.IPAddress ?? '' })),
    ports,
    mounts: (raw?.Mounts ?? []).map((mount: any) => ({
      type: mount.Type ?? '',
      source: mount.Source ?? mount.Name ?? '',
      destination: mount.Destination ?? '',
      writable: mount.RW !== false,
    })),
    env: pairs(env),
    labels: pairs(Object.entries<string>(raw?.Config?.Labels ?? {})),
  };
};

export const stripAnsi = (text: string): string => text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');
