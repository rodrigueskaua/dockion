import { listContainers, listImages, listVolumes, DockerError } from './docker';
import { imageName, ImageInfo, VolumeInfo, withImageUsers, withVolumeUsers } from './extras';
import { ContainerInfo, DockerFailure } from './parse';
import { ContainerNode, ProjectNode, Snapshot, STANDALONE } from './nodes';
import { formatUsage, sumUsage, Usage, UsageText } from './stats';

export { ContainerNode, ProjectNode, Snapshot, STANDALONE };

const group = (containers: ContainerInfo[]): ProjectNode[] => {
  const groups = new Map<string, ContainerInfo[]>();
  for (const container of containers) {
    const key = container.project ?? STANDALONE;
    groups.set(key, [...(groups.get(key) ?? []), container]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === STANDALONE ? 1 : b === STANDALONE ? -1 : a.localeCompare(b)))
    .map(([name, items]) => new ProjectNode(name, items.sort((a, b) => (a.service ?? a.name).localeCompare(b.service ?? b.name))));
};

export class Model {
  private containers: ContainerInfo[] = [];
  private filter = '';
  private busy = new Set<string>();
  private listeners: Array<() => void> = [];
  private usageListeners: Array<() => void> = [];
  private usage = new Map<string, Usage>();
  private extras = new Set<string>();
  private shown = new Set<string>(['volumes', 'images']);
  private volumes: VolumeInfo[] = [];
  private images: ImageInfo[] = [];
  private loaded = false;
  failure: DockerFailure | undefined;
  failureMessage: string | undefined;

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  onUsage(listener: () => void): void {
    this.usageListeners.push(listener);
  }

  setUsage(usage: Map<string, Usage>): void {
    const same = usage.size === this.usage.size && [...usage].every(([id, value]) => {
      const old = this.usage.get(id);
      return old !== undefined && old.cpu === value.cpu && old.memory === value.memory;
    });
    if (same) return;
    this.usage = usage;
    for (const listener of this.usageListeners) listener();
  }

  all(): ContainerInfo[] {
    return [...this.containers];
  }

  runningCount(): number {
    return this.containers.filter((container) => container.state === 'running').length;
  }

  usageText(): { containers: Record<string, UsageText>; projects: Record<string, UsageText> } {
    const containers: Record<string, UsageText> = {};
    const projects: Record<string, UsageText> = {};
    for (const project of group(this.containers)) {
      const known = project.containers.filter((container) => this.usage.has(container.id));
      for (const container of known) containers[container.id] = formatUsage(this.usage.get(container.id)!);
      const total = sumUsage(known.map((container) => this.usage.get(container.id)!));
      if (total) projects[project.name] = formatUsage(total);
    }
    return { containers, projects };
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  setExtras(open: string[]): void {
    const next = new Set(open.filter((kind) => kind === 'volumes' || kind === 'images'));
    if (next.size === this.extras.size && [...next].every((kind) => this.extras.has(kind))) return;
    this.extras = next;
    void this.refresh();
  }

  setShown(list: string[]): void {
    const next = new Set(list);
    if (next.size === this.shown.size && [...next].every((kind) => this.shown.has(kind))) return;
    this.shown = next;
    void this.refresh();
  }

  setFilter(value: string): void {
    this.filter = value.trim().toLowerCase();
    this.notify();
  }

  setBusy(keys: string[], on: boolean): void {
    for (const key of keys) {
      if (on) this.busy.add(key);
      else this.busy.delete(key);
    }
    this.notify();
  }

  isBusy(key: string): boolean {
    return this.busy.has(key);
  }

  async refresh(): Promise<void> {
    try {
      this.containers = await listContainers();
      this.failure = undefined;
      this.failureMessage = undefined;
    } catch (error) {
      this.containers = [];
      this.failure = error instanceof DockerError ? error.kind : 'other';
      this.failureMessage = (error as Error).message;
    }
    const [volumes, images] = await Promise.all([
      this.shown.has('volumes') && !this.failure ? listVolumes().catch(() => []) : [],
      this.shown.has('images') && !this.failure ? listImages().catch(() => []) : [],
    ]);
    this.volumes = volumes;
    this.images = images;
    this.loaded = true;
    this.notify();
  }

  container(id: string): ContainerNode | undefined {
    const info = this.containers.find((item) => item.id === id);
    return info ? new ContainerNode(info) : undefined;
  }

  project(name: string): ProjectNode | undefined {
    return group(this.containers).find((project) => project.name === name);
  }

  snapshot(): Snapshot {
    const visible = this.filter
      ? this.containers.filter((container) =>
          [container.name, container.image, container.project ?? '', container.service ?? ''].some((field) => field.toLowerCase().includes(this.filter)),
        )
      : this.containers;
    const projects = group(visible);
    const matches = (name: string): boolean => !this.filter || name.toLowerCase().includes(this.filter);
    const volumes = withVolumeUsers(this.volumes, this.containers)
      .filter((volume) => matches(volume.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const images = withImageUsers(this.images, this.containers)
      .filter((image) => matches(imageName(image)))
      .sort((a, b) => imageName(a).localeCompare(imageName(b)));
    return {
      loading: !this.loaded,
      failure: this.failure,
      failureMessage: this.failureMessage,
      total: this.containers.length,
      filter: this.filter,
      running: projects.filter((project) => project.running > 0),
      stopped: projects.filter((project) => project.running === 0),
      busy: new Set(this.busy),
      volumes,
      images,
      extras: new Set(this.extras),
      shown: new Set(this.shown),
    };
  }
}
