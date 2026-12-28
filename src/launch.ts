import { spawn } from 'child_process';

/** Resolves when the command exits well and rejects with what it printed when it does not. */
export const launch = (command: string, args: string[], env?: NodeJS.ProcessEnv): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let errors = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      errors = (errors + chunk.toString('utf8')).slice(-2000);
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      const fail = () => reject(new Error(errors.trim().split('\n').pop() || `${command} exited with ${code ?? signal}`));
      // What it printed may still be on the way. Not waiting forever: a daemon it left can hold the pipe open.
      const timer = setTimeout(fail, 500);
      child.once('close', () => {
        clearTimeout(timer);
        fail();
      });
    });
    child.unref();
  });

export interface WaitOptions {
  timeoutMs: number;
  intervalMs: number;
  cancelled: () => boolean;
}

/**
 * Starts an engine and waits for Docker to answer. A failed start throws right away.
 * The start command may never exit, so its success is not waited for.
 */
export const startAndWait = async (start: () => Promise<void>, isUp: () => Promise<boolean>, options: WaitOptions): Promise<boolean> => {
  let failure: Error | undefined;
  let wake = (): void => {};
  start().catch((error: Error) => {
    failure = error;
    wake();
  });
  const deadline = Date.now() + options.timeoutMs;
  while (Date.now() < deadline && !options.cancelled()) {
    const up = await isUp();
    if (up) return true;
    if (failure) break;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, options.intervalMs);
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    if (failure) break;
  }
  if (failure) throw failure;
  return false;
};
