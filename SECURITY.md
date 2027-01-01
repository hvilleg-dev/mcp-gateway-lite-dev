# Security

**English** · [Español](SECURITY.es.md)

Please report security problems privately through [GitHub security advisories](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/security/advisories/new), not in public issues. Include the command you ran, the MCP server behind the gateway, your operating system and your Node.js version.

A way to get a write tool past the gateway in `read-only` or `no-destructive` mode, or to change the audit log without `verify` noticing, counts as a security problem.

## What the gateway does and doesn't protect

- It blocks `tools/call` for tools the policy doesn't allow, and hides them from `tools/list`.
- It stores tool arguments only as a SHA-256 hash in the audit log.
- It trusts the tool annotations written by the server's author. A server that labels a write tool as read-only is not stopped: use `--allow` with servers you don't trust.
- It is a guard against an agent's mistakes, not a sandbox. The server still runs with your permissions.
