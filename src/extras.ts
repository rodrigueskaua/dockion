import { ContainerInfo } from './parse';

export type ExtraKind = 'volumes' | 'images';

export interface VolumeInfo {
  name: string;
  driver: string;
  users: string[];
}

export interface ImageInfo {
  repository: string;
  tag: string;
  id: string;
  size: string;
  created: string;
  users: number;
}

export const LIST_LIMIT = 100;

export const parseMounts = (raw: string): string[] =>
  raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.startsWith('/') && !/^[a-z]:[\\/]/i.test(part));

export const parseVolume = (row: Record<string, string>): VolumeInfo => ({
  name: row.Name,
  driver: row.Driver ?? 'local',
  users: [],
});

export const parseImage = (row: Record<string, string>): ImageInfo => ({
  repository: row.Repository ?? '<none>',
  tag: row.Tag ?? '<none>',
  id: (row.ID ?? '').replace(/^sha256:/, ''),
  size: row.Size ?? '',
  created: row.CreatedSince ?? '',
  users: 0,
});

export const imageRef = (value: string): string => {
  const plain = value.toLowerCase().replace(/^docker\.io\//, '').replace(/^library\//, '');
  const lastSlash = plain.lastIndexOf('/');
  return plain.indexOf(':', lastSlash + 1) === -1 && !plain.includes('@') ? `${plain}:latest` : plain;
};

export const imageName = (image: ImageInfo): string =>
  image.repository === '<none>' ? image.id.slice(0, 12) : image.tag === '<none>' ? image.repository : `${image.repository}:${image.tag}`;

export const volumeLabel = (name: string): string => (/^[0-9a-f]{64}$/.test(name) ? name.slice(0, 12) : name);

export const withVolumeUsers = (volumes: VolumeInfo[], containers: ContainerInfo[]): VolumeInfo[] =>
  volumes.map((volume) => ({
    ...volume,
    users: containers.filter((container) => container.mounts.includes(volume.name)).map((container) => container.service ?? container.name),
  }));

export const withImageUsers = (images: ImageInfo[], containers: ContainerInfo[]): ImageInfo[] =>
  images.map((image) => {
    const ref = imageRef(imageName(image));
    const users = containers.filter((container) => {
      const used = container.image.toLowerCase();
      return imageRef(used) === ref || (image.id.length >= 12 && used.replace(/^sha256:/, '').startsWith(image.id.slice(0, 12)));
    }).length;
    return { ...image, users };
  });

export const isWebUrl = (value: string): boolean => /^https?:\/\/[^\s]+$/i.test(value);
