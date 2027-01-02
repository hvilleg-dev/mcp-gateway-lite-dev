# Changelog

## [Unreleased]

### Added

- Full Spanish README, demo image with real output, contributing guide, code of conduct and security policy in English and Spanish.
- CI also tests on Node.js 24.
- `server.json` and `mcpName` in `package.json`, so the package can be listed in the official MCP Registry as `io.github.hvilleg-dev/mcp-gateway-lite-dev`.

## [2.0.0] - 2026-12-31

### Changed (breaking)

- The package is now a command: a read-only stdio proxy you put in front of any MCP server. It hides and blocks write tools using MCP tool annotations and keeps a hash-chained audit log (`verify` checks it). Zero dependencies.
- The 1.0.0 in-process library (`MCPGateway` with JavaScript handlers) is replaced; see the README for the new usage.

## [1.0.0] - 2026-11-04

- First release: in-process gateway library.
