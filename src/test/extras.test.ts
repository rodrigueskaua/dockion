import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { imageName, imageRef, parseImage, parseMounts, parseVolume, volumeLabel, withImageUsers, withVolumeUsers } from '../extras';
import { parseContainer } from '../parse';

test('keeps only volume names from the mounts column', () => {
  assert.deepEqual(parseMounts('backend_db,/Users/x/app,C:\\data,cache'), ['backend_db', 'cache']);
  assert.deepEqual(parseMounts(''), []);
});

test('reads mounts from a container row', () => {
  const info = parseContainer({ ID: 'a', Names: 'n', Image: 'i', State: 'running', Status: 'Up', Mounts: 'data,/srv/app' });
  assert.deepEqual(info.mounts, ['data']);
});

test('parses a volume row', () => {
  assert.deepEqual(parseVolume({ Name: 'backend_db', Driver: 'local' }), { name: 'backend_db', driver: 'local', users: [] });
});

test('parses an image row and names it', () => {
  const image = parseImage({ Repository: 'redis', Tag: '7', ID: 'sha256:abcdef1234567890', Size: '117MB', CreatedSince: '3 weeks ago' });
  assert.equal(image.id, 'abcdef1234567890');
  assert.equal(imageName(image), 'redis:7');
  assert.equal(imageName({ ...image, tag: '<none>' }), 'redis');
  assert.equal(imageName({ ...image, repository: '<none>', tag: '<none>' }), 'abcdef123456');
});

test('normalizes image references', () => {
  assert.equal(imageRef('redis'), 'redis:latest');
  assert.equal(imageRef('docker.io/library/redis:7'), 'redis:7');
  assert.equal(imageRef('localhost:5000/app'), 'localhost:5000/app:latest');
  assert.equal(imageRef('ghcr.io/acme/app:1.2'), 'ghcr.io/acme/app:1.2');
});

test('shortens anonymous volume names only', () => {
  assert.equal(volumeLabel('f'.repeat(64)), 'f'.repeat(12));
  assert.equal(volumeLabel('backend_db'), 'backend_db');
});

test('tells which containers use a volume or an image', () => {
  const containers = [
    parseContainer({ ID: 'a', Names: 'acme-mysql-1', Image: 'mysql:8', State: 'running', Status: 'Up', Mounts: 'acme_db', Labels: 'com.docker.compose.service=mysql' }),
    parseContainer({ ID: 'b', Names: 'cache', Image: 'redis', State: 'exited', Status: 'Exited', Mounts: '' }),
  ];
  const volumes = withVolumeUsers([{ name: 'acme_db', driver: 'local', users: [] }, { name: 'orphan', driver: 'local', users: [] }], containers);
  assert.deepEqual(volumes.map((volume) => volume.users), [['mysql'], []]);
  const images = withImageUsers(
    [parseImage({ Repository: 'redis', Tag: 'latest', ID: 'aaaaaaaaaaaa1111' }), parseImage({ Repository: 'nginx', Tag: '1', ID: 'bbbbbbbbbbbb2222' })],
    containers,
  );
  assert.deepEqual(images.map((image) => image.users), [1, 0]);
});
