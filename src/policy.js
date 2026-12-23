'use strict';

/**
 * Tool policy: decides whether a tool call may pass through the gateway.
 *
 * Modes
 *   read-only       allow only tools that declare annotations.readOnlyHint === true
 *   no-destructive  also allow tools that declare annotations.destructiveHint === false
 *   off             allow everything (audit only)
 *
 * --allow and --deny patterns (with * wildcards) override the mode. Deny wins.
 * Tools without annotations are treated the way the MCP spec says to treat them:
 * as possibly writing and possibly destructive, so read-only mode blocks them
 * unless you allow them by name.
 */

const MODES = ['read-only', 'no-destructive', 'off'];

function toRegExp(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function compile(patterns) {
  return (patterns || [])
    .flatMap(p => String(p).split(','))
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => ({ pattern: p, re: toRegExp(p) }));
}

class Policy {
  constructor(options = {}) {
    this.mode = options.mode || 'read-only';
    if (!MODES.includes(this.mode)) {
      throw new Error(`Unknown mode '${this.mode}'. Use one of: ${MODES.join(', ')}`);
    }
    this.allow = compile(options.allow);
    this.deny = compile(options.deny);
  }

  /**
   * @param {string} name tool name
   * @param {object|undefined} tool MCP tool definition (with optional annotations), or undefined if unknown
   * @returns {{allowed: boolean, reason: string}}
   */
  decide(name, tool) {
    const denied = this.deny.find(d => d.re.test(name));
    if (denied) return { allowed: false, reason: `denied by pattern '${denied.pattern}'` };

    const allowed = this.allow.find(a => a.re.test(name));
    if (allowed) return { allowed: true, reason: `allowed by pattern '${allowed.pattern}'` };

    if (this.mode === 'off') return { allowed: true, reason: 'mode off' };

    if (!tool) return { allowed: false, reason: 'unknown tool (not in the server\'s tool list)' };

    const a = tool.annotations || {};
    if (a.readOnlyHint === true) return { allowed: true, reason: 'readOnlyHint' };

    if (this.mode === 'no-destructive' && a.destructiveHint === false) {
      return { allowed: true, reason: 'destructiveHint false' };
    }

    if (a.readOnlyHint === undefined && a.destructiveHint === undefined) {
      return { allowed: false, reason: `no annotations; ${this.mode} mode blocks tools that may write` };
    }
    return { allowed: false, reason: `${this.mode} mode blocks tools that may write` };
  }
}

module.exports = { Policy, MODES };
