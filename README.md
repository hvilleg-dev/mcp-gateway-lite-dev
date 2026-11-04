# 🌐 mcp-gateway-lite-dev

> **Lightweight Model Context Protocol (MCP) Gateway Router with Security Boundaries & Audit Logging.**

[![CI](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/ci.yml/badge.svg)](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/ci.yml)
[![CodeQL](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/codeql.yml/badge.svg)](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)

`mcp-gateway-lite-dev` provides a hardened, zero-dependency middleware layer for routing tool calls across multiple Model Context Protocol (MCP) endpoints. It protects agent environments by enforcing read-only execution boundaries and recording complete tamper-evident audit logs.

---

## ⚡ Quick Start

```bash
npm install mcp-gateway-lite-dev
```

```javascript
const { MCPGateway } = require('mcp-gateway-lite-dev');

// Initialize gateway with read-only security boundary
const gateway = new MCPGateway({
  name: 'production-agent-gateway',
  readOnly: true // Blocks unauthorized write tools
});

// Register safe inspection tool
gateway.registerTool(
  {
    name: 'fetch_user_profile',
    description: 'Retrieves user metadata without side effects',
    isWrite: false
  },
  async ({ userId }) => {
    return { userId, status: 'active' };
  }
);

// Execute tool call safely
const response = await gateway.executeTool('fetch_user_profile', { userId: '123' });
console.log(response);
```

---

## 🛡️ Core Capabilities

- 🔒 **Least-Privilege Enforcement:** Toggle `readOnly` mode to instantly block dangerous or mutating tool executions (file writes, database drops, remote commands).
- 📜 **Full Audit Traces:** Detailed execution timestamps, parameters, statuses (`SUCCESS`, `DENIED`, `ERROR`), and diagnostic logs.
- 🧩 **Zero External Dependencies:** Built with pure vanilla JavaScript/Node.js for instant portability and microsecond latency.

---

## 🧪 Testing

```bash
npm test
```

---

## 📄 License

[MIT](LICENSE) © [Harold Villegas](https://github.com/hvilleg-dev)

## 📞 Contact & Connect

- **GitHub:** [@hvilleg-dev](https://github.com/hvilleg-dev)
- **LinkedIn:** [Harold Villegas](https://www.linkedin.com/in/harold-villegas/)
- **Email:** [hvilleg@gmail.com](mailto:hvilleg@gmail.com)
- **Portfolio:** https://github.com/hvilleg-dev

Questions, feedback, or collaboration ideas? Reach out! ✨
