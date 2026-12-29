import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { launch, startAndWait } from '../launch';

const node = process.execPath;
const options = { timeoutMs: 500, intervalMs: 10, cancelled: () => false };
const forever = () => new Promise<void>(() => {});

describe('launch', () => {
  it('resolves when the command exits with 0', async () => {
    await launch(node, ['-e', '']);
  });

  it('rejects with the last error line when the command fails', async () => {
    await assert.rejects(launch(node, ['-e', 'console.error("a");console.error("no machine");process.exit(1)']), /^Error: no machine$/);
  });

  it('rejects when the command does not exist', async () => {
    await assert.rejects(launch('dockion-missing-command', []), /ENOENT/);
  });
});

describe('startAndWait', () => {
  it('is true once Docker answers, even if the start command never exits', async () => {
    let tries = 0;
    assert.equal(await startAndWait(forever, async () => ++tries > 2, options), true);
  });

  it('throws as soon as the start fails, without waiting for the timeout', async () => {
    const began = Date.now();
    await assert.rejects(startAndWait(async () => Promise.reject(new Error('boom')), async () => false, { ...options, timeoutMs: 60000, intervalMs: 60000 }), /boom/);
    assert.ok(Date.now() - began < 5000);
  });

  it('is false on timeout and on cancel', async () => {
    assert.equal(await startAndWait(forever, async () => false, { ...options, timeoutMs: 30 }), false);
    assert.equal(await startAndWait(forever, async () => false, { ...options, cancelled: () => true }), false);
  });
});
