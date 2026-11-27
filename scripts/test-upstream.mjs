import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';

// Run the unchanged upstream regression suites against the shipped snapshot.
// Each process gets its own fixtures and temporary data directory.
const root = fileURLToPath(new URL('../vendor/our-free-model/', import.meta.url));
const suites = [
  'standalone-test.mjs', 'standalone-management-test.mjs',
  'standalone-channels-test.mjs', 'standalone-lan-test.mjs',
  'standalone-channel-filter-test.mjs', 'standalone-model-operation-test.mjs',
  'standalone-settings-host-test.mjs', 'standalone-login-terminal-test.mjs',
  'forward-test.mjs', 'anthropic-test.mjs', 'gemini-gateway-test.mjs',
  'gateway-keys-test.mjs', 'gateway-disconnect-test.mjs',
  'effort-test.mjs', 'recovery-test.mjs', 'retry-safety-test.mjs',
  'subscriptions-test.mjs', 'subscription-completion-test.mjs',
  'extensions-test.mjs', 'magpie-models-test.mjs',
  'feed-test.mjs', 'trust-test.mjs', 'rtk-test.mjs', 'prompt-saver-test.mjs',
];
let cursor = 0;
let failures = 0;
async function worker() {
  while (cursor < suites.length) {
    const name = suites[cursor++];
    const result = await new Promise(resolve => {
      const child = spawn(process.execPath, [`scripts/${name}`], {
        cwd: root,
        // macOS exposes /var through a symlink; the upstream managed library
        // deliberately rejects symlink ancestors, so give it the actual path.
        env: { ...process.env, TMPDIR: fs.realpathSync(os.tmpdir()), NO_COLOR: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.on('data', bytes => { output += bytes; });
      child.stderr.on('data', bytes => { output += bytes; });
      const deadline = setTimeout(() => child.kill('SIGKILL'), 180_000);
      child.on('error', error => { output += error.message; });
      child.on('close', code => { clearTimeout(deadline); resolve({ code, output }); });
    });
    if (result.code !== 0) {
      failures++;
      process.stderr.write(`FAIL ${name}\n${result.output}\n`);
    } else {
      const summary = result.output.trim().split('\n').slice(-2).join(' | ');
      process.stdout.write(`PASS ${name}: ${summary}\n`);
    }
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
process.stdout.write(`${suites.length - failures}/${suites.length} upstream suites passed\n`);
process.exitCode = failures ? 1 : 0;
