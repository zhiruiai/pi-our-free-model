import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { ExtensionAPI, ExtensionCommandContext, ProviderConfig } from '@earendil-works/pi-coding-agent';
import { createOfmExtension } from '../extension.js';
import { toPiModel } from '../src/pi/catalog.js';

test('native extension loads without starting a server and owns its session lifecycle', async () => {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'pi-ofm-extension-'));
  const dataDir = path.join(parent, 'data');
  const events = new Map<string, (...args: any[]) => Promise<void>>();
  const output: string[] = [];
  let provider: ProviderConfig | undefined;
  let starts = 0, closes = 0, selected = '';
  let refreshOptions: unknown;
  const entry = { id: 'fixture-free', name: 'Fixture', reasoning: false, maxOutput: 8192, contextWindow: 64000 };
  const pi = {
    registerProvider(name: string, config: ProviderConfig) { assert.equal(name, 'our-free-model'); provider = config; },
    registerCommand() {},
    on(name: string, handler: (...args: any[]) => Promise<void>) { events.set(name, handler); },
    sendMessage(message: { content: string }) { output.push(message.content); },
    async setModel(model: { id: string }) { selected = model.id; return true; },
  } as unknown as ExtensionAPI;
  const ctx = {
    hasUI: false,
    ui: { notify(text: string) { output.push(text); } },
    modelRegistry: { find(_provider: string, id: string) { return { ...toPiModel(entry), id, provider: 'our-free-model' }; } },
  } as unknown as ExtensionCommandContext;
  const extension = await createOfmExtension(pi, {
    dataDir, initialModels: [toPiModel(entry)],
    createParity: () => ({ start() {}, stop() {}, async command() { return false; } }),
    async startService() {
      starts++;
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ forwardKey: 'secret-api-key' }));
      return {
        url: 'http://127.0.0.1:9999', port: 9999, managementUrl: 'http://127.0.0.1:9999/#login=secret-bootstrap', ready: Promise.resolve(),
        runtime: {
          catalog: [entry], publicModelRows: () => [entry], state: () => ({ settings: {} }),
          async refreshCatalog(options) { refreshOptions = options; },
        },
        async close() { closes++; },
      };
    },
  });
  try {
    assert.equal(starts, 0);
    assert.equal(fs.existsSync(dataDir), false);
    assert.equal(provider?.models?.[0]?.id, entry.id);
    assert.equal(typeof provider?.streamSimple, 'function');
    await events.get('session_start')!({}, ctx);
    assert.equal(starts, 1);
    await extension.command('status', ctx);
    assert.ok(!output.join('\n').includes('secret-api-key'));
    assert.ok(!output.join('\n').includes('secret-bootstrap'));
    await extension.command('refresh', ctx);
    assert.deepEqual(refreshOptions, { probe: false, force: true });
    await extension.command(`select ${entry.id}`, ctx);
    assert.equal(selected, entry.id);
    await extension.command('dashboard', ctx);
    assert.ok(output.at(-1)?.includes('#login=secret-bootstrap'));
    await extension.command('dashboard', ctx);
    assert.ok(!output.at(-1)?.includes('#login=secret-bootstrap'));
    await events.get('session_shutdown')!({}, ctx);
    await events.get('session_shutdown')!({}, ctx);
    assert.equal(closes, 1);
    await assert.rejects(extension.controller.ensureStarted(), /关闭/);
  } finally {
    await extension.controller.shutdown();
    fs.rmSync(parent, { recursive: true, force: true });
  }
});
