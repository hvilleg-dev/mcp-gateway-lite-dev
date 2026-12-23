'use strict';

const { spawn } = require('child_process');
const readline = require('readline');

const OWN_ID_PREFIX = 'mcp-gateway-lite-';
const LIST_TIMEOUT_MS = 10000;

const key = id => JSON.stringify(id);

/**
 * Start the server. On Windows the command runs through the shell so that
 * npx, npm and other .cmd launchers work; arguments with spaces are quoted.
 */
function spawnServer(command, args) {
  const opts = { stdio: ['pipe', 'pipe', 'inherit'], env: process.env };
  if (process.platform !== 'win32') return spawn(command, args, opts);
  const quote = a => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  return spawn([command, ...args].map(quote).join(' '), { ...opts, shell: true });
}

/**
 * Run an MCP server as a child process and sit between it and the client on stdio.
 * Every tools/call is checked against the policy before it reaches the server.
 *
 * @param {object} o
 * @param {string} o.command          server command
 * @param {string[]} [o.args]         server arguments
 * @param {import('./policy').Policy} o.policy
 * @param {import('./audit').AuditLog} o.audit
 * @param {boolean} [o.showBlocked]   keep blocked tools in tools/list (default: hide them)
 * @param {NodeJS.ReadableStream} [o.input]   client side in  (default process.stdin)
 * @param {NodeJS.WritableStream} [o.output]  client side out (default process.stdout)
 * @param {(msg: string) => void} [o.log]     diagnostics (default: stderr)
 * @returns {{ child: import('child_process').ChildProcess, done: Promise<number> }}
 */
function startProxy(o) {
  const input = o.input || process.stdin;
  const output = o.output || process.stdout;
  const log = o.log || (m => process.stderr.write(`[mcp-gateway-lite] ${m}\n`));
  const { policy, audit } = o;

  const child = spawnServer(o.command, o.args || []);

  const tools = new Map();     // name -> tool definition, as last seen from the server
  let toolsFresh = false;      // true once a full tools/list has been seen since the last change
  const listIds = new Set();   // client tools/list requests whose answers we filter
  const calls = new Map();     // client tools/call requests we let through, to log their outcome
  const own = new Map();       // our own requests to the server
  let ownSeq = 0;

  const toClient = msg => output.write((typeof msg === 'string' ? msg : JSON.stringify(msg)) + '\n');
  const toServer = msg => {
    if (child.stdin.writable) child.stdin.write((typeof msg === 'string' ? msg : JSON.stringify(msg)) + '\n');
  };

  function remember(list, replace) {
    if (replace) tools.clear();
    for (const t of list || []) if (t && t.name) tools.set(t.name, t);
  }

  function ownRequest(method, params) {
    const id = `${OWN_ID_PREFIX}${++ownSeq}`;
    return new Promise(resolve => {
      const timer = setTimeout(() => { own.delete(id); resolve(null); }, LIST_TIMEOUT_MS);
      own.set(id, msg => { clearTimeout(timer); resolve(msg); });
      toServer({ jsonrpc: '2.0', id, method, params });
    });
  }

  async function refreshTools() {
    const all = [];
    let cursor;
    for (let page = 0; page < 50; page++) {
      const res = await ownRequest('tools/list', cursor ? { cursor } : {});
      if (!res || !res.result) return;
      all.push(...(res.result.tools || []));
      cursor = res.result.nextCursor;
      if (!cursor) break;
    }
    remember(all, true);
    toolsFresh = true;
  }

  async function handleCall(msg) {
    const name = msg.params && msg.params.name;
    const args = msg.params && msg.params.arguments;
    let decision = policy.decide(name, tools.get(name));
    if (!decision.allowed && !tools.has(name) && !toolsFresh) {
      await refreshTools();
      decision = policy.decide(name, tools.get(name));
    }
    if (!decision.allowed) {
      audit.record({ tool: name, status: 'DENIED', reason: decision.reason, args });
      log(`blocked ${name}: ${decision.reason}`);
      toClient({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          content: [{ type: 'text', text: `Blocked by mcp-gateway-lite-dev: tool '${name}' is not allowed (${decision.reason}).` }],
          isError: true
        }
      });
      return;
    }
    calls.set(key(msg.id), { name, args, reason: decision.reason });
    toServer(msg);
  }

  async function fromClient(msg, raw) {
    if (msg && msg.method === 'tools/call' && msg.id !== undefined) return handleCall(msg);
    if (msg && msg.method === 'tools/list' && msg.id !== undefined) listIds.add(key(msg.id));
    toServer(raw);
  }

  function fromServer(msg, raw) {
    if (msg && msg.id !== undefined && !msg.method) {
      const k = key(msg.id);
      if (typeof msg.id === 'string' && own.has(msg.id)) {
        const done = own.get(msg.id);
        own.delete(msg.id);
        done(msg);
        return;
      }
      if (listIds.has(k)) {
        listIds.delete(k);
        if (msg.result && Array.isArray(msg.result.tools)) {
          remember(msg.result.tools, false);
          if (!msg.result.nextCursor) toolsFresh = true;
          if (!o.showBlocked) {
            const visible = msg.result.tools.filter(t => policy.decide(t.name, t).allowed);
            return toClient({ ...msg, result: { ...msg.result, tools: visible } });
          }
        }
        return toClient(raw);
      }
      if (calls.has(k)) {
        const c = calls.get(k);
        calls.delete(k);
        const status = msg.error || (msg.result && msg.result.isError) ? 'ERROR' : 'SUCCESS';
        audit.record({ tool: c.name, status, reason: c.reason, args: c.args });
      }
    }
    if (msg && msg.method === 'notifications/tools/list_changed') toolsFresh = false;
    toClient(raw);
  }

  // Client messages are handled one at a time so their order is kept.
  let queue = Promise.resolve();
  readline.createInterface({ input, crlfDelay: Infinity }).on('line', line => {
    if (!line.trim()) return;
    queue = queue.then(async () => {
      let msg;
      try { msg = JSON.parse(line); } catch { return toServer(line); }
      if (Array.isArray(msg)) {
        // JSON-RPC batches are split so that no tools/call can skip the check.
        for (const m of msg) await fromClient(m, JSON.stringify(m));
        return;
      }
      await fromClient(msg, line);
    }).catch(err => log(`error: ${err.message}`));
  }).on('close', () => {
    queue.then(() => child.stdin.end());
  });

  readline.createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return toClient(line); }
    if (Array.isArray(msg)) {
      for (const m of msg) fromServer(m, JSON.stringify(m));
      return;
    }
    fromServer(msg, line);
  });

  child.stdin.on('error', () => {});

  const done = new Promise(resolve => {
    child.on('error', err => {
      log(`could not start '${o.command}': ${err.message}`);
      resolve(1);
    });
    child.on('exit', (code, signal) => resolve(code === null ? (signal ? 1 : 0) : code));
  });

  return { child, done };
}

module.exports = { startProxy };
