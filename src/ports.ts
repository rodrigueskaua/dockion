import { ContainerInfo } from './parse';

export interface WantedPort {
  service: string;
  port: number;
  protocol: string;
}

export interface PortConflict extends WantedPort {
  holder: string;
  project: string | undefined;
}

const MAX_RANGE = 32;

export const wantedPorts = (config: unknown): WantedPort[] => {
  const services = (config as { services?: Record<string, { ports?: unknown[] }> } | undefined)?.services;
  if (!services || typeof services !== 'object') return [];
  const seen = new Set<string>();
  const result: WantedPort[] = [];
  for (const [service, definition] of Object.entries(services)) {
    for (const entry of definition?.ports ?? []) {
      const published = (entry as { published?: unknown })?.published;
      const protocol = String((entry as { protocol?: unknown })?.protocol ?? 'tcp');
      const match = String(published ?? '').match(/^(\d+)(?:-(\d+))?$/);
      if (!match) continue;
      const start = Number(match[1]);
      const end = match[2] ? Number(match[2]) : start;
      for (let port = start; port <= end && port < start + MAX_RANGE; port += 1) {
        const key = `${port}/${protocol}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({ service, port, protocol });
      }
    }
  }
  return result;
};

export const findConflicts = (wanted: WantedPort[], containers: ContainerInfo[], project: string): PortConflict[] => {
  const holders = containers.filter((container) => container.state === 'running' && container.project !== project);
  const conflicts: PortConflict[] = [];
  for (const want of wanted) {
    const holder = holders.find((container) => container.ports.some((port) => port.host === want.port && port.protocol === want.protocol));
    if (holder) conflicts.push({ ...want, holder: holder.name, project: holder.project });
  }
  return conflicts;
};
