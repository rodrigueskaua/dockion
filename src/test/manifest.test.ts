import * as assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { isWebUrl } from '../extras';

const manifest = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8'));

describe('manifest', () => {
  it('lets only the user settings choose the docker executable', () => {
    const setting = manifest.contributes.configuration.properties['dockion.dockerPath'];
    assert.equal(setting.scope, 'machine');
  });

  it('declares that it works in a workspace that is not trusted', () => {
    assert.equal(manifest.capabilities.untrustedWorkspaces.supported, true);
  });
});

describe('store name', () => {
  it('keeps the product name in every language', () => {
    for (const file of ['package.nls.json', 'package.nls.pt-br.json']) {
      const strings = JSON.parse(readFileSync(join(__dirname, '..', '..', file), 'utf8'));
      assert.match(strings.displayName, /^dockion\b/, file);
    }
  });
});

describe('isWebUrl', () => {
  it('accepts http and https addresses', () => {
    assert.equal(isWebUrl('http://localhost:8080'), true);
    assert.equal(isWebUrl('https://docs.docker.com/get-docker/'), true);
  });

  it('refuses anything else', () => {
    for (const value of ['file:///etc/passwd', 'javascript:alert(1)', 'vscode://x/y', 'localhost:80', 'http://a b', '']) {
      assert.equal(isWebUrl(value), false, value);
    }
  });
});
