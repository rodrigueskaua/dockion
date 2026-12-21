import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { parseInspect, stripAnsi } from '../parse';
import { ago, renderDetails, renderShell } from '../details-render';

const raw = {
  Id: 'abcdef1234567890',
  Name: '/acme-horizon',
  Created: '2026-12-21T10:00:00Z',
  Config: {
    Image: 'acme-sail-8.4/app',
    Env: ['APP_KEY=secret', 'EMPTY'],
    Labels: { 'com.docker.compose.service': 'horizon', maintainer: 'Taylor Otwell' },
    Cmd: ['start-container'],
  },
  State: { Status: 'running', StartedAt: '2026-12-21T10:00:05Z', Health: { Status: 'healthy' } },
  HostConfig: { RestartPolicy: { Name: 'unless-stopped' } },
  NetworkSettings: {
    Networks: { 'acme-server_sail': { IPAddress: '192.168.97.4' } },
    Ports: { '80/tcp': [{ HostIp: '0.0.0.0', HostPort: '8000' }], '3306/tcp': null },
  },
  Mounts: [{ Type: 'bind', Source: '/Users/x/app', Destination: '/var/www/html', RW: true }],
};

test('parses an inspect document', () => {
  const details = parseInspect(raw);
  assert.equal(details.name, 'acme-horizon');
  assert.equal(details.restartPolicy, 'unless-stopped');
  assert.equal(details.health, 'healthy');
  assert.deepEqual(details.networks, [{ name: 'acme-server_sail', ip: '192.168.97.4' }]);
  assert.deepEqual(details.ports, [{ host: 8000, container: 80, protocol: 'tcp' }]);
  assert.equal(details.mounts[0].destination, '/var/www/html');
  assert.deepEqual(details.env.map((item) => item.key), ['APP_KEY', 'EMPTY']);
});

test('renders details without leaking env values in text', () => {
  const rendered = renderDetails(parseInspect(raw), 'Up 5 minutes', (brand) => `b/${brand}.svg`);
  const html = rendered.head + rendered.info;
  assert.match(html, /data-url="http:\/\/localhost:8000"/);
  assert.match(html, /192\.168\.97\.4/);
  assert.match(html, /data-act="stop"/);
  assert.match(html, />••••••••</);
});

test('escapes values in details', () => {
  const rendered = renderDetails(parseInspect({ ...raw, Name: '/<script>' }), 's', () => 'x');
  const html = rendered.head + rendered.info;
  assert.doesNotMatch(html, /<script>/);
});

test('strips ansi sequences', () => {
  assert.equal(stripAnsi('\u001b[32mok\u001b[0m done'), 'ok done');
});

test('keeps the essentials visible and folds the rest', () => {
  const rendered = renderDetails(parseInspect(raw), 'Up 5 minutes', () => 'x', Date.parse('2026-12-21T12:00:05Z'));
  const html = rendered.info;
  const overview = html.slice(0, html.indexOf('<details'));
  assert.match(overview, /192\.168\.97\.4/);
  assert.match(overview, /localhost:8000/);
  assert.match(overview, /2 hours ago/);
  assert.doesNotMatch(overview, /Restart policy/);
  assert.match(html, /data-fold="env"/);
  assert.match(html, /data-fold="compose-labels"/);
});

test('formats relative times', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  assert.equal(ago('2026-12-21T11:59:30Z', now), 'just now');
  assert.equal(ago('2026-12-21T11:55:00Z', now), '5 minutes ago');
  assert.equal(ago('2026-12-19T12:00:00Z', now), '2 days ago');
  assert.equal(ago('0001-01-01T00:00:00Z', now), '-');
});

test('the shell keeps the log viewer outside of the re-rendered areas', () => {
  const shell = renderShell();
  assert.match(shell, /id="head"/);
  assert.match(shell, /id="log"/);
  assert.match(shell, /data-toggle="follow"/);
  assert.match(shell, /id="logfilter"/);
});

test('shows a working state and disables the actions while busy', () => {
  const rendered = renderDetails(parseInspect(raw), 'Up 5 minutes', () => 'x', Date.now(), true);
  assert.match(rendered.head, /aria-busy="true"/);
  assert.match(rendered.head, /class="ico b-[a-z0-9-]+ pending"/);
  assert.match(rendered.head, /data-act="stop" disabled/);
  assert.match(rendered.head, />Working</);
  assert.doesNotMatch(rendered.head, /Up 5 minutes/);
});

test('actions stay enabled when nothing is busy', () => {
  const rendered = renderDetails(parseInspect(raw), 'Up 5 minutes', () => 'x');
  assert.doesNotMatch(rendered.head, /disabled|aria-busy|pending/);
});
