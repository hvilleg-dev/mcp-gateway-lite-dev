'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { MCPGateway } = require('../src/gateway');

test('v1 API: register, list and run tools', async () => {
  const gateway = new MCPGateway({ name: 'test-gateway', readOnly: false });
  gateway.registerTool({ name: 'read_status', isWrite: false }, async p => ({ cluster: p.cluster }));
  gateway.registerTool({ name: 'purge_cache', isWrite: true }, async p => ({ purged: true, items: p.items }));
  assert.strictEqual(gateway.listTools().length, 2);
  assert.strictEqual((await gateway.executeTool('read_status', { cluster: 'prod-01' })).result.cluster, 'prod-01');
  assert.strictEqual((await gateway.executeTool('purge_cache', { items: 5 })).result.purged, true);
});

test('v1 API: read-only mode blocks isWrite tools and logs DENIED', async () => {
  const gateway = new MCPGateway({ readOnly: true });
  gateway.registerTool({ name: 'delete_resource', isWrite: true }, async () => ({ deleted: true }));
  await assert.rejects(gateway.executeTool('delete_resource'), /Security violation/);
  const logs = gateway.getAuditLogs();
  assert.strictEqual(logs.length, 1);
  assert.strictEqual(logs[0].status, 'DENIED');
});

test('MCP annotations decide in read-only mode', async () => {
  const gateway = new MCPGateway({ readOnly: true });
  gateway.registerTool({ name: 'r', annotations: { readOnlyHint: true } }, async () => 1);
  gateway.registerTool({ name: 'w', annotations: { readOnlyHint: false } }, async () => 2);
  assert.strictEqual((await gateway.executeTool('r')).result, 1);
  await assert.rejects(gateway.executeTool('w'), /not allowed/);
});

test('unknown tools and handler errors are logged', async () => {
  const gateway = new MCPGateway();
  gateway.registerTool({ name: 'fails' }, async () => { throw new Error('nope'); });
  await assert.rejects(gateway.executeTool('missing'), /not found/);
  await assert.rejects(gateway.executeTool('fails'), /nope/);
  assert.deepStrictEqual(gateway.getAuditLogs().map(l => l.status), ['NOT_FOUND', 'ERROR']);
});

test('invalid registration throws', () => {
  assert.throws(() => new MCPGateway().registerTool({}, () => {}), /Invalid tool registration/);
});
