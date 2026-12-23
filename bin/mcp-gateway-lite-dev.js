#!/usr/bin/env node
'use strict';

const path = require('path');
const { Policy, MODES } = require('../src/policy');
const { AuditLog, verifyFile } = require('../src/audit');
const { startProxy } = require('../src/proxy');
const pkg = require('../package.json');

const HELP = `mcp-gateway-lite-dev ${pkg.version}
Put a read-only guard in front of any MCP server (stdio).

Usage:
  mcp-gateway-lite-dev [options] -- <server command> [server args...]
  mcp-gateway-lite-dev verify <audit.jsonl>

Options:
  --mode <mode>       ${MODES.join(' | ')}  (default: read-only)
  --allow <names>     tool names to always allow, comma separated, * wildcard
  --deny <names>      tool names to always block (wins over --allow)
  --audit <file>      append a hash-chained JSONL audit log to this file
  --show-blocked      keep blocked tools visible in tools/list
  -h, --help          show this help
  -v, --version       show the version

Example:
  mcp-gateway-lite-dev --audit audit.jsonl -- npx -y @modelcontextprotocol/server-filesystem ./docs
`;

function parse(argv) {
  const opts = { mode: 'read-only', allow: [], deny: [], audit: null, showBlocked: false };
  const sep = argv.indexOf('--');
  const own = sep === -1 ? argv : argv.slice(0, sep);
  const server = sep === -1 ? [] : argv.slice(sep + 1);
  for (let i = 0; i < own.length; i++) {
    const a = own[i];
    const next = () => {
      if (i + 1 >= own.length) throw new Error(`${a} needs a value`);
      return own[++i];
    };
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-v' || a === '--version') opts.version = true;
    else if (a === '--mode') opts.mode = next();
    else if (a === '--allow') opts.allow.push(next());
    else if (a === '--deny') opts.deny.push(next());
    else if (a === '--audit') opts.audit = next();
    else if (a === '--show-blocked') opts.showBlocked = true;
    else if (a === 'verify' && i === 0) opts.verify = next();
    else throw new Error(`Unknown option '${a}'`);
  }
  return { opts, server };
}

async function main() {
  let parsed;
  try {
    parsed = parse(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n\n${HELP}`);
    return 2;
  }
  const { opts, server } = parsed;
  if (opts.help) { process.stdout.write(HELP); return 0; }
  if (opts.version) { process.stdout.write(`${pkg.version}\n`); return 0; }

  if (opts.verify) {
    const r = verifyFile(opts.verify);
    if (r.ok) { process.stdout.write(`OK: ${r.count} entries, chain intact\n`); return 0; }
    process.stdout.write(`FAILED at line ${r.line}: ${r.error}\n`);
    return 1;
  }

  if (!server.length) {
    process.stderr.write(`Missing server command after --\n\n${HELP}`);
    return 2;
  }

  let policy;
  try {
    policy = new Policy({ mode: opts.mode, allow: opts.allow, deny: opts.deny });
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    return 2;
  }
  const audit = new AuditLog({ file: opts.audit ? path.resolve(opts.audit) : null });
  const { child, done } = startProxy({
    command: server[0],
    args: server.slice(1),
    policy,
    audit,
    showBlocked: opts.showBlocked
  });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
  return done;
}

main().then(code => process.stdout.write("", () => process.exit(code)));
