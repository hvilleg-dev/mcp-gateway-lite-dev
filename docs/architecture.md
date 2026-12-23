# Architecture — mcp-gateway-lite-dev

```mermaid
graph LR
    C["MCP client<br/>(Claude, Cursor, ...)"] -- "JSON-RPC over stdio" --> G["mcp-gateway-lite-dev"]
    G -- "allowed messages" --> S["MCP server<br/>(child process)"]
    S -- "responses" --> G
    G -- "responses<br/>(tools/list filtered)" --> C
    G -- "one line per tool call" --> A["audit.jsonl<br/>(hash-chained)"]
```

## Files

| File | Job |
|---|---|
| `bin/mcp-gateway-lite-dev.js` | Command line: parses options, starts the proxy, `verify` subcommand |
| `src/proxy.js` | Spawns the server and relays newline-delimited JSON-RPC in both directions |
| `src/policy.js` | Decides allow/deny from the mode, `--allow`/`--deny` patterns and tool annotations |
| `src/audit.js` | Append-only JSONL log with a SHA-256 hash chain; verification |
| `src/gateway.js` | In-process `MCPGateway` class (v1 API) built on the same policy and audit log |

## Message handling

Client to server:

- `tools/call`: the policy decides. If the tool has not been seen in a `tools/list` yet, the gateway first asks the server for the full list itself (all pages, with its own request ids that never reach the client). Denied calls are answered by the gateway with a tool error (`isError: true`) and never reach the server. Allowed calls are forwarded and remembered so their outcome can be logged.
- `tools/list`: forwarded; the answer is filtered.
- Everything else (initialize, ping, resources, prompts, notifications, answers to server requests): forwarded as is. Client messages are handled one at a time, so their order is kept. JSON-RPC batches are split into single messages so a `tools/call` inside a batch is still checked.

Server to client:

- Answer to a `tools/list`: the full list is cached (for later decisions), blocked tools are removed unless `--show-blocked`.
- Answer to an allowed `tools/call`: logged as `SUCCESS` or `ERROR`, then forwarded.
- `notifications/tools/list_changed`: the cache is marked stale, then forwarded.
- Answers to the gateway's own requests are consumed, not forwarded.

## Decision order

1. `--deny` pattern matches → block
2. `--allow` pattern matches → allow
3. mode `off` → allow
4. tool unknown → block
5. `readOnlyHint: true` → allow
6. mode `no-destructive` and `destructiveHint: false` → allow
7. otherwise → block

## Audit entry

```json
{
  "ts": "ISO time",
  "tool": "write_file",
  "status": "SUCCESS | ERROR | DENIED | NOT_FOUND",
  "reason": "why it was allowed or blocked",
  "prev": "hash of the previous entry (64 zeros for the first)",
  "argsHash": "SHA-256 of the arguments as canonical JSON",
  "hash": "SHA-256 of this entry without the hash field, as canonical JSON"
}
```

`verify` recomputes every hash and checks every `prev`, and reports the first line where the chain breaks.
