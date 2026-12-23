import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mcpSession, req, META, OPEN_CORE } from './helpers.mjs';
import { compileSchema } from '../src/schema.js';
import { createServer, MAX_THREATS_PER_CALL, MAX_THREATS_RESULT_BYTES } from '../src/mcp/server.js';

const SERVER_INFO_KEY = 'io.modelcontextprotocol/serverInfo';
const call = (id, name, args) => req(id, 'tools/call', { name, arguments: args });
const byIdOf = (responses, id) => responses.find((r) => r.id === id);

test('server/discover answers per revision 2026-07-28', async () => {
  const { responses, stderr, raw } = await mcpSession([req(1, 'server/discover')], { expect: 1 });
  const r = responses[0];
  assert.equal(r.jsonrpc, '2.0');
  assert.equal(r.id, 1);
  assert.equal(r.result.resultType, 'complete');
  assert.deepEqual(r.result.supportedVersions, ['2026-07-28']);
  assert.deepEqual(r.result.capabilities, { tools: {}, resources: {} });
  assert.equal(r.result._meta[SERVER_INFO_KEY].name, 'riskfant');
  assert.equal(typeof r.result.instructions, 'string');
  assert.ok(Number.isInteger(r.result.ttlMs) && r.result.ttlMs >= 0);
  assert.equal(r.result.cacheScope, 'public');
  assert.match(stderr, /riskfant-mcp/, 'diagnostics go to stderr');
  assert.ok(
    raw
      .split('\n')
      .filter(Boolean)
      .every((l) => JSON.parse(l).jsonrpc === '2.0'),
    'stdout carries MCP messages only',
  );
});

test('tools/list: read-only annotations, schemas, deterministic order, caching fields', async () => {
  const { responses } = await mcpSession([req(1, 'tools/list'), req(2, 'tools/list')], {
    expect: 2,
  });
  const [a, b] = responses;
  assert.deepEqual(a.result.tools, b.result.tools);
  assert.equal(a.result.resultType, 'complete');
  assert.equal(a.result.cacheScope, 'public');
  assert.ok(a.result.ttlMs > 0);
  const names = a.result.tools.map((t) => t.name);
  assert.deepEqual(names, [
    'search_threats',
    'get_threat',
    'get_threats',
    'list_profile_options',
    'recommend_threats',
    'system_template',
    'assess_system',
    'build_proposal_file',
  ]);
  for (const t of a.result.tools) {
    assert.match(t.name, /^[A-Za-z0-9_.-]{1,128}$/);
    assert.equal(t.inputSchema.type, 'object');
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.annotations.destructiveHint, false);
    assert.equal(t.annotations.openWorldHint, false);
    compileSchema(t.inputSchema);
    compileSchema(t.outputSchema);
  }
});

test('every tool returns structured content that conforms to its output schema', async () => {
  const yaml = readFileSync(
    resolve(OPEN_CORE, 'examples/kundenservice-assistent/riskfant.yaml'),
    'utf8',
  );
  const calls = [
    call(1, 'search_threats', { query: 'prompt', lang: 'en' }),
    call(2, 'get_threat', { id: 'T-010' }),
    call(3, 'list_profile_options', {}),
    call(4, 'recommend_threats', { profile: { arch: ['rag'], users: ['customersPublic'] } }),
    call(5, 'system_template', { profile: { arch: ['rag'] }, id: 'demo', name: 'Demo' }),
    call(6, 'assess_system', { systemYaml: yaml }),
    req(7, 'tools/list'),
    call(8, 'get_threats', { threatIds: ['T-009', 'T-010'] }),
  ];
  const { responses } = await mcpSession(calls, { expect: calls.length });
  const tools = responses.find((r) => r.id === 7).result.tools;
  for (const r of responses.filter((x) => x.id !== 7)) {
    assert.equal(r.result.isError, false, JSON.stringify(r.result.content));
    assert.equal(r.result.resultType, 'complete');
    assert.equal(r.result.content[0].type, 'text');
    const tool = tools.find((t) => t.name === calls.find((c) => c.id === r.id).params.name);
    assert.deepEqual(
      compileSchema(tool.outputSchema)(r.result.structuredContent).errors,
      [],
      tool.name,
    );
  }
  const assessResult = responses.find((r) => r.id === 6).result.structuredContent;
  assert.equal(assessResult.status, 'failed');
  assert.equal(assessResult.exitCode, 1);
  assert.match(responses.find((r) => r.id === 5).result.structuredContent.yaml, /^riskfant: 1$/m);
});

test('assess_system via MCP equals the CLI result for the same file', async () => {
  const { assess, loadCatalog, parseSystemText } = await import('../src/index.js');
  const yaml = readFileSync(
    resolve(OPEN_CORE, 'examples/hr-wissensassistent/riskfant.yaml'),
    'utf8',
  );
  const { responses } = await mcpSession(
    [call(1, 'assess_system', { systemYaml: yaml, date: '2026-12-01' })],
    { expect: 1 },
  );
  const direct = assess(loadCatalog(), parseSystemText(yaml).data, { date: '2026-12-01' });
  assert.deepEqual(responses[0].result.structuredContent, JSON.parse(JSON.stringify(direct)));
});

test('resources: list, templates, read, not found', async () => {
  const { responses } = await mcpSession(
    [
      req(1, 'resources/list'),
      req(2, 'resources/templates/list'),
      req(3, 'resources/read', { uri: 'riskfant://catalog' }),
      req(4, 'resources/read', { uri: 'riskfant://threats/T-009' }),
      req(5, 'resources/read', { uri: 'riskfant://schema/system' }),
      req(6, 'resources/read', { uri: 'file:///etc/passwd' }),
      req(7, 'resources/read', { uri: 'riskfant://threats/../catalog' }),
      req(8, 'resources/read', { uri: 'riskfant://legal-status' }),
      call(9, 'get_threat', { id: 'T-001', lang: 'en' }),
    ],
    { expect: 9 },
  );
  const legal = JSON.parse(byIdOf(responses, 8).result.contents[0].text);
  assert.equal(legal.euAiAct.instruments[1].entryIntoForce, '2026-07-27');
  const detail = byIdOf(responses, 9).result.structuredContent;
  assert.ok(
    detail.legalApplicability.some(
      (a) => a.framework === 'euAiAct' && /^Only where/.test(a.appliesWhen),
    ),
  );
  assert.ok(byIdOf(responses, 1).result.resources.some((r) => r.uri === 'riskfant://legal-status'));
  const byId = Object.fromEntries(responses.map((r) => [r.id, r]));
  assert.ok(byId[1].result.resources.some((r) => r.uri === 'riskfant://catalog'));
  assert.equal(byId[1].result.cacheScope, 'public');
  assert.equal(byId[2].result.resourceTemplates[0].uriTemplate, 'riskfant://threats/{id}');
  const catalog = JSON.parse(byId[3].result.contents[0].text);
  assert.equal(catalog.format, 'riskfant-catalog');
  assert.ok(Number.isInteger(byId[3].result.ttlMs));
  assert.equal(JSON.parse(byId[4].result.contents[0].text).id, 'T-009');
  assert.equal(JSON.parse(byId[5].result.contents[0].text).$id, 'urn:riskfant:schema:system:1');
  for (const id of [6, 7]) {
    assert.equal(byId[id].error.code, -32602);
    assert.equal(byId[id].error.message, 'Resource not found');
    assert.ok(byId[id].error.data.uri);
  }
});

test('protocol errors: _meta, versions, initialize, methods, tools, batches, parsing', async () => {
  const lines = [
    { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: { _meta: { ...META, 'io.modelcontextprotocol/protocolVersion': '2025-11-25' } },
    },
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'old', version: '1' },
      },
    },
    req(4, 'prompts/list'),
    call(5, 'delete_everything', {}),
    call(6, 'get_threat', { id: 'not-an-id' }),
    call(7, 'assess_system', { systemYaml: 'riskfant: 1', system: {} }),
    [req(8, 'tools/list')],
    '{not json',
    { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1 } },
    { jsonrpc: '2.0', id: null, method: 'tools/list' },
    req(9, 'tools/list', { cursor: 'abc' }),
    {
      jsonrpc: '2.0',
      id: 10,
      method: 'tools/list',
      params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } },
    },
  ];
  const { responses, code } = await mcpSession(lines, { expect: 12 });
  assert.equal(code, 0, 'server exits cleanly when stdin closes');
  const byId = (id) => responses.find((r) => r.id === id);
  assert.equal(byId(1).error.code, -32602);
  assert.equal(byId(2).error.code, -32022);
  assert.deepEqual(byId(2).error.data, { supported: ['2026-07-28'], requested: '2025-11-25' });
  assert.equal(
    byId(3).result.protocolVersion,
    '2025-11-25',
    'initialize opens a session',
  );
  assert.equal(byId(4).error.code, -32601);
  assert.equal(byId(5).error.code, -32602);
  assert.equal(byId(6).result.isError, true, 'argument validation is a tool execution error');
  assert.equal(byId(7).result.isError, true);
  const nullIds = responses
    .filter((r) => r.id === null)
    .map((r) => r.error.code)
    .sort();
  assert.deepEqual(nullIds, [-32700, -32600, -32600].sort());
  assert.equal(byId(9).error.code, -32602);
  assert.equal(byId(10).error.code, -32602, 'client capabilities are required');
});

test('rate limit turns excess tool calls into tool errors', () => {
  const server = createServer({ rateLimit: { perSecond: 0.0001, burst: 2 } });
  const results = [1, 2, 3].map((id) => server.handle(call(id, 'list_profile_options', {})).result);
  assert.deepEqual(
    results.map((r) => r.isError),
    [false, false, true],
  );
});

test('oversized messages are refused without parsing', () => {
  const server = createServer();
  const line = JSON.stringify(call(1, 'search_threats', { query: 'x'.repeat(5 * 1024 * 1024) }));
  assert.equal(JSON.parse(server.handleLine(line)).error.code, -32600);
});

test('compatibility: initialize (2025-11-25) opens a session, --modern-only refuses it', async () => {
  const init = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'old', version: '1' },
    },
  };
  const session = await mcpSession(
    [
      { jsonrpc: '2.0', id: 0, method: 'tools/list' },
      init,
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      { jsonrpc: '2.0', id: 3, method: 'ping' },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'get_threat', arguments: { id: 'T-009' } },
      },
    ],
    { expect: 5 },
  );
  const byId = (id) => session.responses.find((r) => r.id === id);
  assert.equal(byId(0).error.code, -32602, 'without initialize every request needs _meta');
  assert.equal(byId(1).result.protocolVersion, '2025-11-25');
  assert.equal(byId(1).result.serverInfo.name, 'riskfant');
  assert.equal(byId(2).result.tools.length, 8);
  assert.deepEqual(byId(3).result, {});
  assert.equal(byId(4).result.structuredContent.id, 'T-009');

  const modern = await mcpSession([init, req(2, 'ping')], { expect: 2, args: ['--modern-only'] });
  assert.equal(modern.responses[0].error.code, -32022);
  assert.deepEqual(modern.responses[0].error.data, {
    supported: ['2026-07-28'],
    requested: '2025-11-25',
  });
  assert.match(modern.responses[0].error.message, /2026-07-28/);
  assert.equal(modern.responses[1].error.code, -32601, 'ping was removed in 2026-07-28');
});

// ── several threats in one call ──
const direct = (server, id, name, args) =>
  server.handle({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args, _meta: META },
  }).result;

test('get_threats: short form with mitigation id, type and label, in the order asked', () => {
  const server = createServer();
  const r = direct(server, 1, 'get_threats', { threatIds: ['T-010', 'T-009', 'T-010'] });
  assert.equal(r.isError, false, JSON.stringify(r.content));
  const out = r.structuredContent;
  assert.equal(out.detail, 'mitigations');
  assert.equal(out.count, 2, 'a repeated id is answered once');
  assert.deepEqual(
    out.threats.map((t) => t.id),
    ['T-010', 'T-009'],
  );
  for (const t of out.threats) {
    assert.deepEqual(Object.keys(t), ['id', 'name', 'mitigations']);
    assert.ok(t.mitigations.length > 0);
    for (const m of t.mitigations) {
      assert.deepEqual(Object.keys(m), ['id', 'type', 'label']);
      assert.match(m.id, new RegExp(`^${t.id}\\.mit\\.[0-9]+$`));
      assert.ok(['preventive', 'detective', 'reactive'].includes(m.type));
      assert.ok(m.label.length > 0);
    }
  }
  const source = server.catalog.threats.get('T-009');
  assert.deepEqual(
    out.threats[1].mitigations.map((m) => m.id),
    source.mitigations.filter((m) => m.status === 'active').map((m) => m.id),
    'active mitigations only',
  );
  const en = direct(server, 2, 'get_threats', { threatIds: ['T-009'], lang: 'en' });
  assert.equal(en.structuredContent.threats[0].name, source.name.en);
});

test('get_threats: the short form is much smaller than the single entries', () => {
  const server = createServer();
  const ids = [...server.catalog.threats.values()]
    .filter((t) => t.status === 'active')
    .map((t) => t.id);
  const short = direct(server, 1, 'get_threats', { threatIds: ids });
  assert.equal(short.isError, false, 'the whole catalogue fits one call');
  assert.equal(short.structuredContent.count, ids.length);
  const full = ids
    .slice(0, 10)
    .map((id) => JSON.stringify(direct(server, 2, 'get_threat', { id }).structuredContent).length)
    .reduce((a, b) => a + b, 0);
  const shortTen = JSON.stringify(
    direct(server, 3, 'get_threats', { threatIds: ids.slice(0, 10) }).structuredContent,
  ).length;
  assert.ok(shortTen * 3 < full, `${shortTen} against ${full}`);
});

test('get_threats: depth summary and full', () => {
  const server = createServer();
  const summary = direct(server, 1, 'get_threats', { threatIds: ['T-009'], detail: 'summary' });
  const s = summary.structuredContent.threats[0];
  assert.ok(s.summary && s.group && s.mitigations.length);
  assert.equal(s.description, undefined);
  const full = direct(server, 2, 'get_threats', { threatIds: ['T-009'], detail: 'full' });
  assert.deepEqual(
    full.structuredContent.threats[0],
    direct(server, 3, 'get_threat', { id: 'T-009' }).structuredContent,
  );
});

test('get_threats: unknown ids are named, too many ids and bad input are refused clearly', () => {
  const server = createServer();
  const unknown = direct(server, 1, 'get_threats', { threatIds: ['T-009', 'T-998', 'T-999'] });
  assert.equal(unknown.isError, true);
  assert.match(unknown.content[0].text, /T-998, T-999/);
  assert.doesNotMatch(unknown.content[0].text, /T-009/);
  assert.equal(unknown.structuredContent, undefined, 'nothing is returned in part');

  const many = Array.from({ length: 11 }, (_, i) => `T-${String(i + 1).padStart(3, '0')}`);
  const tooManyFull = direct(server, 2, 'get_threats', { threatIds: many, detail: 'full' });
  assert.equal(tooManyFull.isError, true);
  assert.match(tooManyFull.content[0].text, /11 given, at most 10 per call with detail "full"/);

  const max = MAX_THREATS_PER_CALL.mitigations;
  const over = Array.from({ length: max + 1 }, (_, i) => `T-${String(i + 1).padStart(3, '0')}`);
  const tooMany = direct(server, 3, 'get_threats', { threatIds: over });
  assert.equal(tooMany.isError, true);
  assert.match(tooMany.content[0].text, new RegExp(`${max + 1} given, at most ${max} per call`));

  for (const bad of [
    {},
    { threatIds: [] },
    { threatIds: ['T-009; rm -rf'] },
    { threatIds: 'T-009' },
    { threatIds: ['T-009'], detail: 'everything' },
    { threatIds: ['T-009'], extra: true },
    { threatIds: Array.from({ length: 1001 }, () => 'T-009') },
  ]) {
    const r = direct(server, 4, 'get_threats', bad);
    assert.equal(r.isError, true, JSON.stringify(bad).slice(0, 80));
    assert.match(r.content[0].text, /^Invalid arguments/);
  }
});

test('recommend_threats: mitigations only on request, same list as get_threats', () => {
  const server = createServer();
  const profile = { arch: ['llmApp'], users: ['employees'], roles: ['deployer'] };
  const plain = direct(server, 1, 'recommend_threats', { profile }).structuredContent;
  assert.ok(plain.levels.recommended.length > 0);
  assert.ok(plain.levels.recommended.every((t) => t.mitigations === undefined));
  const withMit = direct(server, 2, 'recommend_threats', {
    profile,
    includeMitigations: true,
  }).structuredContent;
  assert.deepEqual(
    withMit.levels.recommended.map(({ mitigations: _m, ...rest }) => rest),
    plain.levels.recommended,
  );
  const batch = direct(server, 3, 'get_threats', {
    threatIds: plain.levels.recommended.map((t) => t.id),
  }).structuredContent;
  assert.deepEqual(
    withMit.levels.recommended.map((t) => t.mitigations),
    batch.threats.map((t) => t.mitigations),
  );
  assert.deepEqual(withMit.levels.optional, plain.levels.optional);
});

test('answers with mitigations are bounded as they are sent, text and structured content together', () => {
  const server = createServer();
  const ids = [...server.catalog.threats.values()]
    .filter((t) => t.status === 'active')
    .map((t) => t.id);
  const sent = (r) => Buffer.byteLength(JSON.stringify(r), 'utf8');
  // The whole catalogue in the short form stays inside the limit, measured on the sent result.
  for (const detail of ['mitigations', 'summary']) {
    const r = direct(server, 1, 'get_threats', { threatIds: ids, detail });
    if (r.isError) assert.match(r.content[0].text, /too large \(\d+ bytes, limit 524288\)/);
    else assert.ok(sent(r) <= MAX_THREATS_RESULT_BYTES, `${detail}: ${sent(r)}`);
  }
  assert.equal(direct(server, 2, 'get_threats', { threatIds: ids }).isError, false);
  // The text part carries the same content once, without indentation.
  const one = direct(server, 3, 'get_threats', { threatIds: ['T-009'] });
  assert.deepEqual(JSON.parse(one.content[0].text), one.structuredContent);
  assert.ok(!one.content[0].text.includes('\n'));
  // recommend_threats with mitigations runs through the same limit.
  const profile = { arch: ['rag'], purpose: ['directInteraction'], roles: ['deployer'] };
  const rec = direct(server, 4, 'recommend_threats', { profile, includeMitigations: true });
  assert.equal(rec.isError, false);
  assert.ok(sent(rec) <= MAX_THREATS_RESULT_BYTES);
  assert.deepEqual(JSON.parse(rec.content[0].text), rec.structuredContent);
});

test('incidents come in the requested language in get_threat and get_threats', () => {
  const server = createServer();
  const source = server.catalog.threats.get('T-001');
  assert.ok(source.incidents?.length, 'T-001 documents incidents');
  for (const lang of ['de', 'en']) {
    const single = direct(server, 1, 'get_threat', { id: 'T-001', lang }).structuredContent;
    const full = direct(server, 2, 'get_threats', { threatIds: ['T-001'], detail: 'full', lang })
      .structuredContent.threats[0];
    for (const detail of [single, full]) {
      assert.deepEqual(
        detail.incidents.map((i) => i.what),
        source.incidents.map((i) => i.what[lang]),
        lang,
      );
      assert.deepEqual(
        detail.incidents.map((i) => i.url),
        source.incidents.map((i) => i.url),
      );
    }
  }
});
