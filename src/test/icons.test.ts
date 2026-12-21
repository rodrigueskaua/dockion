import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { brandFor, projectSvg } from '../icons';
import { brandIds } from '../brands';

test('maps images to brands', () => {
  assert.equal(brandFor('mysql:8.0'), 'mysql');
  assert.equal(brandFor('redis:alpine'), 'redis');
  assert.equal(brandFor('acme-web/node-22'), 'node');
  assert.equal(brandFor('sail-8.4/app'), 'laravel');
  assert.equal(brandFor('postgres:16'), 'postgres');
  assert.equal(brandFor('bitnami/kafka'), 'kafka');
  assert.equal(brandFor('some/unknown', undefined), 'docker');
});

test('falls back to the service name', () => {
  assert.equal(brandFor('company/custom', 'redis'), 'redis');
});

test('every mapped brand has an asset', () => {
  for (const image of ['mysql', 'redis', 'node', 'sail', 'postgres', 'kafka', 'unknown/thing']) {
    assert.ok(brandIds.includes(brandFor(image)), image);
  }
});

test('project icon has a closed and an open folder', () => {
  const svg = projectSvg();
  assert.match(svg, /f-closed/);
  assert.match(svg, /f-open/);
});
