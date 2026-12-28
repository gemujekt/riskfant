/**
 * Reading system descriptions (YAML or JSON) with line positions, so CI
 * reports (SARIF) can point at the line of a threat in the file.
 */
import { readFileSync } from 'node:fs';
import { LineCounter, parseDocument, isMap, isScalar, visit } from 'yaml';
import { message } from './messages.js';

export const MAX_SYSTEM_BYTES = 2 * 1024 * 1024;

/**
 * Error in the input file. message is English; id and params name the message in messages.js so
 * the command line can phrase it in the language of the user (inputErrorMessage).
 */
export class InputError extends Error {
  constructor(text, line, { id, params } = {}) {
    super(text);
    this.name = 'InputError';
    this.line = line;
    this.id = id;
    this.params = params;
  }
}

function inputError(id, params = {}, line) {
  return new InputError(message(id, 'en', params), line, { id, params });
}

/**
 * Parse text as YAML (JSON is valid YAML 1.2). Anchors with aliases, tags,
 * other YAML versions and duplicate keys are rejected; an empty document is
 * an input error of its own, so the message names the required fields instead
 * of a schema path. The result is plain data.
 * @returns {{data: unknown, lines: Map<string, number>}} lines maps a JSON
 *   pointer (/threats/T-009) to its 1-based line.
 */
export function parseSystemText(text) {
  if (Buffer.byteLength(text, 'utf8') > MAX_SYSTEM_BYTES) {
    throw inputError('file-too-large', { max: MAX_SYSTEM_BYTES });
  }
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, {
    lineCounter,
    // Checked below: the parser compares every key with every other one, so a file with many keys
    // would take minutes.
    uniqueKeys: false,
    prettyErrors: true,
    strict: true,
    maxAliasCount: 0,
    customTags: [],
  });
  // The parser only warns about a directive it does not know, for example %YAML 1.3.
  const e = doc.errors[0] ?? doc.warnings.find((w) => w.code === 'BAD_DIRECTIVE');
  if (e) {
    const line = e.linePos?.[0]?.line;
    const detail = e.message.split('\n')[0].replace(/ at line \d+, column \d+:?$/, '');
    throw inputError('yaml-syntax', { code: e.code, detail }, line);
  }
  const lineAt = (offset) => lineCounter.linePos(offset).line;
  // YAML 1.1 reads values differently, for example "no" as false.
  const { version } = doc.directives.yaml;
  if (version !== '1.2') throw inputError('yaml-version', { version }, lineAt(text.indexOf('%YAML')));
  // A tag can turn a section into a Map or a Set, whose content nobody checks, and the parser only
  // warns about an unknown one. This pass is on its own: a visitor per kind of node, as below, takes
  // precedence over a visitor for all nodes. The range of a node starts after its tag.
  visit(doc, (_, node) => {
    if (node?.tag) throw inputError('yaml-tag', {}, lineAt(text.lastIndexOf('!', node.range[0])));
  });
  // Aliases only fail in toJS (maxAliasCount: 0) and without a position; find the first one in the
  // syntax tree so the message names its line.
  let alias = null;
  let duplicate = null;
  visit(doc, {
    Alias(_, node) {
      alias = node;
      return visit.BREAK;
    },
    Map(_, node) {
      const seen = new Set();
      for (const { key } of node.items) {
        if (!isScalar(key)) continue;
        const name = String(key.value);
        if (seen.has(name)) {
          duplicate = key;
          return visit.BREAK;
        }
        seen.add(name);
      }
      return undefined;
    },
  });
  if (duplicate)
    throw inputError(
      'yaml-syntax',
      { code: 'DUPLICATE_KEY', detail: 'Map keys must be unique' },
      duplicate.range && lineCounter.linePos(duplicate.range[0]).line,
    );
  if (alias)
    throw inputError('yaml-alias', {}, alias.range && lineCounter.linePos(alias.range[0]).line);
  if (doc.contents === null) throw inputError('file-empty');
  let data;
  try {
    data = doc.toJS({ maxAliasCount: 0 });
  } catch (e) {
    // Safety net for alias forms the visitor does not reach.
    if (e instanceof ReferenceError) throw inputError('yaml-alias');
    throw e;
  }
  if (data === null || data === undefined) throw inputError('file-empty');
  const lines = new Map();
  const walk = (node, path) => {
    if (!isMap(node)) return;
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : null;
      if (key === null) continue;
      const p = `${path}/${key}`;
      if (pair.key.range) lines.set(p, lineCounter.linePos(pair.key.range[0]).line);
      walk(pair.value, p);
    }
  };
  walk(doc.contents, '');
  return { data, lines };
}

export function readSystemFile(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    throw inputError('file-unreadable', { path, reason: e.code || e.message });
  }
  return parseSystemText(text);
}

/** Closest line for a JSON pointer: the pointer itself or its nearest parent. */
export function lineFor(lines, pointer) {
  let p = pointer || '';
  while (p) {
    if (lines.has(p)) return lines.get(p);
    p = p.slice(0, p.lastIndexOf('/'));
  }
  return 1;
}
