import * as path from 'path';

export type UpCheck = { kind: 'ok' } | { kind: 'no-folder' } | { kind: 'missing-files'; files: string[] };

/** Says whether a project can still be brought up the way it was created. */
export const checkUp = (workingDir: string, configFiles: string[], exists: (file: string) => boolean): UpCheck => {
  if (!exists(workingDir)) return { kind: 'no-folder' };
  const files = configFiles.filter((file) => !exists(path.resolve(workingDir, file)));
  return files.length > 0 ? { kind: 'missing-files', files } : { kind: 'ok' };
};

/** Arguments for the logs of a project. With no service listed, Compose shows all of them. */
export const logsArgs = (project: string, services: string[], follow: boolean): string[] => [
  'compose',
  '-p',
  project,
  '--ansi',
  'always',
  'logs',
  ...(follow ? ['-f'] : []),
  '--tail',
  '200',
  ...services,
];
