// Reading a proposal file (format riskfant-proposals 1.0.0,
// open-core/schema/proposals.schema.json). Pure checks, no DOM and no store: the content is checked
// completely before anything reaches the open document, whichever way it came in (file dialog, drop
// or pasted text). The application repeats the checks of build_proposal_file because a file can be
// written or changed by hand; the checksum detects damage, it does not prove who wrote the file.

export const PROPOSALS_FORMAT = 'riskfant-proposals';
export const PROPOSALS_FORMAT_VERSION = '1.0.0';
export const PROPOSAL_FILE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_KINDS = Object.freeze(['repository', 'document', 'person', 'assumption']);

/** Kind of an evidence entry; an entry without kind is a repository location. */
export const evidenceKind = (e) => (EVIDENCE_KINDS.includes(e?.kind) ? e.kind : 'repository');
/** A proposal that names nothing but assumptions as evidence. */
export const restsOnAssumptionsOnly = (p) =>
  Array.isArray(p?.evidence) &&
  p.evidence.length > 0 &&
  p.evidence.every((e) => evidenceKind(e) === 'assumption');

/**
 * Whether a text is larger than a proposal file may be, counted in bytes (UTF-8) like a file. The
 * bytes are only built for texts near the limit: a character never takes more than three bytes.
 */
export function exceedsMaxBytes(text) {
  if (text.length > PROPOSAL_FILE_MAX_BYTES) return true;
  if (text.length * 3 <= PROPOSAL_FILE_MAX_BYTES) return false;
  return new TextEncoder().encode(text).length > PROPOSAL_FILE_MAX_BYTES;
}
export const SUPPORTED_RISK_MODEL = 'riskfant-default';
export const PROFILE_AXES = Object.freeze(['arch', 'purpose', 'users', 'roles', 'phase']);
const MIT_STATES = new Set(['implemented', 'planned', 'open', 'not-applicable']);
const CONFIDENCE = new Set(['low', 'medium', 'high']);
const MITIGATION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;

export const looksLikeProposalFile = (name) =>
  /\.riskfant-proposals\.json$/i.test(String(name || ''));

/** Canonical JSON: object keys sorted, no whitespace (same rule as open-core). */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
// Characters that are not seen but change how a text reads. A text of a file is shown and adopted
// exactly as it is, so a text with one of them is not accepted: a path or a justification must read
// the way it is stored. The rule is the one of open-core/src/proposals.js and goes by the Unicode
// categories, so it holds beyond the basic plane (tag characters included):
//  - control characters (Cc) except tab, line feed and carriage return
//  - format characters (Cf): soft hyphen, characters without width, joiners, marks that turn the
//    reading direction, tag characters
//  - private use (Co), unassigned code points (Cn) and lone surrogates (Cs)
//  - line and paragraph separator (Zl, Zp)
//  - variation selectors, the combining grapheme joiner, filler characters and the blank Braille
//    pattern, which are letters or marks by category but show nothing
const HIDDEN_CHARACTER =
  /(?![\t\n\r])[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Zl}\p{Zp}]|[͏ᅟᅠ឴឵᠋-᠍᠏⠀ㅤﾠ︀-️\u{E0100}-\u{E01EF}]/u;
export const hasHiddenCharacter = (v) => typeof v === 'string' && HIDDEN_CHARACTER.test(v);
// Lengths count characters (code points) as the published schema does, not UTF-16 units.
const isStr = (v, min, max) => {
  if (typeof v !== 'string' || HIDDEN_CHARACTER.test(v)) return false;
  const { length } = [...v];
  return length >= min && length <= max;
};
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const onlyKeys = (o, keys) => Object.keys(o).every((k) => keys.includes(k));

function checkPanel(p, at, errors) {
  if (p === undefined) return;
  if (!isObj(p) || !onlyKeys(p, ['likelihood', 'exploitability'])) {
    errors.push(`${at}: panel`);
    return;
  }
  for (const k of ['likelihood', 'exploitability'])
    if (p[k] !== undefined && !isInt(p[k], 0, 4)) errors.push(`${at}/${k}: 0..4`);
}

// Keys of one proposal in the proposal file. This is the open file format, not a stored assessment
// entry: adopting translates it with the release writers, which add the assessment state.
const PROPOSAL_KEYS = Object.freeze([
  'threatId',
  'relevant',
  'protectionNeed',
  'inherent',
  'residual',
  'justification',
  'mitigations',
  'evidence',
  'confidence',
]);

// Evidence by kind, as the published schema: required and optional text fields with their limits.
// Every field is plain text; there is no field for an address that could be retrieved.
const EVIDENCE_SHAPE = Object.freeze({
  repository: { required: { path: 500, note: 1000 }, optional: { lines: 15 } },
  document: { required: { source: 500, note: 1000 }, optional: { locator: 200 } },
  person: { required: { source: 200, note: 1000 }, optional: { date: 10 } },
  assumption: { required: { note: 1000 }, optional: {} },
});

export function checkEvidenceShape(e) {
  if (!isObj(e)) return false;
  if (e.kind !== undefined && !EVIDENCE_KINDS.includes(e.kind)) return false;
  const shape = EVIDENCE_SHAPE[e.kind ?? 'repository'];
  if (!onlyKeys(e, ['kind', ...Object.keys(shape.required), ...Object.keys(shape.optional)]))
    return false;
  for (const [k, max] of Object.entries(shape.required)) if (!isStr(e[k], 1, max)) return false;
  for (const [k, max] of Object.entries(shape.optional))
    if (e[k] !== undefined && !isStr(e[k], 1, max)) return false;
  if (e.lines !== undefined && !/^\d{1,7}(-\d{1,7})?$/.test(e.lines)) return false;
  if (e.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return false;
  return true;
}

/** Shape of one proposal, as the published schema. */
export function checkProposalShape(p, at, errors) {
  if (!isObj(p)) return errors.push(at);
  if (!onlyKeys(p, PROPOSAL_KEYS)) errors.push(`${at}: unknown key`);
  if (!isStr(p.threatId, 5, 12) || !/^T-\d{3,}$/.test(p.threatId)) errors.push(`${at}/threatId`);
  if (typeof p.relevant !== 'boolean') errors.push(`${at}/relevant`);
  if (p.protectionNeed !== undefined && !isInt(p.protectionNeed, 0, 3))
    errors.push(`${at}/protectionNeed`);
  checkPanel(p.inherent, `${at}/inherent`, errors);
  checkPanel(p.residual, `${at}/residual`, errors);
  if (!isStr(p.justification, 1, 4000)) errors.push(`${at}/justification`);
  if (p.mitigations !== undefined) {
    // Keys are catalogue ids; which ones exist is checked against the catalogue, here only that a
    // key is a short plain id and a threat does not carry more of them than any threat could.
    const keys = isObj(p.mitigations) ? Object.keys(p.mitigations) : null;
    if (
      !keys ||
      keys.length > 200 ||
      !keys.every((k) => MITIGATION_ID.test(k)) ||
      !Object.values(p.mitigations).every((v) => MIT_STATES.has(v))
    )
      errors.push(`${at}/mitigations`);
  }
  if (
    !Array.isArray(p.evidence) ||
    p.evidence.length < 1 ||
    p.evidence.length > 50 ||
    !p.evidence.every(checkEvidenceShape)
  )
    errors.push(`${at}/evidence`);
  if (!CONFIDENCE.has(p.confidence)) errors.push(`${at}/confidence`);
}

/** Shape of the file, as the published schema (structure only). */
export function checkShape(f) {
  const errors = [];
  const top = [
    'format',
    'formatVersion',
    'catalog',
    'rulesVersion',
    'generator',
    'createdAt',
    'system',
    'profile',
    'protectionNeed',
    'proposals',
    'integrity',
  ];
  if (!onlyKeys(f, top)) errors.push('/: unknown key');
  const c = f.catalog;
  if (
    !isObj(c) ||
    !onlyKeys(c, ['id', 'version', 'sha256']) ||
    !isStr(c.id, 0, 100) ||
    !isStr(c.version, 0, 50) ||
    !isStr(c.sha256, 71, 71) ||
    !/^sha256:[0-9a-f]{64}$/.test(c.sha256)
  )
    errors.push('/catalog');
  if (!isStr(f.rulesVersion, 0, 50)) errors.push('/rulesVersion');
  if (!isStr(f.generator, 1, 200)) errors.push('/generator');
  if (!isStr(f.createdAt, 11, 64) || !/^\d{4}-\d{2}-\d{2}T/.test(f.createdAt))
    errors.push('/createdAt');
  const s = f.system;
  if (
    !isObj(s) ||
    !onlyKeys(s, ['id', 'name', 'description', 'owner', 'language']) ||
    !isStr(s.id, 1, 100) ||
    !/^[a-z0-9][a-z0-9._-]{0,99}$/.test(s.id) ||
    !isStr(s.name, 1, 200) ||
    (s.description !== undefined && !isStr(s.description, 0, 4000)) ||
    (s.owner !== undefined && !isStr(s.owner, 0, 200)) ||
    (s.language !== undefined && !['de', 'en'].includes(s.language))
  )
    errors.push('/system');
  if (!isObj(f.profile) || !onlyKeys(f.profile, PROFILE_AXES)) errors.push('/profile');
  else
    for (const a of PROFILE_AXES) {
      const v = f.profile[a];
      if (v === undefined) continue;
      if (
        !Array.isArray(v) ||
        v.length > 50 ||
        !v.every((x) => typeof x === 'string' && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(x))
      )
        errors.push(`/profile/${a}`);
    }
  if (f.protectionNeed !== undefined && !isInt(f.protectionNeed, 0, 3))
    errors.push('/protectionNeed');
  if (!Array.isArray(f.proposals) || f.proposals.length < 1 || f.proposals.length > 500)
    errors.push('/proposals');
  else f.proposals.forEach((p, i) => checkProposalShape(p, `/proposals/${i}`, errors));
  const g = f.integrity;
  if (
    !isObj(g) ||
    !onlyKeys(g, ['algorithm', 'payloadHash']) ||
    g.algorithm !== 'SHA-256' ||
    !isStr(g.payloadHash, 64, 64) ||
    !/^[0-9a-f]{64}$/.test(g.payloadHash)
  )
    errors.push('/integrity');
  return errors;
}

const score = (panel, need) =>
  panel && Number.isInteger(panel.likelihood) && Number.isInteger(panel.exploitability)
    ? panel.likelihood + panel.exploitability + (need ?? 0)
    : null;

/**
 * One proposal against the catalogue and the rules a proposal has to keep: its mitigations belong to
 * its threat, a proposal "not relevant" carries no values, the risk with mitigations is not above the
 * risk without. Used for a file and again for a stored block.
 * @param th catalogue entry of the threat ({ mitigationIds: Set<string> })
 * @param defaultNeed protection need the proposal falls back to
 * @returns {{ unknown: string[], logic: string[] }}
 */
export function checkProposalRules(p, th, defaultNeed) {
  const unknown = [];
  const logic = [];
  for (const mit of Object.keys(p.mitigations || {}))
    if (!th.mitigationIds.has(mit)) unknown.push(mit.slice(0, 60));
  if (!p.relevant) {
    for (const k of ['inherent', 'residual', 'protectionNeed', 'mitigations'])
      if (p[k] !== undefined) logic.push(`${p.threatId}: ${k} on not relevant`);
    return { unknown, logic };
  }
  const need = p.protectionNeed ?? defaultNeed;
  const inh = score(p.inherent, need);
  const res = score(p.residual, need);
  if (inh !== null && res !== null && res > inh)
    logic.push(`${p.threatId}: residual above inherent`);
  return { unknown, logic };
}

/**
 * Check a proposal file against the catalogue of the application. Never throws: content that cannot
 * be checked is rejected like any other file that is no proposal file.
 * @param {string} text file content
 * @param {{ threats: Map<string, { key: string, mitigationIds: Set<string> }>, profileOptions: Record<string, Set<string>>,
 *   riskModelId: string, catalogVersion: string, rulesVersion: string }} ctx
 * @returns {Promise<{ ok: boolean, file?: object, fileHash?: string, code?: string, errors: string[], warnings: object[] }>}
 */
export async function parseProposalFile(text, ctx) {
  try {
    return await checkProposalFile(text, ctx);
  } catch {
    return { ok: false, code: 'wrong-format', errors: [], warnings: [] };
  }
}

/**
 * Places of texts with a hidden character, each with the threat it belongs to where there is one:
 * 'T-009: /proposals/0/justification'. The character itself is never given back.
 */
export function hiddenCharacterPlaces(file, limit = 20) {
  const out = [];
  const walk = (value, at, threat) => {
    if (out.length >= limit) return;
    const place = () => (threat ? `${threat}: ${at || '/'}` : at || '/');
    if (typeof value === 'string') {
      if (HIDDEN_CHARACTER.test(value)) out.push(place());
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${at}/${i}`, threat));
    } else if (isObj(value)) {
      const id = value.threatId;
      const own =
        typeof id === 'string' && /^T-\d{3,9}$/.test(id) && /^\/proposals\/\d+$/.test(at)
          ? id
          : threat;
      for (const [k, v] of Object.entries(value)) {
        if (HIDDEN_CHARACTER.test(k)) {
          if (out.length < limit) out.push(own ? `${own}: ${at}/?` : `${at}/?`);
        } else walk(v, `${at}/${k}`, own);
      }
    }
  };
  walk(file, '', null);
  return out;
}

async function checkProposalFile(text, ctx) {
  const fail = (code, errors = []) => ({ ok: false, code, errors, warnings: [] });
  if (typeof text !== 'string') return fail('wrong-format');
  if (exceedsMaxBytes(text)) return fail('too-large');
  let f;
  try {
    f = JSON.parse(text);
  } catch {
    return fail('wrong-format');
  }
  if (!isObj(f) || f.format !== PROPOSALS_FORMAT || typeof f.formatVersion !== 'string')
    return fail('wrong-format');
  if (f.formatVersion.split('.')[0] !== PROPOSALS_FORMAT_VERSION.split('.')[0])
    return fail('wrong-format', [`formatVersion ${f.formatVersion.slice(0, 20)}`]);
  if (f.formatVersion !== PROPOSALS_FORMAT_VERSION)
    return fail('format-version', [`formatVersion ${f.formatVersion.slice(0, 20)}`]);
  // Hidden characters get a message of their own that names threat and field, instead of the
  // general message for a file that is not built correctly.
  const hidden = hiddenCharacterPlaces(f);
  if (hidden.length) return fail('hidden-character', hidden);
  const shape = checkShape(f);
  if (shape.length) return fail('schema', shape);
  const { integrity, ...payload } = f;
  const hash = await sha256Hex(canonicalJson(payload));
  if (hash !== integrity.payloadHash) return fail('integrity');
  if (ctx.riskModelId !== SUPPORTED_RISK_MODEL) return fail('risk-model', [ctx.riskModelId]);

  const unknown = [];
  for (const a of PROFILE_AXES)
    for (const id of f.profile[a] || [])
      if (!ctx.profileOptions[a]?.has(id)) unknown.push(`${a}.${id}`);
  const seen = new Set();
  const logic = [];
  for (const p of f.proposals) {
    const th = ctx.threats.get(p.threatId);
    if (!th) {
      unknown.push(p.threatId);
      continue;
    }
    if (seen.has(p.threatId)) logic.push(`${p.threatId}: twice`);
    seen.add(p.threatId);
    const rules = checkProposalRules(p, th, f.protectionNeed);
    unknown.push(...rules.unknown);
    logic.push(...rules.logic);
  }
  if (unknown.length) return fail('unknown-id', unknown);
  if (logic.length) return fail('schema', logic);

  const warnings = [];
  if (f.catalog.version !== ctx.catalogVersion)
    warnings.push({ code: 'catalog-version', file: f.catalog.version, app: ctx.catalogVersion });
  if (f.rulesVersion !== ctx.rulesVersion)
    warnings.push({ code: 'rules-version', file: f.rulesVersion, app: ctx.rulesVersion });
  return { ok: true, file: f, fileHash: hash, errors: [], warnings };
}
