import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const strip = (css: string): string => {
  let result = css;
  let previous = '';
  while (result !== previous) {
    previous = result;
    result = result.replace(/var\([^()]*\)/g, '');
  }
  return result;
};

for (const file of ['view.css', 'details.css']) {
  test(`${file} takes colors from the VS Code theme`, () => {
    const css = readFileSync(join(__dirname, '..', '..', 'media', file), 'utf8');
    const leftovers = strip(css).match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(leftovers, []);
  });
}
