'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AuditLog, verifyFile, verifyEntries } = require('../src/audit');

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mgl-')), 'audit.jsonl');

test('entries are chained and arguments are only hashed', () => {
  const log = new AuditLog();
  const a = log.record({ tool: 't', status: 'SUCCESS', args: { secret: 'hunter2' } });
  const b = log.record({ tool: 't', status: 'DENIED', args: { b: 1, a: 2 } });
  assert.strictEqual(b.prev, a.hash);
  assert.ok(!JSON.stringify(log.list()).includes('hunter2'));
  assert.match(a.argsHash, /^[0-9a-f]{64}$/);
  assert.deepStrictEqual(verifyEntries(log.list()), { ok: true, count: 2 });
});

test('same arguments in a different key order hash the same', () => {
  const log = new AuditLog();
  const a = log.record({ tool: 't', args: { x: 1, y: { b: 2, a: 1 } } });
  const b = log.record({ tool: 't', args: { y: { a: 1, b: 2 }, x: 1 } });
  assert.strictEqual(a.argsHash, b.argsHash);
});

test('verify catches an edited and a deleted line', () => {
  const file = tmp();
  const log = new AuditLog({ file });
  for (let i = 0; i < 3; i++) log.record({ tool: `t${i}`, status: 'SUCCESS', args: {} });
  assert.strictEqual(verifyFile(file).ok, true);

  const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
  fs.writeFileSync(file, [lines[0], lines[1].replace('"t1"', '"tX"'), lines[2]].join('\n') + '\n');
  assert.deepStrictEqual(verifyFile(file), { ok: false, count: 3, line: 2, error: 'entry was modified (hash mismatch)' });

  fs.writeFileSync(file, [lines[0], lines[2]].join('\n') + '\n');
  assert.strictEqual(verifyFile(file).ok, false);
  assert.strictEqual(verifyFile(file).line, 2);
});

test('a new log on an existing file continues the chain', () => {
  const file = tmp();
  new AuditLog({ file }).record({ tool: 'a', status: 'SUCCESS' });
  new AuditLog({ file }).record({ tool: 'b', status: 'SUCCESS' });
  assert.deepStrictEqual(verifyFile(file), { ok: true, count: 2 });
});
