import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createParityFeatures, PI_PACKAGE_SOURCE, plainAnnouncement } from '../src/parity/index.js';
import { createLoopResumeController, isReasoningLoopFailure, LOOP_RESUME_PROMPT, resolveLoopResumePolicy } from '../src/parity/loop-resume.js';

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pi-ofm-parity-'));
const controller = (dataDir: string) => ({ dataDir, async ensureStarted() { return { url: 'http://127.0.0.1:1', runtime: { state: () => ({ settings: {} }) } }; } });
const ctx = () => ({ hasUI: false, ui: { notify(_message: string) {} }, isIdle: () => true, hasPendingMessages: () => false });

test('announcement transport retains upstream parsing, unread history and cache across restarts', async () => {
  const dataDir = scratch();
  let body = { announcements: [{ id: 'first', title: '首条', html: '<p>正文</p>', level: 'info' }] };
  const server = http.createServer((_req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const source = `http://127.0.0.1:${address.port}/feed.json`;
  const notifications: string[] = [];
  let parity: Awaited<ReturnType<typeof createParityFeatures>> | undefined;
  try {
    parity = await createParityFeatures({}, controller(dataDir), { version: '1.0.0', feedSources: [source], systemNotify: async title => { notifications.push(title); } });
    await parity.start(ctx());
    parity.announcements.setSystemNotifications(true);
    let view = await parity.announcements.refresh();
    assert.equal(view.unread, 1);
    assert.equal(notifications.length, 0, 'upstream suppresses arrival notifications on initial fetch');
    parity.announcements.markRead('first');
    body = { announcements: [...body.announcements, { id: 'second', title: '新公告', html: '<p>second</p>', level: 'urgent' }] };
    view = await parity.announcements.refresh();
    assert.equal(view.unread, 1);
    assert.equal(view.items.find(item => item.id === 'first')?.acked, true);
    assert.equal(notifications.length, 1);
    assert.throws(() => parity!.announcements.markRead('missing'), /不存在/);
    parity.announcements.markRead('all');
    parity.walkthrough.acknowledge();
    parity.stop();
    parity = await createParityFeatures({}, controller(dataDir), { version: '1.0.0', feedSources: [source] });
    assert.equal(parity.announcements.view().unread, 0);
    assert.equal(parity.announcements.view().items.length, 2);
    assert.equal(parity.walkthrough.acknowledged, true);
    assert.equal(fs.statSync(path.join(dataDir, 'pi-parity.json')).mode & 0o777, 0o600);
  } finally {
    parity?.stop();
    await new Promise<void>(resolve => server.close(() => resolve()));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('pi updates check this repository and never install a DSH manifest', async () => {
  const dataDir = scratch();
  const requests: string[] = [];
  let installations = 0;
  const parity = await createParityFeatures({}, controller(dataDir), {
    version: '1.0.0',
    fetchImpl: (async (input: string | URL | Request) => {
      requests.push(String(input));
      return Response.json({ tag_name: 'v1.1.0', body: 'New pi release', html_url: 'https://github.com/zhiruiai/pi-our-free-model/releases/tag/v1.1.0' });
    }) as typeof fetch,
    runPiUpdate: async () => { installations++; },
  });
  try {
    const [first, second] = await Promise.all([parity.updates.check(), parity.updates.check()]);
    assert.equal(first.available, true);
    assert.deepEqual(first, second);
    assert.equal(requests.length, 1);
    assert.equal(requests[0], 'https://api.github.com/repos/zhiruiai/pi-our-free-model/releases/latest');
    assert.equal(PI_PACKAGE_SOURCE, 'git:github.com/zhiruiai/pi-our-free-model');
    const [applied] = await Promise.all([parity.updates.apply(), parity.updates.apply()]);
    assert.equal(installations, 1);
    assert.equal(applied.restartRequired, true);
    assert.equal(parity.updates.history()[0]?.ok, true);
    assert.equal(parity.updates.history()[0]?.to, '1.1.0');
  } finally { parity.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('release-less repositories use package version and failed updates retain reviewable history', async () => {
  const dataDir = scratch();
  const parity = await createParityFeatures({}, controller(dataDir), {
    version: '1.0.0',
    fetchImpl: (async input => String(input).endsWith('/releases/latest') ? new Response('', { status: 404 }) : Response.json({ version: '1.0.1' })) as typeof fetch,
    runPiUpdate: async () => { throw new Error('package install failed'); },
  });
  try {
    assert.equal((await parity.updates.check()).latest, '1.0.1');
    const result = await parity.updates.apply();
    assert.match(result.error, /package install failed/);
    assert.equal(result.restartRequired, false);
    assert.equal(parity.updates.history()[0]?.ok, false);
  } finally { parity.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('parity command emits terminal-safe announcements and only reloads with an idle command context', async () => {
  const dataDir = scratch();
  let reloaded = 0;
  const displayed: string[] = [];
  fs.writeFileSync(path.join(dataDir, 'feed.json'), JSON.stringify({ fetchedAt: Date.now(), announcements: [{ id: 'unsafe\u001b[31m', title: 'title', html: '<script>ignored()</script><p>Hello &#27;world &amp; &lt;safe&gt;</p>', level: 'info' }] }));
  const parity = await createParityFeatures({ sendMessage(message) { displayed.push(message.content); } }, controller(dataDir), { version: '1.0.0' });
  try {
    assert.equal(await parity.command('news', ctx()), true);
    assert.doesNotMatch(displayed[0]!, /\u001b|<script>|ignored\(\)/);
    assert.match(displayed[0]!, /Hello world & <safe>/);
    assert.equal(await parity.command('unrelated', ctx()), false);
    await assert.rejects(parity.command('reload', { ...ctx(), isIdle: () => false, reload: async () => { reloaded++; } }), /等待/);
    assert.equal(reloaded, 0);
    await parity.command('reload', { ...ctx(), reload: async () => { reloaded++; } });
    assert.equal(reloaded, 1);
    assert.equal(plainAnnouncement('<p>test</p>\u001b]0;title\u0007'), 'test\n]0;title');
  } finally { parity.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('loop auto-resume matches upstream bounded, idle, no-pending and no-visible-output rules', async () => {
  const controller = createLoopResumeController({ enabled: true, maxResumes: 2 });
  const deliveries: string[] = [];
  const host = { isIdle: () => true, hasPendingMessages: () => false, deliver: (message: string) => { deliveries.push(message); } };
  for (let index = 0; index < 3; index++) {
    controller.observeFailure('session', { code: 'REASONING_LOOP' });
    assert.equal(await controller.resumeIfIdle('session', host), index < 2);
  }
  assert.deepEqual(deliveries, [LOOP_RESUME_PROMPT, LOOP_RESUME_PROMPT]);
  controller.observeInput('session');
  controller.observeFailure('session', { errorMessage: 'upstream REASONING_LOOP' });
  assert.equal(await controller.resumeIfIdle('session', { ...host, hasPendingMessages: () => true }), false);
  assert.equal(await controller.resumeIfIdle('session', host), false, 'a decision is consumed once');
  controller.observeFailure('session', { code: 'REASONING_LOOP' }, true);
  assert.equal(await controller.resumeIfIdle('session', host), false);
  controller.observeFailure('session', { code: 'QUOTA' });
  assert.equal(controller.attemptsOf('session'), 0);
  assert.equal(await controller.resumeIfIdle('session', host), false);
  assert.deepEqual(resolveLoopResumePolicy({ PI_OFM_LOOP_AUTO_RESUME_MAX: '0' }), { enabled: true, maxResumes: 0 });
  assert.deepEqual(resolveLoopResumePolicy({ PI_OFM_LOOP_AUTO_RESUME: 'off', PI_OFM_LOOP_AUTO_RESUME_MAX: '999' }), { enabled: false, maxResumes: 10 });
});

test('file changes wait for a fresh idle command context before pi reload', async () => {
  const dataDir = scratch();
  const pkgDir = scratch();
  fs.mkdirSync(path.join(pkgDir, 'src'));
  const source = path.join(pkgDir, 'src', 'example.ts');
  fs.writeFileSync(source, 'export const value = 1;\n');
  let reloaded = 0;
  const parity = await createParityFeatures({}, controller(dataDir), { version: '1.0.0', pkgDir, watchIntervalMs: 10 });
  try {
    parity.watcher.setEnabled(true);
    fs.appendFileSync(source, 'export const changed = true;\n');
    for (let index = 0; index < 30 && !parity.watcher.pending; index++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(parity.watcher.pending, true);
    assert.equal(reloaded, 0);
    assert.equal(await parity.beforeCommand({ ...ctx(), isIdle: () => false, reload: async () => { reloaded++; } }), false);
    assert.equal(await parity.beforeCommand({ ...ctx(), reload: async () => { reloaded++; } }), true);
    assert.equal(reloaded, 1);
    assert.equal(parity.watcher.pending, false);
    parity.watcher.setEnabled(false);
  } finally { parity.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(pkgDir, { recursive: true, force: true }); }
});

test('the real standalone message-only loop diagnostic survives Worker and gateway code loss', async () => {
  const message = '模型思考陷入病态重复，已中止本轮（**不是**输出 token 上限）。'
    + '判据：尾部 30 行里只有 2 行不重复（去重率 0.067，阈值 <0.35），连续循环体量 2000 字符。'
    + '本次思考仅产出约 2000 字符（约 572 token），额度 8192 token 中**还剩约 7620**（估算值）——'
    + '额度没有占满，可以直接继续任务。若继续后再次陷入同一循环，建议降低思考档位或更换模型。';
  const gatewayBody = { error: { message, type: 'upstream_error', code: 'UPSTREAM_FAILED', param: null } };
  for (const error of [
    new Error(message),
    { errorMessage: message },
    { errorMessage: `502 ${message}` },
    { errorMessage: `502: ${JSON.stringify(gatewayBody)}` },
    { errorMessage: JSON.stringify(gatewayBody.error) },
    { errorMessage: message.replace('模型思考', '模型正文') },
  ]) assert.equal(isReasoningLoopFailure(error), true);
  for (const error of [
    { errorMessage: '429: rate limit exceeded' },
    { errorMessage: 'Request was aborted' },
    { errorMessage: 'upstream model is repeating itself' },
    { errorMessage: '模型思考陷入病态重复，请重试。' },
    { errorMessage: 'example: ' + message },
    { errorMessage: message.replace('额度没有占满，可以直接继续任务。', '') },
    { errorMessage: message.replace('若继续后再次陷入同一循环，建议降低思考档位或更换模型。', '') },
  ]) assert.equal(isReasoningLoopFailure(error), false);
  const recovery = createLoopResumeController({ enabled: true, maxResumes: 2 });
  const delivered: string[] = [];
  recovery.observeFailure('message-only', { errorMessage: `502: ${JSON.stringify(gatewayBody)}` });
  assert.equal(await recovery.resumeIfIdle('message-only', { isIdle: () => true, hasPendingMessages: () => false, deliver: prompt => { delivered.push(prompt); } }), true);
  assert.deepEqual(delivered, [LOOP_RESUME_PROMPT]);
});
