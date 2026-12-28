/**
 * Assessment proposals (format riskfant-proposals 1.0.0).
 *
 * An AI agent drafts one proposal per threat; buildProposalFile checks the draft against the
 * catalogue and packs it into a file that the assessment application imports. A proposal is not an
 * assessment: a person adopts, edits or discards each one there. Pure computation: nothing is read
 * or written here.
 *
 * Evidence: a repository location, a document, a statement of a person or an assumption. The kinds
 * other than the repository location serve systems without a repository of their own such as a
 * purchased service. An evidence entry without kind is a repository location.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mitigationBasis, normalizeProfile, recommend, PROFILE_AXES } from './catalog.js';
import { compileSchema } from './schema.js';

export const PROPOSALS_FORMAT = 'riskfant-proposals';
export const PROPOSALS_FORMAT_VERSION = '1.0.0';
export const EVIDENCE_KINDS = Object.freeze(['repository', 'document', 'person', 'assumption']);

/** Kind of an evidence entry; an entry without kind is a repository location. */
export const evidenceKind = (e) => e?.kind ?? 'repository';

const PROPOSALS_SCHEMA = JSON.parse(
  readFileSync(new URL('../schema/proposals.schema.json', import.meta.url), 'utf8'),
);
const validateShape = compileSchema(PROPOSALS_SCHEMA);

export function proposalsSchema() {
  return PROPOSALS_SCHEMA;
}

/** Canonical JSON: object keys sorted, no whitespace. Same rule in the assessment application. */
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

const payloadHash = (file) => {
  const { integrity: _omit, ...rest } = file;
  return createHash('sha256').update(canonicalJson(rest), 'utf8').digest('hex');
};

export function verifyProposalIntegrity(file) {
  return (
    file?.integrity?.algorithm === 'SHA-256' && file.integrity.payloadHash === payloadHash(file)
  );
}

const score = (panel, need) =>
  panel && Number.isInteger(panel.likelihood) && Number.isInteger(panel.exploitability)
    ? panel.likelihood + panel.exploitability + (need ?? 0)
    : null;

/**
 * Check the agent's draft and build the proposal file.
 * @param idx catalogue index (loadCatalog)
 * @param input { generator, system, profile, protectionNeed?, proposals[] }
 * @returns { ok, file?, fileName?, count?, errors[], warnings[] }
 */
// Characters that are not seen but change how a text reads, by Unicode category so the rule holds
// beyond the basic plane: control characters (Cc) except tab, line feed and carriage return; format
// characters (Cf) such as the soft hyphen, characters without width, joiners, marks that turn the
// reading direction and tag characters; private use (Co), unassigned code points (Cn) and lone
// surrogates (Cs); line and paragraph separator (Zl, Zp); and variation selectors, the combining
// grapheme joiner, filler characters and the blank Braille pattern, which show nothing.
const HIDDEN_CHARACTER =
  /(?![\t\n\r])[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Zl}\p{Zp}]|[͏ᅟᅠ឴឵᠋-᠍᠏⠀ㅤﾠ︀-️\u{E0100}-\u{E01EF}]/u;
function findHiddenCharacters(value, at, out) {
  if (typeof value === 'string') {
    if (HIDDEN_CHARACTER.test(value)) out.push(at || '/');
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => findHiddenCharacters(v, `${at}/${i}`, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (HIDDEN_CHARACTER.test(k)) out.push(`${at}/?`);
      else findHiddenCharacters(v, `${at}/${k}`, out);
    }
  }
}

export function buildProposalFile(idx, input, { now = new Date() } = {}) {
  const errors = [];
  const warnings = [];
  const file = {
    format: PROPOSALS_FORMAT,
    formatVersion: PROPOSALS_FORMAT_VERSION,
    catalog: { id: idx.data.catalog.id, version: idx.data.catalog.version, sha256: idx.sha256 },
    rulesVersion: idx.data.profile.rulesVersion,
    generator: input?.generator,
    createdAt: now.toISOString(),
    system: input?.system,
    profile: Object.fromEntries(
      PROFILE_AXES.filter((a) => Array.isArray(input?.profile?.[a])).map((a) => [
        a,
        input.profile[a],
      ]),
    ),
    ...(input?.protectionNeed !== undefined ? { protectionNeed: input.protectionNeed } : {}),
    proposals: input?.proposals,
    integrity: { algorithm: 'SHA-256', payloadHash: '0'.repeat(64) },
  };

  const shape = validateShape(file);
  if (!shape.valid) {
    for (const e of shape.errors) errors.push({ rule: 'schema', path: e.path, message: e.message });
    return { ok: false, errors, warnings };
  }
  // A text is shown and adopted by the application exactly as the file has it, so it must read the
  // way it is stored: no character that is not visible (see HIDDEN_CHARACTER). Line break and tab
  // are allowed.
  const hidden = [];
  findHiddenCharacters(file, '', hidden);
  if (hidden.length) {
    for (const at of hidden.slice(0, 20)) {
      const index = /^\/proposals\/(\d+)(?:\/|$)/.exec(at)?.[1];
      const threat = index === undefined ? null : file.proposals?.[Number(index)]?.threatId;
      const where =
        typeof threat === 'string' && /^T-\d{3,9}$/.test(threat)
          ? ` in the proposal for ${threat}`
          : '';
      errors.push({
        rule: 'hidden-character',
        path: at,
        message: `The text${where} contains a character that is not visible: a control character, a soft hyphen, a zero-width character or joiner, a mark that turns the reading direction, a tag character, a variation selector, a filler character or a code point without assigned character. Remove it; line break and tab are allowed.`,
      });
    }
    return { ok: false, errors, warnings };
  }

  const { unknown } = normalizeProfile(idx, file.profile);
  for (const u of unknown)
    errors.push({ rule: 'unknown-profile-option', message: `Unknown profile option ${u}` });

  const seen = new Set();
  file.proposals.forEach((p, i) => {
    const at = `/proposals/${i}`;
    const threat = idx.threats.get(p.threatId);
    if (!threat || threat.status !== 'active') {
      errors.push({
        rule: 'unknown-threat',
        path: at,
        message: `Unknown or retired threat ${p.threatId}`,
      });
      return;
    }
    if (seen.has(p.threatId))
      errors.push({ rule: 'duplicate-threat', path: at, message: `${p.threatId} proposed twice` });
    seen.add(p.threatId);
    if (p.evidence.every((e) => evidenceKind(e) === 'assumption'))
      warnings.push({
        rule: 'assumptions-only',
        path: at,
        message: `${p.threatId}: the proposal rests on assumptions only; name a document, a statement of a person or a repository location, or have the assumptions confirmed`,
      });
    for (const mit of Object.keys(p.mitigations || {}))
      if (!idx.mitigations.has(mit) || !mit.startsWith(`${p.threatId}.mit.`))
        errors.push({
          rule: 'unknown-mitigation',
          path: `${at}/mitigations/${mit}`,
          message: `${mit} is not a mitigation of ${p.threatId}`,
        });
    if (!p.relevant) {
      for (const k of ['inherent', 'residual', 'protectionNeed', 'mitigations'])
        if (p[k] !== undefined)
          errors.push({
            rule: 'not-relevant-with-values',
            path: `${at}/${k}`,
            message: `${p.threatId} is proposed as not relevant but carries ${k}`,
          });
      return;
    }
    const need = p.protectionNeed ?? file.protectionNeed;
    const inh = score(p.inherent, need);
    const res = score(p.residual, need);
    if (inh !== null && res !== null && res > inh)
      errors.push({
        rule: 'residual-above-inherent',
        path: at,
        message: `${p.threatId}: residual risk ${res} is above the risk without mitigations ${inh}`,
      });
    const basis = mitigationBasis(p.mitigations);
    if (basis === 'planned' && inh !== null && res !== null && res < inh)
      warnings.push({
        rule: 'residual-reduced-only-planned',
        path: at,
        message: `${p.threatId}: the residual risk is below the risk without mitigations, but the mitigations named are not implemented yet; planned mitigations count only once they are implemented`,
      });
    if (basis === 'implemented' && inh !== null && res !== null && res === inh)
      warnings.push({
        rule: 'implemented-without-effect',
        path: at,
        message: `${p.threatId}: mitigations are implemented but the residual risk equals the risk without mitigations`,
      });
  });

  if (errors.length) return { ok: false, errors, warnings };

  for (const id of recommend(idx, file.profile).levels.recommended)
    if (!seen.has(id))
      warnings.push({
        rule: 'recommended-without-proposal',
        message: `Recommended threat ${id} has no proposal`,
      });

  file.integrity.payloadHash = payloadHash(file);
  return {
    ok: true,
    file,
    fileName: `${file.system.id}.riskfant-proposals.json`,
    count: file.proposals.length,
    errors,
    warnings,
  };
}
