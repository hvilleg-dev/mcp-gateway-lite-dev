# 🛡️ mcp-gateway-lite-dev

> **Make any MCP server read-only.** A tiny stdio proxy that blocks write tools using the MCP tool annotations, and keeps a hash-chained audit log.
>
> **Haz que cualquier servidor MCP sea de solo lectura.** Un proxy pequeño que bloquea las herramientas que escriben y guarda un registro de auditoría encadenado.

[![CI](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/ci.yml/badge.svg)](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/ci.yml)
[![CodeQL](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/codeql.yml/badge.svg)](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen.svg)

You want your agent to *look* at your files, database or cluster through an MCP server, but not change anything. Many servers mix read and write tools, and few have a read-only switch. `mcp-gateway-lite-dev` sits between the client (Claude Desktop, Claude Code, Cursor, any MCP client) and the server, and only lets through the tools you allow.

```
MCP client  ⇄  mcp-gateway-lite-dev  ⇄  any MCP server (stdio)
                 │ checks every tools/call
                 └─ audit.jsonl (hash-chained)
```

## ⚡ Quick start

No install needed. Put the gateway in front of the server command, after `--`:

```bash
npx -y github:hvilleg-dev/mcp-gateway-lite-dev --audit audit.jsonl -- \
  npx -y @modelcontextprotocol/server-filesystem ./docs
```

> The version on npm (1.0.0) is the older in-process library and has no command. Until the next npm release, run it from GitHub as above.

### Claude Desktop / Claude Code

Wrap the server you already use. Before:

```json
{ "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/docs"] }
```

After:

```json
{
  "mcpServers": {
    "docs-readonly": {
      "command": "npx",
      "args": [
        "-y", "github:hvilleg-dev/mcp-gateway-lite-dev",
        "--audit", "/path/to/audit.jsonl",
        "--",
        "npx", "-y", "@modelcontextprotocol/server-filesystem", "/path/to/docs"
      ]
    }
  }
}
```

With the official filesystem server, the agent then sees `read_text_file`, `list_directory`, `search_files` and the other read tools, while `write_file`, `edit_file`, `move_file` and `create_directory` are hidden and blocked.

## 🔒 How tools are judged

MCP servers can describe each tool with [annotations](https://modelcontextprotocol.io/specification/2025-06-18/server/tools#tool-annotations). The gateway reads them from `tools/list`:

| Mode (`--mode`) | Lets through | Blocks |
|---|---|---|
| `read-only` (default) | tools with `readOnlyHint: true` | everything else, including tools with no annotations |
| `no-destructive` | the above, plus tools with `destructiveHint: false` (they add, never delete or overwrite) | tools that may destroy data, and tools with no annotations |
| `off` | everything | nothing (audit only) |

Then your own lists win over the mode:

- `--allow name` lets a tool through anyway (useful for servers that don't annotate their tools). Comma separated, `*` works: `--allow "get_*,search"`.
- `--deny name` always blocks a tool, even a read-only one. `--deny` wins over `--allow`.

Annotations are hints written by the server's author. This gateway trusts them, so only use it with servers you trust to label their tools honestly, or list the tools yourself with `--allow`.

When a call is blocked, the server never sees it. The client gets a normal tool error (`isError: true`) that explains why, so the agent can move on. Blocked tools are also removed from `tools/list`, so most agents won't even try them (`--show-blocked` keeps them visible).

## 📜 Audit log

`--audit file.jsonl` appends one line per tool call:

```json
{"ts":"2026-12-23T05:10:07.311Z","tool":"write_file","status":"DENIED","reason":"read-only mode blocks tools that may write","prev":"68d0…","argsHash":"9f1c…","hash":"c2a7…"}
```

- `status`: `SUCCESS`, `ERROR` (the server answered with an error), or `DENIED`.
- Arguments are stored only as a SHA-256 hash, so paths, queries and secrets don't end up in the log.
- Each line holds the hash of the line before it. Editing or deleting a line breaks the chain, and `verify` tells you where:

```bash
npx -y github:hvilleg-dev/mcp-gateway-lite-dev verify audit.jsonl
# OK: 42 entries, chain intact
```

## 🧰 All options

```
mcp-gateway-lite-dev [options] -- <server command> [server args...]
mcp-gateway-lite-dev verify <audit.jsonl>

  --mode <mode>       read-only | no-destructive | off   (default: read-only)
  --allow <names>     always allow these tools (comma separated, * wildcard)
  --deny <names>      always block these tools (wins over --allow)
  --audit <file>      append a hash-chained JSONL audit log
  --show-blocked      keep blocked tools visible in tools/list
```

## 📦 Use it as a library

The same policy and audit log are available in-process, for tools you register yourself:

```javascript
const { MCPGateway } = require('mcp-gateway-lite-dev');

const gateway = new MCPGateway({ mode: 'read-only', auditFile: 'audit.jsonl' });
gateway.registerTool({ name: 'get_user', annotations: { readOnlyHint: true } }, async ({ id }) => ({ id }));
gateway.registerTool({ name: 'delete_user', annotations: { readOnlyHint: false } }, async () => {});

await gateway.executeTool('get_user', { id: '123' });   // runs
await gateway.executeTool('delete_user', { id: '123' }); // throws: not allowed
```

The v1 API (`readOnly: true` and `isWrite` on tools) still works. `startProxy`, `Policy`, `AuditLog` and `verifyFile` are exported too.

## ⚠️ Limits

- stdio servers only. Remote servers over HTTP are not proxied yet.
- Only `tools/call` is filtered. Resources and prompts pass through, since reading them does not change anything on the server.
- It is a guard against mistakes by an agent, not a sandbox: a tool labeled read-only by its author is trusted.

## 🧪 Development

```bash
npm test   # 19 tests: policy, audit chain, library API, and the proxy against a fake MCP server
```

Zero runtime dependencies. Tested on Linux, Windows and macOS with Node 18, 20 and 22.

## 🇪🇸 En español

`mcp-gateway-lite-dev` se pone delante de cualquier servidor MCP y solo deja pasar las herramientas de lectura. Lee las anotaciones que el protocolo MCP ya define (`readOnlyHint`, `destructiveHint`), oculta y bloquea las que escriben, y guarda un registro de auditoría donde cada línea lleva el hash de la anterior, para que cualquier cambio se note con `verify`. Los argumentos nunca se guardan en texto plano. No tiene dependencias.

---

## 📄 License

[MIT](LICENSE) © [Harold Villegas](https://github.com/hvilleg-dev)

## 📞 Contact & Connect

- **GitHub:** [@hvilleg-dev](https://github.com/hvilleg-dev)
- **LinkedIn:** [Harold Villegas](https://www.linkedin.com/in/harold-villegas/)
- **Email:** [hvilleg@gmail.com](mailto:hvilleg@gmail.com)
- **Portfolio:** https://github.com/hvilleg-dev

Questions, feedback, or collaboration ideas? Reach out! ✨
