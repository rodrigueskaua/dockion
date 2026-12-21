import * as assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, afterEach } from 'node:test';
import { ago } from '../details-render';
import { setTranslator, t } from '../i18n';
import { renderBody } from '../render';
import { Snapshot } from '../nodes';

const root = join(__dirname, '..', '..');
const read = (...parts: string[]) => JSON.parse(readFileSync(join(root, ...parts), 'utf8')) as Record<string, string>;
const bundle = read('l10n', 'bundle.l10n.pt-br.json');

const sourceKeys = (): string[] => {
  const keys = new Set<string>();
  const dir = join(root, 'src');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
    const text = readFileSync(join(dir, file), 'utf8');
    for (const match of text.matchAll(/(?<![A-Za-z_.])(?:vscode\.l10n\.)?t\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(match[1].replace(/\\'/g, "'"));
  }
  return [...keys];
};

const placeholders = (text: string): string => (text.match(/\{\d+\}/g) ?? []).sort().join(',');

const pt = (message: string, ...args: Array<string | number>): string => (bundle[message] ?? message).replace(/\{(\d+)\}/g, (_, index) => String(args[Number(index)]));

describe('i18n', () => {
  afterEach(() => setTranslator());

  it('fills placeholders in English by default', () => {
    assert.equal(t('{0} of {1} lines', 3, 10), '3 of 10 lines');
  });

  it('has a Portuguese text for every string in the code, and none left over', () => {
    const keys = sourceKeys();
    assert.deepEqual(keys.filter((key) => !(key in bundle)), []);
    assert.deepEqual(Object.keys(bundle).filter((key) => !keys.includes(key)), []);
  });

  it('keeps the same placeholders in every translation', () => {
    for (const [key, value] of Object.entries(bundle)) assert.equal(placeholders(value), placeholders(key), key);
  });

  it('has the same manifest keys in English and Portuguese, and every %key% is defined', () => {
    const en = read('package.nls.json');
    const pt = read('package.nls.pt-br.json');
    assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
    const used = [...readFileSync(join(root, 'package.json'), 'utf8').matchAll(/"%([^%"]+)%"/g)].map((match) => match[1]);
    assert.deepEqual(used.filter((key) => !(key in en)), []);
    assert.deepEqual(Object.keys(en).filter((key) => !used.includes(key)), []);
  });

  it('translates the rendered view and the relative times', () => {
    setTranslator(pt);
    const snapshot = { failure: 'down', shown: new Set(), extras: new Set(), running: [], stopped: [], volumes: [], images: [], busy: new Set(), total: 0, filter: '' } as unknown as Snapshot;
    const html = renderBody(snapshot, (brand) => brand);
    assert.match(html, /O Docker não está em execução/);
    assert.match(html, /Iniciar o Docker/);
    const now = Date.parse('2026-01-02T12:00:00Z');
    assert.equal(ago('2026-01-02T11:59:50Z', now), 'agora há pouco');
    assert.equal(ago('2026-01-02T11:00:00Z', now), 'há 1 hora');
    assert.equal(ago('2026-01-02T09:00:00Z', now), 'há 3 horas');
    assert.equal(ago('2025-12-31T12:00:00Z', now), 'há 2 dias');
  });
});
