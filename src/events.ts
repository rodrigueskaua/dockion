export interface DockerEvent {
  type: string;
  action: string;
  detail: string;
  id: string;
  name: string;
  attributes: Record<string, string>;
  time: number;
}

export const parseEvent = (line: string): DockerEvent | undefined => {
  let raw: any;
  try {
    raw = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!raw || typeof raw !== 'object' || typeof raw.Type !== 'string' || typeof raw.Action !== 'string') return undefined;
  const separator = raw.Action.indexOf(':');
  const action = separator === -1 ? raw.Action : raw.Action.slice(0, separator);
  const detail = separator === -1 ? '' : raw.Action.slice(separator + 1).trim();
  const attributes: Record<string, string> = raw.Actor?.Attributes ?? {};
  const nano = Number(raw.timeNano);
  const time = Number.isFinite(nano) && nano > 0 ? Math.floor(nano / 1e6) : Number(raw.time) * 1000 || 0;
  return { type: raw.Type, action, detail, id: String(raw.Actor?.ID ?? raw.id ?? ''), name: attributes.name ?? '', attributes, time };
};

const CHANGES_LIST: Record<string, ReadonlySet<string>> = {
  container: new Set(['create', 'destroy', 'die', 'kill', 'pause', 'rename', 'restart', 'start', 'stop', 'unpause', 'update', 'oom', 'health_status']),
  volume: new Set(['create', 'destroy', 'prune']),
  image: new Set(['delete', 'import', 'load', 'pull', 'save', 'tag', 'untag']),
};

export const changesList = (event: DockerEvent): boolean => CHANGES_LIST[event.type]?.has(event.action) ?? false;

export type ProblemKind = 'exit' | 'oom' | 'unhealthy';

export interface Problem {
  kind: ProblemKind;
  id: string;
  name: string;
  exitCode: number | undefined;
}

const STOP_WINDOW_MS = 30000;
const OOM_WINDOW_MS = 10000;
const COOLDOWN_MS = 60000;

export class ProblemTracker {
  private readonly killed = new Map<string, number>();
  private readonly oom = new Map<string, number>();
  private readonly last = new Map<string, number>();

  feed(event: DockerEvent): Problem | undefined {
    if (event.type !== 'container') return undefined;
    switch (event.action) {
      case 'kill':
        this.killed.set(event.id, event.time);
        return undefined;
      case 'oom':
        this.oom.set(event.id, event.time);
        return undefined;
      case 'destroy':
        this.forget(event.id);
        return undefined;
      case 'health_status':
        return event.detail === 'unhealthy' ? this.report({ kind: 'unhealthy', id: event.id, name: event.name, exitCode: undefined }, event.time) : undefined;
      case 'die':
        return this.died(event);
      default:
        return undefined;
    }
  }

  private died(event: DockerEvent): Problem | undefined {
    const code = Number(event.attributes.exitCode);
    const exitCode = Number.isFinite(code) ? code : undefined;
    const oomAt = this.oom.get(event.id);
    const killedAt = this.killed.get(event.id);
    this.oom.delete(event.id);
    this.killed.delete(event.id);
    if (oomAt !== undefined && event.time - oomAt <= OOM_WINDOW_MS) {
      return this.report({ kind: 'oom', id: event.id, name: event.name, exitCode }, event.time);
    }
    if (killedAt !== undefined && event.time - killedAt <= STOP_WINDOW_MS) return undefined;
    if (exitCode === undefined || exitCode === 0) return undefined;
    return this.report({ kind: 'exit', id: event.id, name: event.name, exitCode }, event.time);
  }

  private report(problem: Problem, time: number): Problem | undefined {
    const key = `${problem.id}:${problem.kind}`;
    const previous = this.last.get(key);
    if (previous !== undefined && time - previous < COOLDOWN_MS) return undefined;
    this.last.set(key, time);
    return problem;
  }

  private forget(id: string): void {
    this.killed.delete(id);
    this.oom.delete(id);
    for (const key of [...this.last.keys()]) if (key.startsWith(`${id}:`)) this.last.delete(key);
  }
}
