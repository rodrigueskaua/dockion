import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { iconClass, iconFor, projectSvg } from '../icons';
import { brandAliases, brandIds, monogramHues } from '../brands';

const id = (image: string, service?: string): string | undefined => {
  const icon = iconFor(image, service);
  return 'id' in icon ? icon.id : undefined;
};

test('maps images to brands', () => {
  const cases: Array<[string, string]> = [
    ['mysql:8.0', 'mysql'],
    ['redis:alpine', 'redis'],
    ['acme-web/node-22', 'node'],
    ['sail-8.4/app', 'laravel'],
    ['postgres:16', 'postgres'],
    ['bitnami/kafka', 'kafka'],
    ['docker.io/library/redis:7', 'redis'],
    ['bitnami/postgresql:16', 'postgres'],
    ['ghcr.io/open-webui/open-webui', 'openwebui'],
    ['mcr.microsoft.com/dotnet/aspnet:8.0', 'dotnet'],
    ['mcr.microsoft.com/mssql/server', 'mssql'],
    ['php:8.3-fpm', 'php'],
    ['rabbitmq:3-management', 'rabbitmq'],
    ['jc21/nginx-proxy-manager', 'nginxproxymanager'],
    ['nodered/node-red', 'nodered'],
    ['localhost:5000/team/postgres16', 'postgres'],
    ['redis@sha256:0123abcd', 'redis'],
  ];
  for (const [image, brand] of cases) assert.equal(id(image), brand, image);
});

test('does not confuse look-alike names', () => {
  assert.equal(id('ubuntu:24.04'), 'ubuntu');
  assert.equal(id('prom/node-exporter'), 'prometheus');
  assert.equal(id('oliver006/redis_exporter'), 'redis');
  assert.equal(id('apache/kafka'), 'kafka');
  assert.equal(id('selenium/standalone-chrome'), 'selenium');
  assert.equal(id('grafana/loki'), 'loki');
  assert.equal(id('grafana/promtail'), 'grafana');
});

test('falls back to the service name', () => {
  assert.equal(id('company/custom', 'redis'), 'redis');
});

test('unknown images get a stable monogram', () => {
  const icon = iconFor('mailhog/mailhog');
  assert.ok('letter' in icon);
  if ('letter' in icon) {
    assert.equal(icon.letter, 'M');
    assert.ok(icon.hue >= 0 && icon.hue < monogramHues);
  }
  assert.deepEqual(iconFor('mailhog/mailhog'), iconFor('mailhog/mailhog:latest'));
  assert.match(iconClass(icon), /^mono h\d+$/);
});

test('an empty image keeps the whale', () => {
  assert.equal(id(''), 'docker');
});

test('every alias points to a shipped asset', () => {
  for (const [alias, brand] of Object.entries(brandAliases)) {
    assert.ok(brandIds.includes(brand), alias);
    assert.ok(existsSync(join(__dirname, '..', '..', 'media', 'brands', `${brand}.svg`)), brand);
  }
});

test('project icon has a closed and an open folder', () => {
  const svg = projectSvg();
  assert.match(svg, /f-closed/);
  assert.match(svg, /f-open/);
});
