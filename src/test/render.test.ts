import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { escapeHtml, renderBody } from '../render';
import { ProjectNode, Snapshot } from '../nodes';
import { ContainerInfo } from '../parse';

const brandUrl = (brand: string) => `brands/${brand}.svg`;

const info = (overrides: Partial<ContainerInfo>): ContainerInfo => ({
  id: 'abc',
  name: 'backend-redis-1',
  image: 'redis:alpine',
  state: 'running',
  status: 'Up 1 hour',
  ports: [{ host: 8080, container: 80, protocol: 'tcp' }],
  project: 'backend',
  service: 'redis',
  workingDir: '/srv/backend',
  configFiles: [],
  ...overrides,
});

const snapshot = (overrides: Partial<Snapshot>): Snapshot => ({
  failure: undefined,
  failureMessage: undefined,
  total: 1,
  filter: '',
  running: [],
  stopped: [],
  busy: new Set<string>(),
  ...overrides,
});

test('escapes html', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

test('renders running containers with port chips and sections', () => {
  const html = renderBody(snapshot({ running: [new ProjectNode('backend', [info({})])] }), brandUrl);
  assert.match(html, /class="sec">Running/);
  assert.match(html, /data-url="http:\/\/localhost:8080"/);
  assert.match(html, /data-act="stop"/);
  assert.doesNotMatch(html, /class="sec">Stopped/);
});

test('stopped containers get a start button and no port chips', () => {
  const html = renderBody(snapshot({ stopped: [new ProjectNode('backend', [info({ state: 'exited' })])] }), brandUrl);
  assert.match(html, /data-act="start"/);
  assert.doesNotMatch(html, /data-url=/);
});

test('escapes container names', () => {
  const html = renderBody(snapshot({ running: [new ProjectNode('x', [info({ service: '<img src=x>' })])] }), brandUrl);
  assert.doesNotMatch(html, /<img src=x>/);
});

test('shows a start button when docker is down', () => {
  const html = renderBody(snapshot({ failure: 'down' }), brandUrl);
  assert.match(html, /data-global="startDocker"/);
});

test('shows an empty state', () => {
  assert.match(renderBody(snapshot({ total: 0 }), brandUrl), /No containers yet/);
});

test('uses a colored brand image and tint class', () => {
  const html = renderBody(snapshot({ running: [new ProjectNode('backend', [info({})])] }), brandUrl);
  assert.match(html, /class="ico b-redis"/);
  assert.match(html, /src="brands\/redis.svg"/);
});

test('marks busy containers and projects as pending', () => {
  const project = new ProjectNode('backend', [info({ id: 'abc' }), info({ id: 'def', name: 'backend-db-1', service: 'db' })]);
  const html = renderBody(snapshot({ running: [project], busy: new Set(['abc', 'project:backend']) }), brandUrl);
  assert.equal(html.match(/ pending"/g)?.length, 2);
  assert.equal(html.match(/aria-busy="true"/g)?.length, 2);
  assert.match(html, /data-id="backend"/);
});

test('rows are not pending when nothing is busy', () => {
  const html = renderBody(snapshot({ running: [new ProjectNode('backend', [info({})])] }), brandUrl);
  assert.doesNotMatch(html, /pending|aria-busy/);
});

test('leaves a place for usage on running containers and projects only', () => {
  const stopped = info({ id: 'def', state: 'exited', service: 'db', image: 'postgres:16', ports: [] });
  const html = renderBody(snapshot({ running: [new ProjectNode('backend', [info({}), stopped])] }), brandUrl);
  assert.equal((html.match(/class="stat"/g) ?? []).length, 1);
  assert.equal((html.match(/class="stat total"/g) ?? []).length, 1);
});
