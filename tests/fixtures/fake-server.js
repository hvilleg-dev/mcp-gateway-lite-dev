'use strict';
// Minimal MCP server over stdio, for tests. Tools come back in two pages.
const readline = require('readline');

const page1 = [
  { name: 'read_file', description: 'Read a file', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } },
  { name: 'write_file', description: 'Write a file', inputSchema: { type: 'object' }, annotations: { readOnlyHint: false, destructiveHint: true } }
];
const page2 = [
  { name: 'create_dir', description: 'Create a folder', inputSchema: { type: 'object' }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'no_hints', description: 'Tool without annotations', inputSchema: { type: 'object' } },
  { name: 'read_broken', description: 'Always fails', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } }
];

const send = m => process.stdout.write(JSON.stringify(m) + '\n');

readline.createInterface({ input: process.stdin }).on('line', line => {
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    return send({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: true } }, serverInfo: { name: 'fake', version: '1.0.0' } } });
  }
  if (msg.method === 'tools/list') {
    const second = msg.params && msg.params.cursor === 'p2';
    return send({ jsonrpc: '2.0', id: msg.id, result: second ? { tools: page2 } : { tools: page1, nextCursor: 'p2' } });
  }
  if (msg.method === 'tools/call') {
    if (msg.params.name === 'read_broken') {
      return send({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: 'boom' }], isError: true } });
    }
    return send({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: `ran ${msg.params.name}` }] } });
  }
  if (msg.id !== undefined) send({ jsonrpc: '2.0', id: msg.id, result: {} });
});
