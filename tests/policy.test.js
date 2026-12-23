'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Policy } = require('../src/policy');

const ro = { name: 'r', annotations: { readOnlyHint: true } };
const write = { name: 'w', annotations: { readOnlyHint: false, destructiveHint: true } };
const additive = { name: 'a', annotations: { readOnlyHint: false, destructiveHint: false } };
const bare = { name: 'b' };

test('read-only mode allows only readOnlyHint tools', () => {
  const p = new Policy();
  assert.strictEqual(p.decide('r', ro).allowed, true);
  assert.strictEqual(p.decide('w', write).allowed, false);
  assert.strictEqual(p.decide('a', additive).allowed, false);
  assert.strictEqual(p.decide('b', bare).allowed, false);
  assert.match(p.decide('b', bare).reason, /no annotations/);
  assert.strictEqual(p.decide('x', undefined).allowed, false);
});

test('no-destructive mode also allows destructiveHint false', () => {
  const p = new Policy({ mode: 'no-destructive' });
  assert.strictEqual(p.decide('a', additive).allowed, true);
  assert.strictEqual(p.decide('w', write).allowed, false);
  assert.strictEqual(p.decide('b', bare).allowed, false);
});

test('off mode allows everything', () => {
  const p = new Policy({ mode: 'off' });
  assert.strictEqual(p.decide('w', write).allowed, true);
  assert.strictEqual(p.decide('x', undefined).allowed, true);
});

test('allow and deny patterns, deny wins', () => {
  const p = new Policy({ allow: ['b', 'git_*'], deny: ['git_push', 'r'] });
  assert.strictEqual(p.decide('b', bare).allowed, true);
  assert.strictEqual(p.decide('git_status', bare).allowed, true);
  assert.strictEqual(p.decide('git_push', bare).allowed, false);
  assert.strictEqual(p.decide('r', ro).allowed, false);
});

test('comma separated patterns and regex characters are literal', () => {
  const p = new Policy({ allow: ['a.b,c'] });
  assert.strictEqual(p.decide('a.b', bare).allowed, true);
  assert.strictEqual(p.decide('c', bare).allowed, true);
  assert.strictEqual(p.decide('aXb', bare).allowed, false);
});

test('unknown mode is rejected', () => {
  assert.throws(() => new Policy({ mode: 'yolo' }), /Unknown mode/);
});
