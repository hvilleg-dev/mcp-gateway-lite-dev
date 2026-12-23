'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { verifyFile } = require('../src/audit');

const CLI = path.join(__dirname, '..', 'bin', 'mcp-gateway-lite-dev.js');
const SERVER = path.join(__dirname, 'fixtures', 'fake-server.js');

function run(flags) {
  const proc = spawn(process.execPath, [CLI, ...flags, '--', process.execPath, SERVER], { stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map();
  const stray = [];
  readline.createInterface({ input: proc.stdout }).on('line', line => {
    const msg = JSON.parse(line);
    if (waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); } else stray.push(msg);
  });
  let seq = 0;
  const request = (method, params) => new Promise(resolve => {
    const id = ++seq;
    waiting.set(id, resolve);
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const close = () => new Promise(resolve => { proc.on('exit', resolve); proc.stdin.end(); });
  return { request, close, stray };
}

const call = (c, name) => c.request('tools/call', { name, arguments: { path: '/tmp/x' } });
const text = r => r.result.content[0].text;

test('read-only: blocks write tools, lets read tools through, hides blocked tools', async () => {
  const audit = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mgl-')), 'audit.jsonl');
  const c = run(['--audit', audit]);
  await c.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });

  // A call before any tools/list: the gateway asks the server for the list itself (both pages).
  const early = await call(c, 'no_hints');
  assert.strictEqual(early.result.isError, true);
  assert.match(text(early), /Blocked by mcp-gateway-lite-dev.*no annotations/);

  const page1 = await c.request('tools/list', {});
  assert.deepStrictEqual(page1.result.tools.map(t => t.name), ['read_file']);
  assert.strictEqual(page1.result.nextCursor, 'p2');
  const page2 = await c.request('tools/list', { cursor: 'p2' });
  assert.deepStrictEqual(page2.result.tools.map(t => t.name), ['read_broken']);

  assert.strictEqual(text(await call(c, 'read_file')), 'ran read_file');
  assert.match(text(await call(c, 'write_file')), /Blocked/);
  assert.match(text(await call(c, 'create_dir')), /Blocked/);
  assert.strictEqual((await call(c, 'read_broken')).result.isError, true);
  assert.match(text(await call(c, 'does_not_exist')), /unknown tool/);

  await c.close();
  assert.deepStrictEqual(c.stray, []);
  const entries = fs.readFileSync(audit, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepStrictEqual(entries.map(e => [e.tool, e.status]), [
    ['no_hints', 'DENIED'], ['read_file', 'SUCCESS'], ['write_file', 'DENIED'],
    ['create_dir', 'DENIED'], ['read_broken', 'ERROR'], ['does_not_exist', 'DENIED']
  ]);
  assert.ok(!fs.readFileSync(audit, 'utf8').includes('/tmp/x'), 'arguments must not be stored in clear text');
  assert.deepStrictEqual(verifyFile(audit), { ok: true, count: 6 });
});

test('no-destructive mode, --allow, --deny and --show-blocked', async () => {
  const c = run(['--mode', 'no-destructive', '--allow', 'no_hints', '--deny', 'read_broken', '--show-blocked']);
  const list = await c.request('tools/list', {});
  assert.strictEqual(list.result.tools.length, 2, 'blocked tools stay visible with --show-blocked');
  assert.strictEqual(text(await call(c, 'create_dir')), 'ran create_dir');
  assert.strictEqual(text(await call(c, 'no_hints')), 'ran no_hints');
  assert.match(text(await call(c, 'read_broken')), /denied by pattern/);
  assert.match(text(await call(c, 'write_file')), /Blocked/);
  await c.close();
});

test('other messages pass through untouched', async () => {
  const c = run([]);
  const init = await c.request('initialize', {});
  assert.strictEqual(init.result.serverInfo.name, 'fake');
  const ping = await c.request('ping', {});
  assert.deepStrictEqual(ping.result, {});
  await c.close();
});

test('CLI: verify command and bad options', async () => {
  const exec = args => new Promise(resolve => {
    const p = spawn(process.execPath, [CLI, ...args]);
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { out += d; });
    p.on('exit', code => resolve({ code, out }));
  });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mgl-')), 'a.jsonl');
  const { AuditLog } = require('../src/audit');
  new AuditLog({ file }).record({ tool: 'x', status: 'SUCCESS' });
  assert.deepStrictEqual(await exec(['verify', file]), { code: 0, out: 'OK: 1 entries, chain intact\n' });
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"x"', '"y"'));
  assert.strictEqual((await exec(['verify', file])).code, 1);
  assert.strictEqual((await exec(['--mode', 'yolo', '--', 'node'])).code, 2);
  assert.strictEqual((await exec([])).code, 2);
  assert.strictEqual((await exec(['--help'])).code, 0);
});
