/**
 * riskfant MCP server, protocol revision 2026-07-28 (stateless, no initialize).
 *
 * Security model
 * - Read-only. No tool writes files, starts processes or opens network
 *   connections. The only file read is the catalogue chosen at start-up.
 * - Every request is checked on its own: JSON-RPC shape, the required _meta
 *   fields (protocol revision, client capabilities), the tool arguments
 *   against their input schema, size limits and a per-process rate limit.
 * - stdout carries MCP messages only; diagnostics go to stderr.
 * - Catalogue texts and assessment results are data. The server never
 *   follows instructions from inputs; it only computes.
 */
import {
  DEFAULT_CATALOG_PATH,
  loadCatalog,
  pick,
  recommend,
  searchThreats,
  threatDetail,
  threatMitigations,
  threatSummary,
  catalogSchema,
  PROFILE_AXES,
} from '../catalog.js';
import { assess, systemSchema } from '../assess.js';
import { compileSchema } from '../schema.js';
import { InputError, parseSystemText } from '../system-file.js';
import { toMarkdown, TOOL_VERSION } from '../reporters.js';
import { systemTemplate } from '../template.js';
import { reportSchema } from '../report-schema.js';
import { buildProposalFile, proposalsSchema } from '../proposals.js';

export const PROTOCOL_VERSION = '2026-07-28';
export const SUPPORTED_VERSIONS = Object.freeze([PROTOCOL_VERSION]);
/**
 * Compatibility with clients that open a connection with initialize
 * (revisions 2025-03-26 to 2025-11-25). The 2026-07-28 specification allows servers of both
 * generations: such a process then uses the initialize-based semantics. Disable with
 * sessions: false (CLI --modern-only); initialize is then refused with -32022.
 */
export const SESSION_VERSIONS = Object.freeze(['2025-11-25', '2025-06-18', '2025-03-26']);
export const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;
/**
 * get_threats: most threat ids per call, by depth. The short forms cover a whole catalogue in one
 * answer; full entries carry legal references and incidents and stay a handful per call.
 */
export const MAX_THREATS_PER_CALL = Object.freeze({ mitigations: 150, summary: 150, full: 10 });
/**
 * Upper bound of one answer that lists mitigations (get_threats, recommend_threats with
 * includeMitigations), measured on the tool result as it is sent: text and structured content
 * together. A larger answer is refused instead of cut.
 */
export const MAX_THREATS_RESULT_BYTES = 512 * 1024;
const META = {
  version: 'io.modelcontextprotocol/protocolVersion',
  caps: 'io.modelcontextprotocol/clientCapabilities',
  serverInfo: 'io.modelcontextprotocol/serverInfo',
};
const SERVER_INFO = Object.freeze({
  name: 'riskfant',
  title: 'riskfant threat catalogue and assessment',
  version: TOOL_VERSION,
});
const LIST_TTL_MS = 3600000;

const ERR = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603,
  unsupportedVersion: -32022,
};

const LANG = { type: 'string', enum: ['de', 'en'], description: 'Language of texts (default en).' };
const PROFILE = {
  type: 'object',
  additionalProperties: false,
  description: 'System profile: option ids per axis (see list_profile_options).',
  properties: Object.fromEntries(
    PROFILE_AXES.map((a) => [a, { type: 'array', items: { type: 'string' }, maxItems: 50 }]),
  ),
};
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const TOOLS = [
  {
    name: 'search_threats',
    title: 'Search the threat catalogue',
    description:
      'Searches active threats of the riskfant catalogue by text, group, lifecycle phase or framework reference (for example OWASP LLM01:2026 or MITRE AML.T0051). Returns id, name, group and summary.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', maxLength: 200 },
        group: { type: 'string', maxLength: 100 },
        phase: { type: 'string', maxLength: 100 },
        framework: { type: 'string', maxLength: 50 },
        reference: { type: 'string', maxLength: 100 },
        includeRetired: { type: 'boolean' },
        lang: LANG,
      },
    },
    outputSchema: {
      type: 'object',
      required: ['catalog', 'threats'],
      properties: { catalog: { type: 'object' }, threats: { type: 'array' } },
    },
  },
  {
    name: 'get_threat',
    title: 'Threat details',
    description:
      'Returns one threat with description, impact, mitigations (stable ids T-NNN.mit.N), framework references, legal applicability per clause (EU AI Act, GDPR, DORA, GPAI code of practice), relations, documented incidents, licence and provenance.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string', pattern: '^T-[0-9]{3,}$' }, lang: LANG },
    },
    outputSchema: {
      type: 'object',
      required: ['id', 'name', 'mitigations'],
      properties: { id: { type: 'string' } },
    },
  },
  {
    name: 'get_threats',
    title: 'Several threats in one call',
    description:
      'Returns several threats in one call. detail "mitigations" (default) gives id, name and the active mitigations with id (T-NNN.mit.N), type and label, which is what a proposal needs; "summary" adds group, phase and summary; "full" gives the entries of get_threat for at most 10 ids. Unknown ids are named and nothing is returned.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['threatIds'],
      properties: {
        threatIds: {
          type: 'array',
          minItems: 1,
          maxItems: 1000,
          items: { type: 'string', pattern: '^T-[0-9]{3,}$' },
          description: 'Threat ids, e.g. the recommended ones of recommend_threats.',
        },
        detail: { type: 'string', enum: ['mitigations', 'summary', 'full'] },
        lang: LANG,
      },
    },
    outputSchema: {
      type: 'object',
      required: ['catalog', 'detail', 'count', 'threats'],
      properties: {
        catalog: { type: 'object' },
        detail: { type: 'string', enum: ['mitigations', 'summary', 'full'] },
        count: { type: 'integer' },
        threats: { type: 'array' },
      },
    },
  },
  {
    name: 'list_profile_options',
    title: 'System profile options',
    description:
      'Lists the questions of the system profile (architecture, purpose, users, roles, phase) with the option ids accepted by recommend_threats, assess_system and system_template.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { lang: LANG } },
    outputSchema: { type: 'object', required: ['axes'], properties: { axes: { type: 'object' } } },
  },
  {
    name: 'recommend_threats',
    title: 'Recommend threats for a system profile',
    description:
      'Derives which catalogue threats are recommended, optional or not relevant for a system profile, with the profile answers that caused each recommendation. With includeMitigations each recommended threat also carries its active mitigations (id, type, label) for the mitigation status of a proposal.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['profile'],
      properties: {
        profile: PROFILE,
        includeMitigations: {
          type: 'boolean',
          description: 'Add the mitigations of every recommended threat (default false).',
        },
        lang: LANG,
      },
    },
    outputSchema: {
      type: 'object',
      required: ['levels'],
      properties: { levels: { type: 'object' } },
    },
  },
  {
    name: 'system_template',
    title: 'Skeleton of a system description',
    description:
      'Returns a riskfant.yaml skeleton for a profile. Recommended threats appear as commented blocks; nothing is pre-assessed. The server does not write files; save the text in the repository yourself.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['profile'],
      properties: {
        id: { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]{0,99}$' },
        name: { type: 'string', maxLength: 200 },
        profile: PROFILE,
        lang: LANG,
      },
    },
    outputSchema: {
      type: 'object',
      required: ['yaml', 'recommended'],
      properties: { yaml: { type: 'string' }, recommended: { type: 'integer' } },
    },
  },
  {
    name: 'assess_system',
    title: 'Assess a system description',
    description:
      'Assesses a system description (riskfant.yaml content as text, or the same structure as an object) against the catalogue and a threshold, exactly like the CLI in CI. Returns status passed/failed/invalid, findings and per-threat scores. Pure computation, nothing is stored.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        systemYaml: {
          type: 'string',
          maxLength: 2000000,
          description: 'Content of riskfant.yaml or riskfant.json.',
        },
        system: {
          type: 'object',
          description: 'Parsed system description (alternative to systemYaml).',
        },
        failOn: { type: 'string', enum: ['low', 'medium', 'high', 'critical', 'none'] },
        maxScore: { type: 'integer', minimum: 0, maximum: 11 },
        unassessed: { type: 'string', enum: ['fail', 'warn', 'ignore'] },
        date: {
          type: 'string',
          pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',
          format: 'date',
          description: 'Evaluation date for risk acceptances, YYYY-MM-DD (default today).',
        },
        lang: LANG,
      },
    },
    outputSchema: {
      type: 'object',
      required: ['format', 'status', 'exitCode', 'findings'],
      properties: { status: { type: 'string', enum: ['passed', 'failed', 'invalid'] } },
    },
  },
  {
    name: 'build_proposal_file',
    title: 'Pack assessment proposals for the assessment application',
    description:
      'Checks assessment proposals that you drafted (one per threat, each with justification and evidence) against the catalogue and returns them as a riskfant-proposals file (schema riskfant://schema/proposals). A person opens the file in the riskfant application and adopts, edits or discards each proposal; until then nothing counts as assessed. Leave likelihood or exploitability out when you do not know them. The server does not write files; save the returned text yourself.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['generator', 'system', 'profile', 'proposals'],
      properties: {
        generator: {
          type: 'string',
          maxLength: 200,
          description: 'Your agent and model name, free text.',
        },
        system: {
          type: 'object',
          description:
            'id (lowercase, a-z0-9._-), name, optional description, owner, language (de|en).',
        },
        profile: PROFILE,
        protectionNeed: { type: 'integer', minimum: 0, maximum: 3 },
        proposals: {
          type: 'array',
          maxItems: 500,
          description:
            'Per threat: threatId, relevant, protectionNeed?, inherent{likelihood?,exploitability?}, residual{likelihood?,exploitability?} (remaining risk with the mitigations that are in place; planned ones count only once implemented), justification, mitigations{"T-NNN.mit.N": implemented|planned|open|not-applicable}, evidence (at least one; {path, lines?, note} for a repository location, {kind: "document", source, locator?, note}, {kind: "person", source, date?, note} or {kind: "assumption", note}), confidence low|medium|high.',
          items: { type: 'object' },
        },
      },
    },
    outputSchema: {
      type: 'object',
      required: ['ok', 'text', 'fileName', 'count', 'warnings'],
      properties: {
        ok: { type: 'boolean' },
        text: { type: 'string' },
        fileName: { type: 'string' },
        count: { type: 'integer' },
        warnings: { type: 'array' },
      },
    },
  },
].map((t) => ({ ...t, annotations: { title: t.title, ...READ_ONLY } }));

const TOOL_VALIDATORS = new Map(TOOLS.map((t) => [t.name, compileSchema(t.inputSchema)]));

const STATIC_RESOURCES = [
  {
    uri: 'riskfant://catalog',
    name: 'catalog',
    title: 'riskfant threat catalogue',
    description: 'Complete catalogue in the open riskfant format (JSON).',
    mimeType: 'application/json',
  },
  {
    uri: 'riskfant://schema/catalog',
    name: 'catalog-schema',
    title: 'Catalogue JSON Schema',
    description: 'JSON Schema (2020-12) of the catalogue format.',
    mimeType: 'application/schema+json',
  },
  {
    uri: 'riskfant://schema/system',
    name: 'system-schema',
    title: 'System description JSON Schema',
    description: 'JSON Schema of riskfant.yaml / riskfant.json.',
    mimeType: 'application/schema+json',
  },
  {
    uri: 'riskfant://schema/report',
    name: 'report-schema',
    title: 'Assessment report JSON Schema',
    description: 'JSON Schema of the machine-readable assessment report.',
    mimeType: 'application/schema+json',
  },
  {
    uri: 'riskfant://schema/proposals',
    name: 'proposals-schema',
    title: 'Assessment proposals JSON Schema',
    description: 'JSON Schema of the riskfant-proposals file written by build_proposal_file.',
    mimeType: 'application/schema+json',
  },
  {
    uri: 'riskfant://legal-status',
    name: 'legal-status',
    title: 'Legal status of the catalogue',
    description:
      'EU AI Act legal status the catalogue reflects: Regulation (EU) 2024/1689 and amending acts with publication, entry into force and application dates.',
    mimeType: 'application/json',
  },
];
const TEMPLATES = [
  {
    uriTemplate: 'riskfant://threats/{id}',
    name: 'threat',
    title: 'Catalogue entry',
    description: 'One catalogue entry (bilingual, with licence and provenance), id like T-009.',
    mimeType: 'application/json',
  },
];

const INSTRUCTIONS = [
  'riskfant provides an AI threat catalogue and a deterministic threat assessment.',
  'All tools are read-only and work offline. Typical flow: list_profile_options, recommend_threats for the system,',
  'system_template to start a riskfant.yaml in the repository, then assess_system to check it before committing.',
  'Scores: likelihood 0-4 + exploitability 0-4 + protection need 0-3; bands low <=5, medium <=8, high <=10, critical 11.',
  'The residual risk is what remains with the mitigations actually in place; planned mitigations count only once they are implemented.',
  'Do not invent assessment values; ask the responsible people when likelihood or exploitability are unknown.',
  'To hand proposals to an assessor, draft one proposal per threat with justification and evidence and call build_proposal_file.',
  'Evidence is a repository location, a document, a statement of a person or an assumption; mark what nothing confirms as an assumption instead of presenting it as a fact.',
  'get_threats returns the mitigation ids of several threats in one call.',
  'The riskfant application then asks a person to adopt, edit or discard each proposal.',
].join(' ');

class RpcError extends Error {
  constructor(code, message, data) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

function createRateLimiter(perSecond, burst) {
  let tokens = burst;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

/**
 * Create the request handler. `handle` takes one parsed JSON-RPC message and
 * returns the response object, or null for notifications.
 */
export function createServer({
  catalogPath,
  rateLimit = { perSecond: 20, burst: 40 },
  sessions = true,
} = {}) {
  let sessionVersion = null;
  const idx = loadCatalog(catalogPath || DEFAULT_CATALOG_PATH);
  const allow = createRateLimiter(rateLimit.perSecond, rateLimit.burst);
  const catalogText = JSON.stringify(idx.data);
  const catalogInfo = {
    id: idx.data.catalog.id,
    version: idx.data.catalog.version,
    license: idx.data.catalog.license,
    sha256: idx.sha256,
  };

  const complete = (result) => ({
    resultType: 'complete',
    ...result,
    _meta: { [META.serverInfo]: SERVER_INFO },
  });
  const cacheable = (result) => complete({ ...result, ttlMs: LIST_TTL_MS, cacheScope: 'public' });
  const toolResult = (data, text) =>
    complete({
      content: [{ type: 'text', text: text ?? JSON.stringify(data, null, 2) }],
      structuredContent: data,
      isError: false,
    });
  const toolError = (text) => complete({ content: [{ type: 'text', text }], isError: true });
  /**
   * Answer with a size limit. The text repeats the structured content, so it is written without
   * indentation here, and the limit counts the whole result as it leaves the server.
   */
  const boundedToolResult = (data, advice) => {
    const result = toolResult(data, JSON.stringify(data));
    // Counted on the result as it is written to the line, escaped text included.
    const bytes = Buffer.byteLength(JSON.stringify(result), 'utf8');
    if (bytes > MAX_THREATS_RESULT_BYTES)
      return toolError(
        `The answer would be too large (${bytes} bytes, limit ${MAX_THREATS_RESULT_BYTES}). ${advice}`,
      );
    return result;
  };

  function checkMeta(params) {
    const meta = params?._meta;
    // Initialize-based semantics: version and capabilities were negotiated once.
    if (sessionVersion && !meta?.[META.version]) return;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
      throw new RpcError(
        ERR.invalidParams,
        `Missing params._meta with "${META.version}" and "${META.caps}"`,
      );
    }
    const version = meta[META.version];
    if (typeof version !== 'string' || !version)
      throw new RpcError(ERR.invalidParams, `Missing required _meta field "${META.version}"`);
    if (!SUPPORTED_VERSIONS.includes(version)) {
      throw new RpcError(ERR.unsupportedVersion, 'Unsupported protocol version', {
        supported: [...SUPPORTED_VERSIONS],
        requested: version,
      });
    }
    const caps = meta[META.caps];
    if (!caps || typeof caps !== 'object' || Array.isArray(caps))
      throw new RpcError(ERR.invalidParams, `Missing required _meta field "${META.caps}"`);
  }

  function noCursor(params) {
    if (params && params.cursor !== undefined)
      throw new RpcError(ERR.invalidParams, 'Invalid cursor');
  }

  function profileOptions(lang) {
    return {
      rulesVersion: idx.data.profile.rulesVersion,
      axes: Object.fromEntries(
        PROFILE_AXES.map((axis) => [
          axis,
          idx.data.profile.axes[axis].map((o) => ({
            id: o.id,
            label: pick(o.label, lang),
            ...(o.description ? { description: pick(o.description, lang) } : {}),
            ...(o.implies ? { implies: o.implies } : {}),
          })),
        ]),
      ),
    };
  }

  function callTool(name, args) {
    const lang = args.lang || 'en';
    switch (name) {
      case 'search_threats': {
        const threats = searchThreats(idx, args).map((t) => threatSummary(idx, t, lang));
        return toolResult({ catalog: catalogInfo, count: threats.length, threats });
      }
      case 'get_threat': {
        const t = idx.threats.get(args.id);
        if (!t)
          return toolError(`Unknown threat ${args.id}. Use search_threats to find valid ids.`);
        return toolResult(threatDetail(idx, t, lang));
      }
      case 'get_threats': {
        const detail = args.detail || 'mitigations';
        const ids = [...new Set(args.threatIds)];
        const max = MAX_THREATS_PER_CALL[detail];
        if (ids.length > max)
          return toolError(
            `Too many threat ids: ${ids.length} given, at most ${max} per call with detail "${detail}". Split the call${detail === 'full' ? ' or use detail "mitigations"' : ''}.`,
          );
        const unknown = ids.filter((id) => !idx.threats.has(id));
        if (unknown.length)
          return toolError(
            `Unknown threat id(s): ${unknown.join(', ')}. Nothing was returned; use search_threats to find valid ids.`,
          );
        const threats = ids.map((id) => {
          const t = idx.threats.get(id);
          if (detail === 'full') return threatDetail(idx, t, lang);
          const mitigations = threatMitigations(t, lang);
          if (detail === 'summary') return { ...threatSummary(idx, t, lang), mitigations };
          return {
            id,
            name: pick(t.name, lang),
            ...(t.status !== 'active' ? { status: t.status } : {}),
            mitigations,
          };
        });
        return boundedToolResult(
          { catalog: catalogInfo, detail, count: threats.length, threats },
          'Ask for fewer threat ids per call.',
        );
      }
      case 'list_profile_options':
        return toolResult(profileOptions(lang));
      case 'recommend_threats': {
        const rec = recommend(idx, args.profile);
        if (rec.unknown.length)
          return toolError(
            `Unknown profile option(s): ${rec.unknown.join(', ')}. Use list_profile_options.`,
          );
        const named = (ids) =>
          ids.map((id) => ({
            id,
            name: pick(idx.threats.get(id).name, lang),
            reasons: rec.details[id].reasons,
            higherSeverity: rec.details[id].higherSeverity,
            ...(args.includeMitigations
              ? { mitigations: threatMitigations(idx.threats.get(id), lang) }
              : {}),
          }));
        const data = {
          catalog: catalogInfo,
          profile: rec.profile,
          answered: rec.answered,
          levels: {
            recommended: named(rec.levels.recommended),
            optional: rec.levels.optional,
            notRelevant: rec.levels.notRelevant,
          },
        };
        return args.includeMitigations
          ? boundedToolResult(
              data,
              'Call recommend_threats without includeMitigations and get the mitigations with get_threats in several calls.',
            )
          : toolResult(data);
      }
      case 'system_template': {
        const rec = recommend(idx, args.profile);
        if (rec.unknown.length)
          return toolError(
            `Unknown profile option(s): ${rec.unknown.join(', ')}. Use list_profile_options.`,
          );
        const yaml = systemTemplate(idx, {
          id: args.id,
          name: args.name,
          profile: args.profile,
          lang,
        });
        return toolResult({ yaml, recommended: rec.levels.recommended.length }, yaml);
      }
      case 'assess_system': {
        const hasYaml = typeof args.systemYaml === 'string';
        const hasObj = args.system !== undefined;
        if (hasYaml === hasObj) return toolError('Pass exactly one of systemYaml or system.');
        let system = args.system;
        if (hasYaml) {
          try {
            system = parseSystemText(args.systemYaml).data;
          } catch (e) {
            if (e instanceof InputError)
              return toolError(
                `System description cannot be parsed: ${e.message}${e.line ? ` (line ${e.line})` : ''}`,
              );
            throw e;
          }
        }
        const report = assess(idx, system, {
          lang: args.lang,
          date: args.date,
          policy: { failOn: args.failOn, maxScore: args.maxScore, unassessed: args.unassessed },
        });
        return toolResult(report, toMarkdown(report, idx));
      }
      case 'build_proposal_file': {
        const built = buildProposalFile(idx, args);
        if (!built.ok)
          return toolError(
            `Proposals refused:\n${built.errors.map((e) => `- ${e.path ? `${e.path}: ` : ''}${e.message}`).join('\n')}`,
          );
        const text = JSON.stringify(built.file, null, 2);
        return toolResult(
          {
            ok: true,
            text,
            fileName: built.fileName,
            count: built.count,
            warnings: built.warnings,
          },
          `${built.fileName} (${built.count} proposals${built.warnings.length ? `, ${built.warnings.length} warnings` : ''})\n\n${text}`,
        );
      }
      default:
        throw new RpcError(ERR.invalidParams, `Unknown tool: ${name}`);
    }
  }

  function readResource(uri) {
    if (uri === 'riskfant://catalog')
      return { uri, mimeType: 'application/json', text: catalogText };
    if (uri === 'riskfant://schema/catalog')
      return { uri, mimeType: 'application/schema+json', text: JSON.stringify(catalogSchema()) };
    if (uri === 'riskfant://schema/system')
      return { uri, mimeType: 'application/schema+json', text: JSON.stringify(systemSchema()) };
    if (uri === 'riskfant://schema/report')
      return { uri, mimeType: 'application/schema+json', text: JSON.stringify(reportSchema()) };
    if (uri === 'riskfant://schema/proposals')
      return { uri, mimeType: 'application/schema+json', text: JSON.stringify(proposalsSchema()) };
    if (uri === 'riskfant://legal-status')
      return {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(idx.data.catalog.legalStatus ?? null),
      };
    const m = /^riskfant:\/\/threats\/(T-[0-9]{3,})$/.exec(uri);
    if (m && idx.threats.has(m[1]))
      return { uri, mimeType: 'application/json', text: JSON.stringify(idx.threats.get(m[1])) };
    throw new RpcError(ERR.invalidParams, 'Resource not found', { uri });
  }

  function dispatch(method, params) {
    switch (method) {
      case 'server/discover':
        checkMeta(params);
        return complete({
          supportedVersions: [...SUPPORTED_VERSIONS],
          capabilities: { tools: {}, resources: {} },
          instructions: INSTRUCTIONS,
          ttlMs: LIST_TTL_MS,
          cacheScope: 'public',
        });
      case 'tools/list':
        checkMeta(params);
        noCursor(params);
        return cacheable({ tools: TOOLS });
      case 'tools/call': {
        checkMeta(params);
        if (typeof params.name !== 'string')
          throw new RpcError(ERR.invalidParams, 'params.name must be a string');
        if (!TOOL_VALIDATORS.has(params.name))
          throw new RpcError(ERR.invalidParams, `Unknown tool: ${params.name}`);
        const args = params.arguments ?? {};
        if (!args || typeof args !== 'object' || Array.isArray(args))
          throw new RpcError(ERR.invalidParams, 'params.arguments must be an object');
        if (!allow()) return toolError('Rate limit reached; retry in a moment.');
        const check = TOOL_VALIDATORS.get(params.name)(args);
        if (!check.valid)
          return toolError(
            `Invalid arguments: ${check.errors.map((e) => `${e.path} ${e.message}`).join('; ')}`,
          );
        return callTool(params.name, args);
      }
      case 'resources/list':
        checkMeta(params);
        noCursor(params);
        return cacheable({ resources: STATIC_RESOURCES });
      case 'resources/templates/list':
        checkMeta(params);
        noCursor(params);
        return cacheable({ resourceTemplates: TEMPLATES });
      case 'resources/read':
        checkMeta(params);
        if (typeof params.uri !== 'string' || params.uri.length > 500)
          throw new RpcError(ERR.invalidParams, 'params.uri must be a string');
        return cacheable({ contents: [readResource(params.uri)] });
      case 'initialize': {
        const requested = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '';
        if (!sessions) {
          throw new RpcError(
            ERR.unsupportedVersion,
            `This server implements only MCP revision ${PROTOCOL_VERSION} (stateless, use server/discover); initialize is not supported`,
            { supported: [...SUPPORTED_VERSIONS], requested },
          );
        }
        sessionVersion = SESSION_VERSIONS.includes(requested) ? requested : SESSION_VERSIONS[0];
        return {
          protocolVersion: sessionVersion,
          capabilities: { tools: {}, resources: {} },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        };
      }
      case 'ping':
        if (!sessionVersion) throw new RpcError(ERR.methodNotFound, 'Method not found: ping');
        return {};
      default:
        throw new RpcError(ERR.methodNotFound, `Method not found: ${method}`);
    }
  }

  function handle(msg) {
    if (Array.isArray(msg))
      return errorResponse(null, ERR.invalidRequest, 'Batch requests are not supported');
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0')
      return errorResponse(msg?.id ?? null, ERR.invalidRequest, 'Invalid JSON-RPC 2.0 message');
    const isRequest = Object.hasOwn(msg, 'id');
    if (!isRequest) return null; // notifications (e.g. notifications/cancelled): nothing to do, all work is synchronous
    if (msg.id === null || !['string', 'number'].includes(typeof msg.id))
      return errorResponse(null, ERR.invalidRequest, 'Request id must be a string or number');
    if (typeof msg.method !== 'string')
      return errorResponse(msg.id, ERR.invalidRequest, 'Missing method');
    if (
      msg.params !== undefined &&
      (typeof msg.params !== 'object' || msg.params === null || Array.isArray(msg.params))
    ) {
      return errorResponse(msg.id, ERR.invalidParams, 'params must be an object');
    }
    try {
      return { jsonrpc: '2.0', id: msg.id, result: dispatch(msg.method, msg.params || {}) };
    } catch (e) {
      if (e instanceof RpcError) return errorResponse(msg.id, e.code, e.message, e.data);
      process.stderr.write(`riskfant-mcp: internal error: ${e.stack || e}\n`);
      return errorResponse(msg.id, ERR.internal, 'Internal error');
    }
  }

  /** Handle one line of the stdio transport; returns the response line or null. */
  function handleLine(line) {
    if (!line.trim()) return null;
    if (Buffer.byteLength(line, 'utf8') > MAX_MESSAGE_BYTES)
      return tooLarge();
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return JSON.stringify(errorResponse(null, ERR.parse, 'Parse error'));
    }
    const res = handle(msg);
    return res ? JSON.stringify(res) : null;
  }

  return { handle, handleLine, tools: TOOLS, catalog: idx };
}

const tooLarge = () =>
  JSON.stringify(errorResponse(null, ERR.invalidRequest, 'Message too large'));

function errorResponse(id, code, message, data) {
  return { jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined ? { data } : {}) } };
}

/**
 * Lines of a byte stream. A line above the limit is dropped while it is read, not collected first;
 * its place in the sequence is null.
 */
export async function* boundedLines(stream, maxBytes = MAX_MESSAGE_BYTES) {
  let parts = [];
  let size = 0;
  let tooLong = false;
  const take = () => {
    const line = tooLong ? null : Buffer.concat(parts).toString('utf8').replace(/\r$/, '');
    parts = [];
    size = 0;
    tooLong = false;
    return line;
  };
  for await (const data of stream) {
    const chunk = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    let start = 0;
    while (start < chunk.length) {
      const end = chunk.indexOf(10, start);
      const part = chunk.subarray(start, end < 0 ? chunk.length : end);
      size += part.length;
      if (size > maxBytes) {
        tooLong = true;
        parts = [];
      } else if (part.length) parts.push(part);
      if (end < 0) break;
      yield take();
      start = end + 1;
    }
  }
  if (size) yield take();
}

/** Serve on stdin/stdout until stdin closes. */
export async function runStdioServer({ catalogPath, sessions = true } = {}) {
  const server = createServer({ catalogPath, sessions });
  process.stderr.write(
    `riskfant-mcp ${TOOL_VERSION}: MCP ${PROTOCOL_VERSION} on stdio, catalogue ${server.catalog.data.catalog.id} ${server.catalog.data.catalog.version}\n`,
  );
  for await (const line of boundedLines(process.stdin)) {
    const out = line === null ? tooLarge() : server.handleLine(line);
    if (out) process.stdout.write(`${out}\n`);
  }
}
