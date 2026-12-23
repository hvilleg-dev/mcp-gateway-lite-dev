'use strict';

/**
 * MCPGateway: the in-process API. Register tool handlers yourself and call them
 * through the same policy and audit log that the stdio proxy uses.
 * For guarding an existing MCP server, use the CLI (see README) instead.
 */

const { Policy } = require('./policy');
const { AuditLog } = require('./audit');

class MCPGateway {
  /**
   * @param {object} [options]
   * @param {string} [options.name]
   * @param {boolean} [options.readOnly]  block tools that may write (same as mode 'read-only')
   * @param {'read-only'|'no-destructive'|'off'} [options.mode]
   * @param {string[]} [options.allow]   tool name patterns to always allow
   * @param {string[]} [options.deny]    tool name patterns to always block
   * @param {string} [options.auditFile] also append the audit log to this JSONL file
   */
  constructor(options = {}) {
    this.name = options.name || 'default-gateway';
    this.readOnly = options.mode ? options.mode !== 'off' : Boolean(options.readOnly);
    this.policy = new Policy({
      mode: options.mode || (this.readOnly ? 'read-only' : 'off'),
      allow: options.allow,
      deny: options.deny
    });
    this.audit = new AuditLog({ file: options.auditFile });
    this.tools = new Map();
  }

  /**
   * @param {object} toolDefinition  { name, description?, inputSchema?, annotations?, isWrite? }
   *   isWrite (from v1) still works: isWrite false means readOnlyHint true.
   * @param {Function} handler async (params) => result
   */
  registerTool(toolDefinition, handler) {
    if (!toolDefinition || !toolDefinition.name || typeof handler !== 'function') {
      throw new Error('Invalid tool registration: missing name or handler');
    }
    const annotations = { ...(toolDefinition.annotations || {}) };
    if (annotations.readOnlyHint === undefined) annotations.readOnlyHint = !toolDefinition.isWrite;
    this.tools.set(toolDefinition.name, {
      ...toolDefinition,
      annotations,
      isWrite: annotations.readOnlyHint !== true,
      handler
    });
  }

  listTools() {
    return Array.from(this.tools.values()).map(t => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: t.annotations,
      isWrite: t.isWrite
    }));
  }

  async executeTool(toolName, params = {}) {
    const tool = this.tools.get(toolName);
    if (!tool) {
      const errorMsg = `Tool '${toolName}' not found in gateway registry.`;
      this.audit.record({ tool: toolName, status: 'NOT_FOUND', reason: errorMsg, args: params });
      throw new Error(errorMsg);
    }

    const decision = this.policy.decide(toolName, tool);
    if (!decision.allowed) {
      const errorMsg = `Security violation: Tool '${toolName}' is not allowed (${decision.reason}).`;
      this.audit.record({ tool: toolName, status: 'DENIED', reason: decision.reason, args: params });
      throw new Error(errorMsg);
    }

    try {
      const result = await tool.handler(params);
      this.audit.record({ tool: toolName, status: 'SUCCESS', reason: decision.reason, args: params });
      return { toolName, status: 'success', result };
    } catch (err) {
      this.audit.record({ tool: toolName, status: 'ERROR', reason: err.message, args: params });
      throw err;
    }
  }

  /** Audit entries so far. Each has ts, tool, status, reason, argsHash, prev, hash. */
  getAuditLogs() {
    return this.audit.list();
  }
}

module.exports = { MCPGateway };
