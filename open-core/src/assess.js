/**
 * Assessment of a system description against the catalogue. Pure function:
 * no file system, no network, no clock unless no date is passed.
 *
 * Result statuses:  passed (exit 0), failed (exit 1, policy violated),
 *                   invalid (exit 2, the description has errors).
 */
import { readFileSync } from 'node:fs';
import { compileSchema } from './schema.js';
import {
  bandRank,
  mitigationBasis,
  normalizeProfile,
  pick,
  recommendationFor,
  scoreBand,
  RECOMMENDATION_AXES,
} from './catalog.js';
import { message, schemaErrorMessage } from './messages.js';

const SYSTEM_SCHEMA = JSON.parse(
  readFileSync(new URL('../schema/system.schema.json', import.meta.url), 'utf8'),
);
const validateSystemShape = compileSchema(SYSTEM_SCHEMA);

export const REPORT_FORMAT = 'riskfant-report';
export const REPORT_FORMAT_VERSION = '1.0.0';
export const EXIT = Object.freeze({ passed: 0, failed: 1, invalid: 2, error: 3 });

export const DEFAULT_POLICY = Object.freeze({
  failOn: 'high',
  maxScore: null,
  unassessed: 'fail',
  missingJustification: 'fail',
  minCatalogVersion: null,
});

export function systemSchema() {
  return SYSTEM_SCHEMA;
}

/** Allowed values of a policy field that has a fixed list (failOn, unassessed, missingJustification). */
export function policyValues(field) {
  return SYSTEM_SCHEMA.properties.policy.properties[field].enum;
}

/** A reader should see at a glance which file is wrong, not thousands of lines about it. */
const MAX_INPUT_ERRORS = 100;

const LEVEL_OF = { fail: 'error', warn: 'warning', ignore: null };

function compareCalVer(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

function oneYearAfter(date) {
  return `${String(Number(date.slice(0, 4)) + 1).padStart(4, '0')}${date.slice(4)}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * @param {object} idx loaded catalogue (loadCatalog)
 * @param {unknown} system parsed system description
 * @param {{lang?: 'de'|'en', policy?: object, date?: string}} [options]
 *   policy overrides the policy of the file (e.g. from command line flags); a value that does not
 *   exist throws.
 */
export function assess(idx, system, options = {}) {
  const shape = validateSystemShape(system);
  const fileLang = system?.system?.language;
  const lang = options.lang || (fileLang === 'de' ? 'de' : 'en');
  const catalogInfo = {
    id: idx.data.catalog.id,
    version: idx.data.catalog.version,
    sha256: idx.sha256,
    ...(idx.data.catalog.legalStatus
      ? { legalStatusVerifiedAt: idx.data.catalog.legalStatus.verifiedAt }
      : {}),
  };
  if (!shape.valid) {
    return invalidReport(
      catalogInfo,
      system,
      lang,
      shape.errors.map((e) => ({
        ruleId: 'schema-violation',
        path: e.path,
        message: message('schema-violation', lang, {
          path: e.path,
          message: schemaErrorMessage(e, lang),
        }),
      })),
    );
  }

  const policy = {
    ...DEFAULT_POLICY,
    ...(system.policy || {}),
    ...stripUndefined(options.policy || {}),
  };
  // The schema has checked the policy of the file, not the one passed in. An unknown value would
  // match no rule and switch the check off without a word.
  for (const field of ['failOn', 'unassessed', 'missingJustification'])
    if (!policyValues(field).includes(policy[field]))
      throw new TypeError(`policy.${field} must be one of ${policyValues(field).join(', ')}`);
  const date = options.date || today();
  const errors = [];
  const findings = [];
  const threatName = (id) => {
    const t = idx.threats.get(id);
    return t ? `${id} ${pick(t.name, lang)}` : id;
  };

  if (
    policy.minCatalogVersion &&
    compareCalVer(idx.data.catalog.version, policy.minCatalogVersion) < 0
  ) {
    errors.push({
      ruleId: 'catalog-too-old',
      path: '/policy/minCatalogVersion',
      message: message('catalog-too-old', lang, {
        version: idx.data.catalog.version,
        min: policy.minCatalogVersion,
      }),
    });
  }

  const { profile, unknown } = normalizeProfile(idx, system.profile);
  for (const option of unknown) {
    errors.push({
      ruleId: 'unknown-profile-option',
      path: `/profile/${option.split('.')[0]}`,
      message: message('unknown-profile-option', lang, { option }),
    });
  }
  const answered = RECOMMENDATION_AXES.some((a) => profile[a].length > 0);
  if (!answered)
    errors.push({ ruleId: 'no-profile', path: '/profile', message: message('no-profile', lang) });

  const entries = system.threats || {};
  for (const [id, entry] of Object.entries(entries)) {
    const path = `/threats/${id}`;
    const threat = idx.threats.get(id);
    if (!threat) {
      errors.push({
        ruleId: 'unknown-threat',
        path,
        threatId: id,
        message: message('unknown-threat', lang, { id }),
      });
      continue;
    }
    if (threat.status === 'retired') {
      findings.push({
        ruleId: 'retired-threat',
        level: 'warning',
        gate: false,
        threatId: id,
        message: message('retired-threat', lang, {
          id,
          successors: (threat.successors || []).join(', ') || '-',
        }),
      });
    }
    for (const mid of Object.keys(entry.mitigations || {})) {
      const known = idx.mitigations.get(mid);
      if (!known)
        errors.push({
          ruleId: 'unknown-mitigation',
          path: `${path}/mitigations/${mid}`,
          threatId: id,
          message: message('unknown-mitigation', lang, { id: mid, threat: id }),
        });
      else if (known.threat.id !== id)
        errors.push({
          ruleId: 'foreign-mitigation',
          path: `${path}/mitigations/${mid}`,
          threatId: id,
          message: message('foreign-mitigation', lang, { id: mid, threat: id }),
        });
      else if (known.mitigation.status === 'retired')
        findings.push({
          ruleId: 'retired-mitigation',
          level: 'warning',
          gate: false,
          threatId: id,
          message: message('retired-mitigation', lang, {
            id: mid,
            successors: (known.mitigation.successors || []).join(', ') || '-',
          }),
        });
    }
    if (entry.relevant !== false) {
      if (entry.residual && !entry.inherent)
        errors.push({
          ruleId: 'missing-inherent',
          path,
          threatId: id,
          message: message('missing-inherent', lang, { threat: id }),
        });
      if (
        entry.inherent &&
        entry.protectionNeed === undefined &&
        system.protectionNeed === undefined
      ) {
        errors.push({
          ruleId: 'missing-protection-need',
          path,
          threatId: id,
          message: message('missing-protection-need', lang, { threat: id }),
        });
      }
    }
  }
  if (errors.length) return invalidReport(catalogInfo, system, lang, errors);

  // Evaluation of every active threat that is recommended or explicitly assessed.
  const rows = [];
  const counts = { recommended: 0, optional: 0, notRelevantByProfile: 0 };
  for (const threat of idx.data.threats) {
    const entry = entries[threat.id];
    if (threat.status !== 'active' && !entry) continue;
    const rec =
      threat.status === 'active'
        ? recommendationFor(idx, threat.id, profile)
        : { level: null, reasons: [], higherSeverity: false };
    if (rec.level === 'recommended') counts.recommended++;
    else if (rec.level === 'optional') counts.optional++;
    else if (rec.level === 'notRelevant') counts.notRelevantByProfile++;
    if (rec.level !== 'recommended' && !entry) continue;

    const row = {
      threatId: threat.id,
      name: pick(threat.name, lang),
      group: threat.group,
      recommendation: rec.level,
      higherSeverity: rec.higherSeverity,
      status: 'unassessed',
    };
    // White space alone gives no reason.
    const justified = Boolean(entry?.justification?.trim());
    const warn = (ruleId, params = {}) =>
      findings.push({
        ruleId,
        level: 'warning',
        gate: false,
        threatId: threat.id,
        message: message(ruleId, lang, { threat: threatName(threat.id), ...params }),
      });
    if (entry?.relevant === false) {
      row.status = 'not-relevant';
      if (entry.inherent || entry.residual || entry.protectionNeed !== undefined)
        warn('not-relevant-with-values');
      if (justified) row.justification = entry.justification;
      else {
        const level = LEVEL_OF[policy.missingJustification];
        if (level)
          findings.push({
            ruleId: 'missing-justification',
            level,
            gate: level === 'error',
            threatId: threat.id,
            message: message('missing-justification', lang, { threat: threatName(threat.id) }),
          });
      }
    } else if (entry?.inherent) {
      const s = entry.protectionNeed ?? system.protectionNeed;
      const residualPanel = entry.residual || entry.inherent;
      const inherentScore = entry.inherent.likelihood + entry.inherent.exploitability + s;
      const residualScore = residualPanel.likelihood + residualPanel.exploitability + s;
      const inherentBand = scoreBand(idx, inherentScore).id;
      const residualBand = scoreBand(idx, residualScore).id;
      Object.assign(row, {
        status: 'assessed',
        protectionNeed: s,
        inherent: { ...entry.inherent, score: inherentScore, band: inherentBand },
        residual: {
          ...residualPanel,
          score: residualScore,
          band: residualBand,
          derived: !entry.residual,
        },
      });
      if (entry.justification) row.justification = entry.justification;
      if (inherentScore === s && residualScore === s && !justified) warn('placeholder-values');
      const scores = { residual: residualScore, inherent: inherentScore };
      if (residualScore > inherentScore) warn('residual-above-inherent', scores);
      if (residualScore < inherentScore) {
        const basis = mitigationBasis(entry.mitigations);
        if (basis === 'planned') warn('residual-reduced-only-planned', scores);
        // The file names mitigations of the catalogue only; an own one is stated in the justification.
        if (basis === 'none' && !justified) warn('residual-reduced-without-mitigation', scores);
      }
      if (entry.owner) row.owner = entry.owner;
      const mit = entry.mitigations || {};
      row.mitigations = {
        implemented: Object.keys(mit).filter((k) => mit[k] === 'implemented'),
        planned: Object.keys(mit).filter((k) => mit[k] === 'planned'),
        open: threat.mitigations
          .filter((m) => m.status === 'active' && (!mit[m.id] || mit[m.id] === 'open'))
          .map((m) => m.id),
      };
      if (!entry.residual) {
        findings.push({
          ruleId: 'residual-missing',
          level: 'warning',
          gate: false,
          threatId: threat.id,
          message: message('residual-missing', lang, { threat: threatName(threat.id) }),
        });
      }
      const bandHit =
        policy.failOn !== 'none' && bandRank(idx, residualBand) >= bandRank(idx, policy.failOn);
      const scoreHit = Number.isInteger(policy.maxScore) && residualScore > policy.maxScore;
      if (bandHit || scoreHit) {
        const params = {
          band: pick(scoreBand(idx, residualScore).label, lang),
          score: residualScore,
          failOn:
            policy.failOn === 'none'
              ? policy.failOn
              : pick(idx.data.scoring.bands.find((b) => b.id === policy.failOn)?.label, lang),
          maxScore: policy.maxScore,
          threat: threatName(threat.id),
          until: entry.acceptedUntil,
        };
        if (entry.acceptedUntil && entry.acceptedUntil >= date) {
          row.acceptedUntil = entry.acceptedUntil;
          if (entry.acceptedUntil > oneYearAfter(date))
            warn('acceptance-over-a-year', { until: entry.acceptedUntil });
          findings.push({
            ruleId: 'risk-accepted',
            level: 'note',
            gate: false,
            threatId: threat.id,
            message: message('risk-accepted', lang, params),
          });
        } else {
          if (entry.acceptedUntil)
            findings.push({
              ruleId: 'acceptance-expired',
              level: 'warning',
              gate: false,
              threatId: threat.id,
              message: message('acceptance-expired', lang, params),
            });
          findings.push({
            ruleId: bandHit ? 'threshold-exceeded' : 'score-exceeded',
            level: 'error',
            gate: true,
            threatId: threat.id,
            message: message(bandHit ? 'threshold-exceeded' : 'score-exceeded', lang, params),
          });
        }
      }
    } else {
      const level = LEVEL_OF[policy.unassessed];
      if (level)
        findings.push({
          ruleId: 'unassessed',
          level,
          gate: level === 'error',
          threatId: threat.id,
          message: message('unassessed', lang, { threat: threatName(threat.id) }),
        });
    }
    rows.push(row);
  }

  const bands = Object.fromEntries(idx.data.scoring.bands.map((b) => [b.id, 0]));
  for (const r of rows) if (r.status === 'assessed') bands[r.residual.band]++;
  const failed = findings.some((f) => f.gate);
  const status = failed ? 'failed' : 'passed';
  const order = { error: 0, warning: 1, note: 2 };
  findings.sort(
    (a, b) =>
      order[a.level] - order[b.level] ||
      String(a.threatId).localeCompare(String(b.threatId)) ||
      a.ruleId.localeCompare(b.ruleId),
  );

  const usesDate = Object.values(entries).some((e) => e.acceptedUntil);
  return {
    format: REPORT_FORMAT,
    formatVersion: REPORT_FORMAT_VERSION,
    status,
    exitCode: EXIT[status],
    language: lang,
    ...(usesDate ? { evaluationDate: date } : {}),
    catalog: catalogInfo,
    system: { id: system.system.id, name: system.system.name },
    profile,
    policy,
    summary: {
      recommended: counts.recommended,
      optional: counts.optional,
      notRelevantByProfile: counts.notRelevantByProfile,
      evaluated: rows.length,
      assessed: rows.filter((r) => r.status === 'assessed').length,
      notRelevant: rows.filter((r) => r.status === 'not-relevant').length,
      unassessed: rows.filter((r) => r.status === 'unassessed').length,
      residualBands: bands,
      errors: findings.filter((f) => f.level === 'error').length,
      warnings: findings.filter((f) => f.level === 'warning').length,
      notes: findings.filter((f) => f.level === 'note').length,
    },
    findings,
    threats: rows,
  };
}

/** Report of a file that cannot be read or parsed, for a run with several files. */
export function unreadableReport(idx, text, lang = 'en') {
  return invalidReport(
    { id: idx.data.catalog.id, version: idx.data.catalog.version, sha256: idx.sha256 },
    null,
    lang,
    [{ ruleId: 'input-unreadable', path: '/', message: text }],
  );
}

function invalidReport(catalogInfo, system, lang, allErrors) {
  const errors = allErrors.slice(0, MAX_INPUT_ERRORS);
  if (allErrors.length > errors.length)
    errors.push({
      ruleId: 'more-errors',
      path: '/',
      message: message('more-errors', lang, { n: allErrors.length - errors.length }),
    });
  return {
    format: REPORT_FORMAT,
    formatVersion: REPORT_FORMAT_VERSION,
    status: 'invalid',
    exitCode: EXIT.invalid,
    language: lang,
    catalog: catalogInfo,
    system: system?.system?.id ? { id: system.system.id, name: system.system.name } : null,
    errors,
    findings: errors.map((e) => ({
      ruleId: e.ruleId,
      level: 'error',
      gate: true,
      ...(e.threatId ? { threatId: e.threatId } : {}),
      path: e.path,
      message: e.message,
    })),
  };
}

function stripUndefined(o) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
}
