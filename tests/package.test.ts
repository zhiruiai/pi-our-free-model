import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));

test('pi package manifest exposes only the native extension', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.pi.extensions, ['./extension.ts']);
  assert.ok(pkg.keywords.includes('pi-package'));
  assert.equal(pkg.dsh, undefined);
  assert.ok(fs.existsSync(path.join(root, pkg.pi.extensions[0])));
  assert.equal(pkg.repository.url, 'git+https://github.com/zhiruiai/pi-our-free-model.git');
});

test('complete original service includes the channel worker, web UI and engine payloads', () => {
  const vendor = path.join(root, 'vendor/our-free-model');
  const assets = JSON.parse(fs.readFileSync(path.join(vendor, 'packages/standalone/web/assets.json'), 'utf8'));
  assert.ok(assets.length > 0);
  for (const asset of assets) assert.ok(fs.statSync(path.join(vendor, 'packages/standalone/web', asset)).size > 0);
  for (const file of [
    'packages/standalone/service.mjs', 'packages/standalone/channels/worker.mjs',
    'vendor/channel-pack/qoder-auth-wasm.wasm', 'vendor/channel-pack/LICENSE',
    'vendor/magpie/engine.json', 'vendor/magpie/LICENSE', 'vendor/magpie/NOTICE.md',
    'src/feed.js', 'src/recovery.js', 'src/extensions.js', 'src/o2a.js',
  ]) assert.ok(fs.statSync(path.join(vendor, file)).size > 0, file);
  assert.ok(fs.readdirSync(path.join(vendor, 'src/engine-parts')).length > 0);
});
