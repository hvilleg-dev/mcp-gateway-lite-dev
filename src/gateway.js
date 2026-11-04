/**
 * mcp-gateway-lite
 * Lightweight Model Context Protocol (MCP) gateway router with security boundaries.
 */

class MCPGateway {
  constructor(options = {}) {
    this.name = options.name || 'default-gateway';
    this.readOnly = options.readOnly || false;
    this.tools = new Map();
    this.auditLogs = [];
  }

  registerTool(toolDefinition, handler) {
    if (!toolDefinition.name || typeof handler !== 'function') {
      throw new Error('Invalid tool registration: missing name or handler');
    }
    this.tools.set(toolDefinition.name, {
      ...toolDefinition,
      isWrite: toolDefinition.isWrite || false,
      handler
    });
  }

  listTools() {
    return Array.from(this.tools.values()).map(t => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      isWrite: t.isWrite
    }));
  }

  async executeTool(toolName, params = {}) {
    const tool = this.tools.get(toolName);
    const timestamp = new Date().toISOString();

    if (!tool) {
      const errorMsg = `Tool '${toolName}' not found in gateway registry.`;
      this.auditLogs.push({ timestamp, toolName, status: 'NOT_FOUND', error: errorMsg });
      throw new Error(errorMsg);
    }

    if (this.readOnly && tool.isWrite) {
      const errorMsg = `Security violation: Tool '${toolName}' is marked as write operation, but gateway is in read-only mode.`;
      this.auditLogs.push({ timestamp, toolName, status: 'DENIED', error: errorMsg });
      throw new Error(errorMsg);
    }

    try {
      const result = await tool.handler(params);
      this.auditLogs.push({ timestamp, toolName, status: 'SUCCESS' });
      return {
        toolName,
        status: 'success',
        result
      };
    } catch (err) {
      this.auditLogs.push({ timestamp, toolName, status: 'ERROR', error: err.message });
      throw err;
    }
  }

  getAuditLogs() {
    return [...this.auditLogs];
  }
}

module.exports = { MCPGateway };
