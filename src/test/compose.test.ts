import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { checkUp, logsArgs } from '../compose';

const dir = path.resolve('/projects/shop');
const main = path.join(dir, 'compose.yml');
const extra = path.join(dir, 'compose.dev.yml');
const only = (...found: string[]) => (file: string) => found.includes(file);

describe('checkUp', () => {
  it('is ok when the folder and every file exist', () => {
    assert.deepEqual(checkUp(dir, [main, extra], only(dir, main, extra)), { kind: 'ok' });
  });

  it('reports a missing folder', () => {
    assert.deepEqual(checkUp(dir, [main], only()), { kind: 'no-folder' });
  });

  it('lists the files that are gone', () => {
    assert.deepEqual(checkUp(dir, [main, extra], only(dir, main)), { kind: 'missing-files', files: [extra] });
  });

  it('looks for a relative file inside the project folder', () => {
    assert.deepEqual(checkUp(dir, ['compose.yml'], only(dir, main)), { kind: 'ok' });
  });
});

describe('logsArgs', () => {
  it('follows every service by default', () => {
    assert.deepEqual(logsArgs('shop', [], true), ['compose', '-p', 'shop', '--ansi', 'always', 'logs', '-f', '--tail', '200']);
  });

  it('puts the chosen services last and does not follow a stopped project', () => {
    assert.deepEqual(logsArgs('shop', ['api', 'db'], false), ['compose', '-p', 'shop', '--ansi', 'always', 'logs', '--tail', '200', 'api', 'db']);
  });
});
