const assert = require('assert');
const { MCPGateway } = require('../src/gateway.js');

async function runTests() {
  console.log('🧪 Running unit tests for mcp-gateway-lite...');

  const gateway = new MCPGateway({ name: 'test-gateway', readOnly: false });

  // Test 1: Register read tool
  gateway.registerTool(
    { name: 'read_status', description: 'Reads system status', isWrite: false },
    async (params) => ({ online: true, cluster: params.cluster || 'main' })
  );

  // Test 2: Register write tool
  gateway.registerTool(
    { name: 'purge_cache', description: 'Purges cluster cache', isWrite: true },
    async (params) => ({ purged: true, items: params.items || 0 })
  );

  assert.strictEqual(gateway.listTools().length, 2, 'Should list 2 registered tools');

  // Test 3: Execute read tool successfully
  const readRes = await gateway.executeTool('read_status', { cluster: 'prod-01' });
  assert.strictEqual(readRes.result.cluster, 'prod-01');

  // Test 4: Execute write tool in standard mode
  const writeRes = await gateway.executeTool('purge_cache', { items: 5 });
  assert.strictEqual(writeRes.result.purged, true);

  // Test 5: Security boundary in Read-Only mode
  const securedGateway = new MCPGateway({ name: 'secure-read-only', readOnly: true });
  securedGateway.registerTool(
    { name: 'delete_resource', isWrite: true },
    async () => ({ deleted: true })
  );

  let denied = false;
  try {
    await securedGateway.executeTool('delete_resource');
  } catch (err) {
    denied = true;
    assert(err.message.includes('Security violation'), 'Should throw security error');
  }
  assert.strictEqual(denied, true, 'Write operations must be rejected in read-only mode');

  // Test 6: Audit logs recording
  const logs = securedGateway.getAuditLogs();
  assert.strictEqual(logs.length, 1);
  assert.strictEqual(logs[0].status, 'DENIED');

  console.log('✅ All 6 test suites passed successfully!');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
