# 🏗️ Architecture — mcp-gateway-lite

## Model Context Protocol (MCP) Gateway

```mermaid
graph TD
    A["AI Agent"] -->|MCP Call| B["mcp-gateway-lite"]
    B -->|Route| C{Tool Type Check}
    C -->|Read-Only| D["Safe Execution"]
    C -->|Write| E{Read-Only Mode?}
    E -->|Enabled| F["DENIED"]
    E -->|Disabled| D
    D -->|Execute| G["Backend MCP Server"]
    G -->|Response| B
    B -->|Audit Log| H["Tamper-Evident Log"]
    B -->|Return| A
    
    style B fill:#2196F3,color:#fff
    style F fill:#F44336,color:#fff
    style D fill:#4CAF50,color:#fff
    style H fill:#FF9800,color:#fff
```

## Core Responsibilities

### 1. **Security Boundary Enforcement**
- Validates every tool call before execution
- Enforces `readOnly` mode when enabled
- Prevents unauthorized write operations

### 2. **Tool Registry**
- Maintains map of registered tools
- Stores tool metadata: `name`, `description`, `isWrite` flag
- Supports dynamic registration

### 3. **Execution Engine**
- Routes tool calls to registered handlers
- Captures execution context (params, timestamps, status)
- Returns structured responses

### 4. **Audit Logging**
- Records all tool calls with timestamps
- Captures parameters, outcomes, error details
- Tamper-evident log format (immutable append-only)

## Security Model

```mermaid
graph LR
    A["Incoming Tool Call"] -->|Validate| B["Permission Check"]
    B -->|readOnly=true<br/>isWrite=true| C["DENY"]
    B -->|readOnly=false<br/>OR<br/>isWrite=false| D["ALLOW"]
    D -->|Execute| E["Tool Handler"]
    
    C -->|Log DENIED| F["Audit Log"]
    E -->|Log SUCCESS/ERROR| F
    
    style C fill:#F44336,color:#fff
    style D fill:#4CAF50,color:#fff
    style F fill:#FF9800,color:#fff
```

## Data Structures

```typescript
interface Tool {
  name: string;
  description: string;
  isWrite: boolean;  // true = mutating operation
}

interface AuditEntry {
  timestamp: Date;
  tool: string;
  parameters: Record<string, any>;
  status: 'SUCCESS' | 'DENIED' | 'ERROR';
  error?: string;
}
```

## Deployment Patterns

### Pattern 1: Production Agent Gateway
```javascript
const gateway = new MCPGateway({
  name: 'prod-agent',
  readOnly: true  // All tools become inspection-only
});
```

### Pattern 2: Development Gateway
```javascript
const gateway = new MCPGateway({
  name: 'dev-agent',
  readOnly: false  // Full tool execution allowed
});
```

## Audit Logging Example

```json
{
  "timestamp": "2026-11-03T23:46:00.000Z",
  "tool": "fetch_user_profile",
  "parameters": {"userId": "user_123"},
  "status": "SUCCESS",
  "result": {"userId": "user_123", "status": "active"}
}
```

## Performance Characteristics

- **Latency:** <1ms per tool call (overhead)
- **Zero External Dependencies:** Pure JavaScript
- **Memory:** ~1MB for typical tool registry
- **Audit Log:** ~200 bytes per entry

## Testing Strategy

- **Unit Tests:** Tool registration, permission checks, audit logging
- **Integration Tests:** End-to-end MCP routing
- **Security Tests:** Boundary enforcement with readOnly mode
- **Coverage:** 80%+
