import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { classifyFailure, parseContainer, parseLabels, parsePorts, portUrl, webPorts } from '../parse';

test('parses compose labels', () => {
  const labels = parseLabels('com.docker.compose.project=backend,com.docker.compose.service=redis,other=a=b');
  assert.equal(labels['com.docker.compose.project'], 'backend');
  assert.equal(labels['com.docker.compose.service'], 'redis');
  assert.equal(labels.other, 'a=b');
});

test('parses published ports and ignores unpublished ones', () => {
  const ports = parsePorts('0.0.0.0:80->80/tcp, [::]:80->80/tcp, :::8080->8080/tcp, 3306/tcp, 127.0.0.1:6379->6379/tcp');
  assert.deepEqual(
    ports.map((port) => `${port.host}:${port.container}`),
    ['80:80', '8080:8080', '6379:6379'],
  );
});

test('expands port ranges', () => {
  const ports = parsePorts('0.0.0.0:8000-8002->9000-9002/tcp');
  assert.deepEqual(
    ports.map((port) => `${port.host}:${port.container}`),
    ['8000:9000', '8001:9001', '8002:9002'],
  );
});

test('keeps only web-like ports', () => {
  const ports = parsePorts('0.0.0.0:3306->3306/tcp, 0.0.0.0:8000->80/tcp, 0.0.0.0:6379->6379/tcp, 0.0.0.0:5353->5353/udp');
  assert.deepEqual(
    webPorts(ports).map((port) => port.host),
    [8000],
  );
});

test('builds urls', () => {
  assert.equal(portUrl({ host: 8080, container: 80, protocol: 'tcp' }), 'http://localhost:8080');
  assert.equal(portUrl({ host: 80, container: 80, protocol: 'tcp' }), 'http://localhost');
  assert.equal(portUrl({ host: 8443, container: 443, protocol: 'tcp' }), 'https://localhost:8443');
});

test('parses a container row', () => {
  const info = parseContainer({
    ID: 'abc',
    Names: 'backend-redis-1',
    Image: 'redis:alpine',
    State: 'running',
    Status: 'Up 2 hours',
    Ports: '0.0.0.0:6379->6379/tcp',
    Labels: 'com.docker.compose.project=backend,com.docker.compose.service=redis,com.docker.compose.project.working_dir=/srv/backend,com.docker.compose.project.config_files=/srv/backend/compose.yaml',
  });
  assert.equal(info.project, 'backend');
  assert.equal(info.service, 'redis');
  assert.equal(info.workingDir, '/srv/backend');
  assert.deepEqual(info.configFiles, ['/srv/backend/compose.yaml']);
});

test('reads the env files a project was created with', () => {
  const info = parseContainer({ ID: 'abc', Labels: 'com.docker.compose.project.environment_file=/srv/a.env,/srv/b.env,com.docker.compose.service=api' });
  assert.deepEqual(info.envFiles, ['/srv/a.env', '/srv/b.env']);
  assert.equal(info.service, 'api');
});

test('classifies docker failures', () => {
  assert.equal(classifyFailure('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?'), 'down');
  assert.equal(classifyFailure('failed to connect to the docker API at unix:///Users/x/.orbstack/run/docker.sock: no such file or directory'), 'down');
  assert.equal(classifyFailure('spawn docker ENOENT', 'ENOENT'), 'missing');
  assert.equal(classifyFailure('permission denied'), 'other');
});
