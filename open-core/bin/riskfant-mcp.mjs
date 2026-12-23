#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { runStdioServer } from '../src/mcp/server.js';
import { TOOL_VERSION } from '../src/reporters.js';

const HELP = `riskfant-mcp ${TOOL_VERSION}: read-only MCP server on standard input and output

Usage
  riskfant-mcp [--catalog <path>] [--modern-only]
      --catalog <path>   use another catalogue file (same format)
      --modern-only      refuse clients that open the session with initialize
      --help, --version  print this text or the version

An MCP client starts the server and talks to it; there is nothing to type here.
`;

async function main() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        catalog: { type: 'string' },
        'modern-only': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    }));
  } catch (e) {
    process.stderr.write(`riskfant-mcp: ${e.message}\n\n${HELP}`);
    return 2;
  }
  if (values.help || values.version) {
    process.stdout.write(values.help ? HELP : `${TOOL_VERSION}\n`);
    return 0;
  }
  try {
    await runStdioServer({ catalogPath: values.catalog, sessions: !values['modern-only'] });
  } catch (e) {
    if (e?.name !== 'CatalogError') throw e;
    process.stderr.write(`riskfant-mcp: ${e.message}\n`);
    for (const x of e.errors.slice(0, 20)) process.stderr.write(`  ${x.path}: ${x.message}\n`);
    return 3;
  }
  return 0;
}

process.exitCode = await main();
