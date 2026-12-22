import { t } from './i18n';
import { Problem } from './events';

const LINE_LIMIT = 140;

export const mergeLogs = (stdout: string, stderr: string, count: number): string[] => {
  const lines = [...stdout.split('\n'), ...stderr.split('\n')].map((line) => line.replace(/\r$/, '')).filter((line) => line.trim().length > 0);
  lines.sort((a, b) => {
    const left = a.split(' ', 1)[0];
    const right = b.split(' ', 1)[0];
    return left < right ? -1 : left > right ? 1 : 0;
  });
  return lines
    .slice(-count)
    .map((line) => line.replace(/^\d{4}-\d{2}-\d{2}T\S+\s/, ''))
    .map((line) => (line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT - 1)}…` : line));
};

export const problemText = (problem: Problem, tail: string[]): string => {
  const code = String(problem.exitCode ?? '?');
  const title =
    problem.kind === 'oom'
      ? t('{0} ran out of memory and was stopped (code {1})', problem.name, code)
      : problem.kind === 'unhealthy'
        ? t('{0} is unhealthy', problem.name)
        : t('{0} exited with code {1}', problem.name, code);
  return tail.length > 0 ? `${title}\n${tail.join('\n')}` : title;
};
