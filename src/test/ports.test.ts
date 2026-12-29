import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { findConflicts, wantedPorts } from '../ports';
import { ContainerInfo } from '../parse';

const container = (name: string, project: string | undefined, host: number, state = 'running'): ContainerInfo => ({
  id: name,
  name,
  image: 'img',
  state,
  status: '',
  ports: [{ host, container: 80, protocol: 'tcp' }],
  project,
  service: undefined,
  workingDir: undefined,
  configFiles: [],
  envFiles: [],
  mounts: [],
});

test('wantedPorts reads the published ports of the compose config', () => {
  const config = { services: { web: { ports: [{ published: '8080', target: 80, protocol: 'tcp' }] }, db: { ports: [{ published: 5432, target: 5432, protocol: 'tcp' }] }, worker: {} } };
  assert.deepEqual(wantedPorts(config), [
    { service: 'web', port: 8080, protocol: 'tcp' },
    { service: 'db', port: 5432, protocol: 'tcp' },
  ]);
});

test('wantedPorts expands ranges, skips unpublished ports and survives bad input', () => {
  const config = { services: { a: { ports: [{ published: '9000-9002', protocol: 'tcp' }, { target: 80 }, { published: '' }] } } };
  assert.deepEqual(wantedPorts(config).map((item) => item.port), [9000, 9001, 9002]);
  assert.deepEqual(wantedPorts(undefined), []);
  assert.deepEqual(wantedPorts({ services: 5 }), []);
});

test('findConflicts reports ports held by running containers of other projects', () => {
  const wanted = [{ service: 'web', port: 8080, protocol: 'tcp' }];
  const conflicts = findConflicts(wanted, [container('blog-web-1', 'blog', 8080)], 'shop');
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].holder, 'blog-web-1');
  assert.equal(conflicts[0].project, 'blog');
});

test('findConflicts ignores the same project, stopped containers and other ports', () => {
  const wanted = [{ service: 'web', port: 8080, protocol: 'tcp' }];
  assert.deepEqual(findConflicts(wanted, [container('shop-web-1', 'shop', 8080)], 'shop'), []);
  assert.deepEqual(findConflicts(wanted, [container('blog-web-1', 'blog', 8080, 'exited')], 'shop'), []);
  assert.deepEqual(findConflicts(wanted, [container('blog-web-1', 'blog', 3000)], 'shop'), []);
});

test('findConflicts catches a container that is not part of any project', () => {
  const wanted = [{ service: 'web', port: 8080, protocol: 'tcp' }];
  assert.equal(findConflicts(wanted, [container('loose', undefined, 8080)], 'shop').length, 1);
});
