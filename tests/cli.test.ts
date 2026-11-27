import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('real pi CLI completes through the unchanged OFM service and releases its lock', { timeout: 60_000 }, async () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const data = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'pi-ofm-cli-'));
  let inferenceRequests = 0;
  const upstream = http.createServer(async (req, res) => {
    let raw = '';
    for await (const bytes of req) raw += bytes;
    if (req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: req.url?.includes('inference') ? [{ id: 'mimo-v2.6-flash-free' }] : [] }));
      return;
    }
    const body = JSON.parse(raw || '{}');
    if (body.model) inferenceRequests++;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const frame of [
      { choices: [{ index: 0, delta: { content: 'PI_OFM_FULL_STACK_OK' } }] },
      { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 11, completion_tokens: 7 } },
    ]) res.write(`data: ${JSON.stringify(frame)}\n\n`);
    res.end('data: [DONE]\n\n');
  });
  await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(upstream.address() as { port: number }).port}`;
  try {
    const result = await new Promise<{ code: number | null; out: string; err: string }>((resolve, reject) => {
      const child = spawn(process.execPath, [
        path.join(root, 'node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js'),
        '--offline', '--no-extensions', '-e', path.join(root, 'extension.ts'),
        '--no-mcp', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files',
        '--no-session', '--no-tools', '--mode', 'json', '--provider', 'our-free-model',
        '--model', 'mimo-v2.6-flash-free', '--thinking', 'off', '-p', 'Reply with a brief greeting.',
      ], {
        cwd: root,
        env: {
          ...process.env, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH}`,
          PI_CODING_AGENT_DIR: path.join(data, 'agent'), PI_OFM_HOME: path.join(data, 'ofm'), PI_OFM_PORT: '0',
          OFM_TEST_UPSTREAM: base, OUR_FREE_MODEL_BASE: base, OUR_FREE_MODEL_KILO_BASE: base,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '', err = '';
      child.stdout.on('data', bytes => { out += bytes; });
      child.stderr.on('data', bytes => { err += bytes; });
      const deadline = setTimeout(() => child.kill('SIGKILL'), 45_000);
      child.on('error', reject);
      child.on('close', code => { clearTimeout(deadline); resolve({ code, out, err }); });
    });
    assert.equal(result.code, 0, result.err || result.out.slice(-2000));
    const events = result.out.trim().split('\n').map(line => JSON.parse(line));
    const end = events.find(event => event.type === 'message_end' && event.message?.role === 'assistant');
    assert.ok(end, result.out.slice(-2000));
    assert.equal(end.message.content[0].text, 'PI_OFM_FULL_STACK_OK');
    assert.equal(end.message.provider, 'our-free-model');
    assert.equal(end.message.usage.input, 11);
    assert.equal(end.message.usage.output, 7);
    assert.equal(inferenceRequests, 1);
    assert.equal(fs.existsSync(path.join(data, 'ofm/service.lock')), false);
  } finally {
    upstream.closeAllConnections();
    await new Promise<void>(resolve => upstream.close(() => resolve()));
    fs.rmSync(data, { recursive: true, force: true });
  }
});
