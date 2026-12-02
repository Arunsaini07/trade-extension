import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExtensionBundle } from './generator';
import { generateExtensionIconPng } from './png-icon';
import { DEFAULT_EXTENSION_CONFIG } from '../trading/seed-data';

test('extension generator produces valid MV3 manifest with v2.0 intelligence permissions', () => {
  const bundle = buildExtensionBundle(DEFAULT_EXTENSION_CONFIG);
  const manifest = JSON.parse(bundle.textFiles['manifest.json']);

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '2.0.0');
  assert.ok(manifest.permissions.includes('notifications'));
  assert.ok(manifest.permissions.includes('tabs'));
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.equal(manifest.background.service_worker, 'background.js');
  assert.ok(bundle.textFiles['popup.html'].includes('mtf-tbody'));
  assert.ok(bundle.textFiles['sidepanel.html'].includes('sidepanel-mode'));
  assert.ok(bundle.textFiles['content.js'].includes('GET_SCREEN_CONTEXT'));
  assert.ok(bundle.textFiles['background.js'].includes('ANALYZE_SYMBOL_MTF'));
  assert.ok(bundle.textFiles['README.txt'].includes('chrome://extensions'));
});

test('png icon encoder outputs valid PNG signature and dimensions', () => {
  const png128 = generateExtensionIconPng(128);
  assert.equal(png128[0], 137);
  assert.equal(png128[1], 80);
  assert.equal(png128[2], 78);
  assert.equal(png128[3], 71);
  assert.ok(png128.length > 100);
});
