'use strict';

const crypto = require('crypto');
const fs = require('fs');

const GENESIS = '0'.repeat(64);

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/** Stable JSON: object keys sorted, so the same arguments always hash the same. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

function entryHash(entry) {
  const { hash, ...rest } = entry;
  return sha256(canonical(rest));
}

/**
 * Append-only audit log. Each entry carries the hash of the previous one,
 * so editing or deleting a line breaks the chain and `verify` reports it.
 * Tool arguments are stored only as a SHA-256 hash, never in clear text.
 */
class AuditLog {
  constructor(options = {}) {
    this.file = options.file || null;
    this.entries = [];
    this.prev = GENESIS;
    if (this.file && fs.existsSync(this.file)) {
      const lines = fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean);
      if (lines.length) this.prev = JSON.parse(lines[lines.length - 1]).hash;
    }
  }

  record(fields) {
    const entry = { ts: new Date().toISOString(), ...fields, prev: this.prev };
    if ('args' in entry) {
      entry.argsHash = sha256(canonical(entry.args));
      delete entry.args;
    }
    entry.hash = entryHash(entry);
    this.prev = entry.hash;
    this.entries.push(entry);
    if (this.file) fs.appendFileSync(this.file, JSON.stringify(entry) + '\n');
    return entry;
  }

  list() {
    return this.entries.map(e => ({ ...e }));
  }
}

/**
 * Check a JSONL audit file. Returns { ok, count, error?, line? }.
 */
function verifyEntries(entries) {
  let prev = GENESIS;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.prev !== prev) return { ok: false, count: entries.length, line: i + 1, error: 'chain broken (prev does not match the line before)' };
    if (entryHash(e) !== e.hash) return { ok: false, count: entries.length, line: i + 1, error: 'entry was modified (hash mismatch)' };
    prev = e.hash;
  }
  return { ok: true, count: entries.length };
}

function verifyFile(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    try {
      entries.push(JSON.parse(lines[i]));
    } catch {
      return { ok: false, count: lines.length, line: i + 1, error: 'not valid JSON' };
    }
  }
  return verifyEntries(entries);
}

module.exports = { AuditLog, verifyEntries, verifyFile, canonical, GENESIS };
