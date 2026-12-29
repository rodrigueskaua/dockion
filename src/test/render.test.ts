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
  envFiles: [],
  mounts: [],
  ...overrides,
});

const snapshot = (overrides: Partial<Snapshot>): Snapshot => ({
  loading: false,
  failure: undefined,
  failureMessage: undefined,
  total: 1,
  filter: '',
  running: [],
  stopped: [],
  busy: new Set<string>(),
  volumes: [],
  images: [],
  extras: new Set<string>(),
  shown: new Set<string>(['volumes', 'images']),
  ...overrides,
});

test('escapes html', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

test('renders running containers with port chips and sections', () => {
  const html = renderBody(snapshot({ running: [new ProjectNode('backend', [info({})])] }), brandUrl);
  assert.match(html, /class="sec up"><i class="sdot"><\/i>Running/);
  assert.match(html, /data-url="http:\/\/localhost:8080"/);
  assert.match(html, /data-act="stop"/);
  assert.doesNotMatch(html, /class="sec down"><i class="sdot"><\/i>Stopped/);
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

test('lists volumes and images read-only, with the name to copy and no destructive buttons', () => {
  const html = renderBody(
    snapshot({
      extras: new Set(['volumes', 'images']),
      volumes: [{ name: 'a'.repeat(64), driver: 'local', users: [] }, { name: 'backend_db', driver: 'local', users: ['mysql'] }],
      images: [{ repository: 'redis', tag: '7', id: 'abcdef1234567890', size: '117MB', created: '3 weeks ago', users: 1 }],
    }),
    brandUrl,
  );
  assert.match(html, /data-extra="volumes"/);
  assert.match(html, /data-extra="images"/);
  assert.match(html, /data-copy="backend_db"/);
  assert.match(html, />mysql<\/span>/);
  assert.match(html, />Not used</);
  assert.match(html, />aaaaaaaaaaaa</);
  assert.match(html, /data-copy="redis:7"/);
  assert.match(html, /<span class="size">117MB<\/span><span class="used">In use<\/span>/);
  assert.match(html, />3 weeks ago</);
  assert.doesNotMatch(html, / · /);
  assert.doesNotMatch(html, /data-act="(remove|delete|prune)/);
});

test('shows the volume and image headings even before they are opened', () => {
  const html = renderBody(snapshot({}), brandUrl);
  assert.match(html, /data-extra="volumes"/);
  assert.doesNotMatch(html, /class="row xrow"/);
});

test('keeps the headings next to the empty state', () => {
  const html = renderBody(snapshot({ total: 0 }), brandUrl);
  assert.match(html, /No containers yet/);
  assert.match(html, /data-extra="images"/);
});

test('hides a section the user turned off in the settings', () => {
  const html = renderBody(snapshot({ shown: new Set(['images']) }), brandUrl);
  assert.doesNotMatch(html, /data-extra="volumes"/);
  assert.match(html, /data-extra="images"/);
  assert.doesNotMatch(renderBody(snapshot({ shown: new Set<string>() }), brandUrl), /data-extra=/);
});

test('shows placeholders, not "no containers", before Docker answers', () => {
  const html = renderBody(snapshot({ loading: true, total: 0 }), brandUrl);
  assert.match(html, /class="skel"/);
  assert.match(html, /aria-label="Loading containers"/);
  assert.doesNotMatch(html, /No containers yet/);
});
