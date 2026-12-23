import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';

export const OPEN_CORE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = resolve(OPEN_CORE, '..');
/** true when the tests run inside the assessment application repository (export and parity checks). */
export const IN_APP_REPO = existsSync(resolve(REPO, 'src/data/threats/catalog.json'));
export const CLI = resolve(OPEN_CORE, 'bin/riskfant.mjs');
export const MCP = resolve(OPEN_CORE, 'bin/riskfant-mcp.mjs');

export function runCli(args, opts = {}) {
  const res = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd: opts.cwd || OPEN_CORE,
    input: opts.input,
  });
  return { code: res.status, stdout: res.stdout, stderr: res.stderr };
}

export const META = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
  'io.modelcontextprotocol/clientInfo': { name: 'riskfant-test', version: '0' },
};

/** Talk to the MCP server over real stdio: send lines, collect one response line per request. */
export async function mcpSession(lines, { expect, args = [] } = {}) {
  const child = spawn(process.execPath, [MCP, ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  for (const l of lines) child.stdin.write(`${typeof l === 'string' ? l : JSON.stringify(l)}\n`);
  child.stdin.end();
  const code = await new Promise((r) => child.on('close', r));
  const outLines = out.split('\n').filter(Boolean);
  if (expect !== undefined && outLines.length !== expect)
    throw new Error(`expected ${expect} lines, got ${outLines.length}: ${out}\n${err}`);
  return { code, responses: outLines.map((l) => JSON.parse(l)), raw: out, stderr: err };
}

export const req = (id, method, params = {}) => ({
  jsonrpc: '2.0',
  id,
  method,
  params: { ...params, _meta: META },
});
