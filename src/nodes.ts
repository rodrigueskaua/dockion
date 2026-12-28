import { ImageInfo, VolumeInfo } from './extras';
import { ContainerInfo, DockerFailure } from './parse';

export const STANDALONE = 'Standalone';

export class ProjectNode {
  constructor(
    readonly name: string,
    readonly containers: ContainerInfo[],
  ) {}

  get workingDir(): string | undefined {
    return this.containers.find((container) => container.workingDir)?.workingDir;
  }

  get configFiles(): string[] {
    return this.containers.find((container) => container.configFiles.length > 0)?.configFiles ?? [];
  }

  get envFiles(): string[] {
    return this.containers.find((container) => container.envFiles.length > 0)?.envFiles ?? [];
  }

  get isCompose(): boolean {
    return this.name !== STANDALONE;
  }

  get running(): number {
    return this.containers.filter((container) => container.state === 'running').length;
  }
}

export class ContainerNode {
  constructor(readonly info: ContainerInfo) {}
}

export interface Snapshot {
  /** True until Docker answers for the first time. An empty list means nothing before that. */
  loading: boolean;
  failure: DockerFailure | undefined;
  failureMessage: string | undefined;
  total: number;
  filter: string;
  running: ProjectNode[];
  stopped: ProjectNode[];
  busy: ReadonlySet<string>;
  volumes: VolumeInfo[];
  images: ImageInfo[];
  extras: ReadonlySet<string>;
  shown: ReadonlySet<string>;
}
