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

for (const file of ['view.css', 'details.css']) {
  const css = () => readFileSync(join(__dirname, '..', '..', 'media', file), 'utf8');

  test(`${file} never transitions every property`, () => {
    assert.doesNotMatch(css(), /transition:\s*all\b|transition-property:\s*all\b/);
  });

  test(`${file} turns animation off for reduced motion`, () => {
    const block = css().match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*$/)?.[0] ?? '';
    assert.match(block, /animation:\s*none\s*!important/);
    assert.match(block, /transition:\s*none\s*!important/);
  });

  test(`${file} animates only opacity and transform`, () => {
    const frames = [...css().matchAll(/@keyframes [\w-]+\s*\{([\s\S]*?\}\s*)\}/g)].map((match) => match[1]);
    for (const body of frames) {
      const properties = [...body.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1]);
      assert.deepEqual(
        properties.filter((name) => name !== 'opacity' && name !== 'transform'),
        [],
      );
    }
  });
}
