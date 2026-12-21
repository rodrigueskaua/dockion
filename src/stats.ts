export interface Usage {
  cpu: number;
  memory: number;
}

const UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4,
};

export const parseBytes = (text: string): number | undefined => {
  const match = text.trim().match(/^([\d.]+)\s*([a-z]+)$/i);
  const unit = match ? UNITS[match[2].toLowerCase()] : undefined;
  return match && unit ? Number(match[1]) * unit : undefined;
};

export const parseStats = (output: string): Map<string, Usage> => {
  const result = new Map<string, Usage>();
  for (const line of output.split('\n')) {
    if (!line.trim()) continue;
    let row: Record<string, string>;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const id = row.ID ?? row.Container;
    const cpu = Number.parseFloat(row.CPUPerc ?? '');
    const memory = parseBytes((row.MemUsage ?? '').split('/')[0]);
    if (id && Number.isFinite(cpu) && memory !== undefined) result.set(id, { cpu, memory });
  }
  return result;
};

export const formatBytes = (bytes: number): string => {
  const mb = bytes / 1024 ** 2;
  if (mb < 1) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
  if (mb < 1000) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  const gb = mb / 1024;
  return `${gb < 10 ? gb.toFixed(1) : Math.round(gb)} GB`;
};

export const formatCpu = (cpu: number): string => `${cpu < 10 ? cpu.toFixed(1) : Math.round(cpu)}%`;

export interface UsageText {
  memory: string;
  cpu: string;
  level: number;
}

export const cpuLevel = (cpu: number): number => Math.round(Math.min(100, 10 * Math.sqrt(Math.max(0, cpu))));

export const formatUsage = (usage: Usage): UsageText => ({ memory: formatBytes(usage.memory), cpu: formatCpu(usage.cpu), level: cpuLevel(usage.cpu) });

export const sumUsage = (items: Usage[]): Usage | undefined =>
  items.length === 0 ? undefined : items.reduce((total, item) => ({ cpu: total.cpu + item.cpu, memory: total.memory + item.memory }), { cpu: 0, memory: 0 });
