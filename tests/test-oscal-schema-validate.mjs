#!/usr/bin/env node
/**
 * @file tests/test-oscal-schema-validate.mjs
 *
 * Schema gate: the OSCAL component-definition emitted by buildOscalComponentDefinition
 * must conform to the OSCAL 1.1.3 component-definition model. Pure Node, node:assert,
 * no framework, no network - matching this repo's dependency-minimal, deterministic,
 * offline testing ethos (there is no JSON-schema validator dependency in the tree).
 *
 * This is a STRUCTURAL conformance validator: it encodes the required fields,
 * cardinalities and value constraints of the OSCAL component-definition model as
 * documented at
 *   https://pages.nist.gov/OSCAL-Reference/models/v1.1.3/component-definition/json-reference/
 * and additionally checks referential integrity (responsible-party role-id -> roles,
 * party-uuids -> parties) that a generic schema check would not. The constraints that
 * matter for our controlled output:
 *   - component-definition requires uuid (UUID) + metadata.
 *   - metadata requires title, last-modified, version, oscal-version.
 *   - prop requires name + value; ns is optional (we namespace non-standard props).
 *   - role requires id + title; party requires uuid + type in {person, organization}.
 *   - control-implementation.implemented-requirements is REQUIRED with minItems 1
 *     (an empty set must therefore omit the control-implementation).
 *   - every uuid field is a valid RFC-4122 v4-FORMAT string.
 *
 * A NEGATIVE test at the end feeds the validator a deliberately-broken document to
 * prove it actually rejects (empty implemented-requirements, missing oscal-version,
 * dangling responsible-party) - so a green gate means real coverage, not a no-op.
 */
import assert from 'node:assert/strict';
import {
  buildOscalComponentDefinition,
  buildOscalAssessmentResults,
  buildOscalPoam,
  buildOscalBundle,
  buildOscalMemberDocuments,
  OSCAL_VERSION,
  NIST_OSCAL_NS,
  ANNEX_OSCAL_NS,
} from '../src/export/annex-export-engine.js';
import { zipStored, unzipStored } from '../src/export/zip-store.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n    ${err.message}`);
  }
}

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isStr = (v) => typeof v === 'string';
const nonEmpty = (v) => isStr(v) && v.trim() !== '';
// OSCAL dateTime-with-timezone: ISO-8601 date + time + required Z / +hh:mm offset.
const DATETIME_TZ_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const isDateTime = (v) => nonEmpty(v) && DATETIME_TZ_RE.test(v.trim());
const PARTY_TYPES = new Set(['person', 'organization']);
// The allowed OSCAL component `type` tokens (locally-defined values are also permitted
// by the model, but we only emit these; pin them so a typo is caught).
const COMPONENT_TYPES = new Set([
  'software',
  'hardware',
  'service',
  'policy',
  'process-procedure',
  'plan',
  'guidance',
  'standard',
  'validation',
  'this-system',
  'system',
  'interconnection',
]);

/**
 * Validate one OSCAL component-definition document against the model constraints.
 * Returns an array of human-readable error strings (empty = valid).
 * @param {object} doc the { 'component-definition': {...} } wrapper
 * @param {string} label a short context label for the messages
 * @returns {string[]}
 */
function validateOscal(doc, label = 'oscal') {
  const errors = [];
  const err = (path, msg) => errors.push(`[${label}] ${path}: ${msg}`);

  const validateProps = (props, path) => {
    if (props === undefined) return;
    if (!Array.isArray(props)) {
      err(path, 'props must be an array');
      return;
    }
    if (props.length === 0) {
      err(path, 'props, if present, must be non-empty (OSCAL minItems 1)');
      return;
    }
    props.forEach((p, i) => {
      const pp = `${path}[${i}]`;
      if (!p || typeof p !== 'object') {
        err(pp, 'prop must be an object');
        return;
      }
      if (!nonEmpty(p.name)) err(pp, 'prop.name is required and non-empty');
      if (!nonEmpty(p.value)) err(pp, 'prop.value is required and non-empty');
      if ('ns' in p && !nonEmpty(p.ns)) err(pp, 'prop.ns, if present, must be a non-empty URI');
    });
  };

  const cd = doc && doc['component-definition'];
  if (!cd || typeof cd !== 'object') {
    err('component-definition', 'required root assembly missing');
    return errors;
  }
  if (!UUID_V4_RE.test(cd.uuid || ''))
    err('component-definition.uuid', 'required UUID (v4 format)');

  // ── metadata ──
  const md = cd.metadata;
  if (!md || typeof md !== 'object') {
    err('metadata', 'required');
    return errors;
  }
  if (!nonEmpty(md.title)) err('metadata.title', 'required non-empty string');
  if (!isDateTime(md['last-modified']))
    err('metadata.last-modified', 'required ISO dateTime with timezone');
  if (!nonEmpty(md.version)) err('metadata.version', 'required non-empty string');
  if (!nonEmpty(md['oscal-version'])) err('metadata.oscal-version', 'required non-empty string');
  else if (!/^1\.1\.\d+$/.test(md['oscal-version']))
    err('metadata.oscal-version', `must be a 1.1.x version, got ${md['oscal-version']}`);
  validateProps(md.props, 'metadata.props');

  const roleIds = new Set();
  (Array.isArray(md.roles) ? md.roles : []).forEach((r, i) => {
    if (!nonEmpty(r && r.id)) err(`metadata.roles[${i}].id`, 'required');
    else roleIds.add(r.id);
    if (!nonEmpty(r && r.title)) err(`metadata.roles[${i}].title`, 'required');
  });
  const partyUuids = new Set();
  (Array.isArray(md.parties) ? md.parties : []).forEach((p, i) => {
    if (!UUID_V4_RE.test((p && p.uuid) || '')) err(`metadata.parties[${i}].uuid`, 'required UUID');
    else partyUuids.add(p.uuid);
    if (!PARTY_TYPES.has(p && p.type))
      err(`metadata.parties[${i}].type`, `must be person|organization, got ${p && p.type}`);
  });
  (Array.isArray(md['responsible-parties']) ? md['responsible-parties'] : []).forEach((rp, i) => {
    const rpp = `metadata.responsible-parties[${i}]`;
    if (!nonEmpty(rp && rp['role-id'])) err(rpp, 'role-id required');
    else if (!roleIds.has(rp['role-id']))
      err(rpp, `role-id "${rp['role-id']}" does not reference a declared role`);
    const uuids = rp && rp['party-uuids'];
    if (!Array.isArray(uuids) || uuids.length < 1) err(rpp, 'party-uuids required (minItems 1)');
    else
      uuids.forEach((u) => {
        if (!partyUuids.has(u)) err(rpp, `party-uuid "${u}" does not reference a declared party`);
      });
  });

  // ── components ──
  const comps = cd.components;
  if (!Array.isArray(comps) || comps.length < 1) {
    err('components', 'required (minItems 1)');
    return errors;
  }
  comps.forEach((c, ci) => {
    const cp = `components[${ci}]`;
    if (!UUID_V4_RE.test((c && c.uuid) || '')) err(`${cp}.uuid`, 'required UUID');
    if (!nonEmpty(c && c.title)) err(`${cp}.title`, 'required non-empty string');
    if (!nonEmpty(c && c.description)) err(`${cp}.description`, 'required non-empty string');
    if ('type' in (c || {}) && !COMPONENT_TYPES.has(c.type))
      err(`${cp}.type`, `unexpected component type "${c.type}"`);
    validateProps(c.props, `${cp}.props`);

    if (c['control-implementations'] !== undefined) {
      if (!Array.isArray(c['control-implementations']) || c['control-implementations'].length < 1) {
        err(`${cp}.control-implementations`, 'if present, must have minItems 1');
      } else {
        c['control-implementations'].forEach((impl, ii) => {
          const ip = `${cp}.control-implementations[${ii}]`;
          if (impl.uuid !== undefined && !UUID_V4_RE.test(impl.uuid))
            err(`${ip}.uuid`, 'must be a UUID');
          if (!nonEmpty(impl.description)) err(`${ip}.description`, 'required non-empty string');
          if (impl.source !== undefined && !nonEmpty(impl.source))
            err(`${ip}.source`, 'if present, non-empty');
          const irs = impl['implemented-requirements'];
          if (!Array.isArray(irs) || irs.length < 1) {
            err(`${ip}.implemented-requirements`, 'required with minItems 1 (OSCAL)');
          } else {
            irs.forEach((ir, ri) => {
              const rp = `${ip}.implemented-requirements[${ri}]`;
              if (ir.uuid !== undefined && !UUID_V4_RE.test(ir.uuid))
                err(`${rp}.uuid`, 'must be a UUID');
              if (!nonEmpty(ir.description)) err(`${rp}.description`, 'required non-empty string');
              if (ir['control-id'] !== undefined && !nonEmpty(ir['control-id']))
                err(`${rp}.control-id`, 'if present, non-empty');
              validateProps(ir.props, `${rp}.props`);
              (Array.isArray(ir.statements) ? ir.statements : []).forEach((st, si) => {
                const sp = `${rp}.statements[${si}]`;
                if (!nonEmpty(st['statement-id'])) err(sp, 'statement-id required');
                if (st.uuid !== undefined && !UUID_V4_RE.test(st.uuid))
                  err(sp, 'uuid must be a UUID');
                if (!nonEmpty(st.description)) err(sp, 'description required');
              });
            });
          }
        });
      }
    }
  });

  return errors;
}

// ── fixtures (self-contained, production-shaped) ────────────────────────────────
const META = {
  generatedAt: '2026-06-30T09:00:00.000Z',
  documentVersion: 'v1.0',
  lang: 'en',
  system: { id: 'APP-9', name: 'Sys', appId: 'APP-9', grcRefId: 'GRC-9' },
};
const PROVIDER = {
  riskClass: 'high',
  highRisk: true,
  entityType: 'provider',
  project: {
    name: 'Credit Scoring',
    owner: 'Risk Ops',
    deploymentPhase: 'production',
    appId: 'APP-9',
    description: 'Scores credit',
    contextModules: { aiSystem: { intendedPurpose: 'assess' } },
  },
  requirementRows: [
    {
      obligationId: 'p',
      obligationTitle: 'Provider',
      article: 'Art. 9(1)',
      requirement: 'RM process',
      checked: true,
    },
    {
      obligationId: 'p',
      obligationTitle: 'Provider',
      article: 'Art. 16(f), Art. 47',
      requirement: 'DoC',
      checked: false,
    },
    {
      obligationId: 'p',
      obligationTitle: 'Provider',
      article: 'Art. 14',
      requirement: 'oversight',
      checked: true,
    },
  ],
};
const DEPLOYER = {
  ...PROVIDER,
  entityType: 'deployer',
  requirementRows: [
    {
      obligationId: 'd',
      obligationTitle: 'Deployer',
      article: 'Art. 26(1)',
      requirement: 'use per IFU',
      checked: true,
    },
  ],
};
// Provider with a HASH-PINNED evidence reference (Art. 15) so the bundle carries a
// back-matter evidence resource with rlink + hash.
const EVIDENCE_BUNDLE_MODEL = {
  ...PROVIDER,
  evidence: {
    'annex:4': {
      refs: [
        {
          id: 'm',
          kind: 'test-report',
          label: 'Metrics',
          reference: 'grc://dms/REP-1',
          hash: `sha256:${'a'.repeat(64)}`,
        },
      ],
    },
  },
};

// ── positive cases ──────────────────────────────────────────────────────────────
test('B5: provider OSCAL validates against the OSCAL 1.1.3 component-definition model', () => {
  const errors = validateOscal(buildOscalComponentDefinition(PROVIDER, META), 'provider');
  assert.equal(errors.length, 0, `expected no errors, got:\n${errors.join('\n')}`);
});
test('B5: deployer OSCAL validates (role derived from entityType)', () => {
  const errors = validateOscal(buildOscalComponentDefinition(DEPLOYER, META), 'deployer');
  assert.equal(errors.length, 0, `expected no errors, got:\n${errors.join('\n')}`);
});
test('B5: unknown-actor OSCAL validates (system-owner fallback + remark)', () => {
  const errors = validateOscal(
    buildOscalComponentDefinition({ ...PROVIDER, entityType: 'somethingUnknown' }, META),
    'unknown-actor',
  );
  assert.equal(errors.length, 0, `expected no errors, got:\n${errors.join('\n')}`);
});
test('B5: empty model (no requirementRows) validates - no empty control-implementation is emitted', () => {
  const doc = buildOscalComponentDefinition({ project: { name: 'X' } }, META);
  const errors = validateOscal(doc, 'empty');
  assert.equal(errors.length, 0, `expected no errors, got:\n${errors.join('\n')}`);
  assert.equal(doc['component-definition'].components[0]['control-implementations'], undefined);
});
test('B5: oscal-version equals the pinned constant and is a 1.1.x version', () => {
  const cd = buildOscalComponentDefinition(PROVIDER, META)['component-definition'];
  assert.equal(cd.metadata['oscal-version'], OSCAL_VERSION);
  assert.equal(cd.metadata['oscal-version'], '1.1.3');
});
test('B5: implementation-status uses the NIST NS, tool props use the tool NS (namespaced, B4)', () => {
  const cd = buildOscalComponentDefinition(PROVIDER, META)['component-definition'];
  const irs = cd.components[0]['control-implementations'][0]['implemented-requirements'];
  for (const ir of irs)
    for (const p of ir.props) {
      assert.equal(p.ns, p.name === 'implementation-status' ? NIST_OSCAL_NS : ANNEX_OSCAL_NS);
    }
});

// ── negative case: the validator must have teeth ────────────────────────────────
test('B5: the validator REJECTS a broken document (empty impl-reqs, bad oscal-version, dangling refs)', () => {
  const broken = {
    'component-definition': {
      uuid: 'not-a-uuid',
      metadata: {
        title: 'X',
        'last-modified': '2026-01-01T00:00:00Z',
        version: '1',
        'oscal-version': '2.0.0',
        roles: [{ id: 'provider', title: 'P' }],
        parties: [
          { uuid: '00000000-0000-4000-8000-000000000000', type: 'organization', name: 'O' },
        ],
        'responsible-parties': [
          { 'role-id': 'ghost-role', 'party-uuids': ['11111111-1111-4111-8111-111111111111'] },
        ],
      },
      components: [
        {
          uuid: '00000000-0000-4000-8000-000000000001',
          type: 'service',
          title: 'C',
          description: 'd',
          'control-implementations': [
            {
              uuid: '00000000-0000-4000-8000-000000000002',
              source: 's',
              description: 'd',
              'implemented-requirements': [],
            },
          ],
        },
      ],
    },
  };
  const errors = validateOscal(broken, 'broken');
  assert.ok(
    errors.length >= 4,
    `validator must flag multiple violations, got ${errors.length}:\n${errors.join('\n')}`,
  );
  assert.ok(
    errors.some((e) => /uuid/.test(e)),
    'flags bad root uuid',
  );
  assert.ok(
    errors.some((e) => /oscal-version/.test(e)),
    'flags non-1.1.x oscal-version',
  );
  assert.ok(
    errors.some((e) => /implemented-requirements/.test(e)),
    'flags empty implemented-requirements',
  );
  assert.ok(
    errors.some((e) => /role-id .*does not reference/.test(e)),
    'flags dangling role-id',
  );
  assert.ok(
    errors.some((e) => /party-uuid .*does not reference/.test(e)),
    'flags dangling party-uuid',
  );
});

// ── shared validators for the other bundle members ───────────────────────────────
function metadataErrors(md, path) {
  const e = [];
  if (!md || typeof md !== 'object') {
    e.push(`${path}: metadata required`);
    return e;
  }
  if (!nonEmpty(md.title)) e.push(`${path}.title: required`);
  if (!isDateTime(md['last-modified']))
    e.push(`${path}.last-modified: required ISO dateTime with timezone`);
  if (!nonEmpty(md.version)) e.push(`${path}.version: required`);
  if (!nonEmpty(md['oscal-version'])) e.push(`${path}.oscal-version: required`);
  else if (!/^1\.1\.\d+$/.test(md['oscal-version'])) e.push(`${path}.oscal-version: must be 1.1.x`);
  return e;
}
function resourceErrors(resources, path) {
  const e = [];
  (Array.isArray(resources) ? resources : []).forEach((r, i) => {
    const rp = `${path}[${i}]`;
    if (!UUID_V4_RE.test((r && r.uuid) || '')) e.push(`${rp}.uuid: required UUID`);
    (Array.isArray(r && r.rlinks) ? r.rlinks : []).forEach((rl, j) => {
      if (!nonEmpty(rl && rl.href)) e.push(`${rp}.rlinks[${j}].href: required`);
      (Array.isArray(rl && rl.hashes) ? rl.hashes : []).forEach((h, k) => {
        if (!nonEmpty(h && h.algorithm))
          e.push(`${rp}.rlinks[${j}].hashes[${k}].algorithm: required`);
        if (!nonEmpty(h && h.value)) {
          e.push(`${rp}.rlinks[${j}].hashes[${k}].value: required`);
        } else {
          const lengths = { 'SHA-1': 40, 'SHA-256': 64, 'SHA-384': 96, 'SHA-512': 128 };
          const expected = lengths[h.algorithm];
          if (expected && !new RegExp(`^[0-9a-f]{${expected}}$`, 'i').test(h.value)) {
            e.push(`${rp}.rlinks[${j}].hashes[${k}].value: invalid ${h.algorithm} digest`);
          }
        }
      });
    });
  });
  return e;
}
function validateCatalog(doc, label = 'catalog') {
  const e = [];
  const c = doc && doc.catalog;
  if (!c) return [`[${label}] catalog: required root`];
  if (!UUID_V4_RE.test(c.uuid || '')) e.push(`[${label}] catalog.uuid: required UUID`);
  e.push(...metadataErrors(c.metadata, `[${label}] catalog.metadata`));
  const groups = Array.isArray(c.groups) ? c.groups : [];
  if (groups.length < 1) e.push(`[${label}] catalog.groups: expected at least one group`);
  groups.forEach((g, i) => {
    if (!nonEmpty(g && g.id)) e.push(`[${label}] groups[${i}].id: required`);
    if (!nonEmpty(g && g.title)) e.push(`[${label}] groups[${i}].title: required`);
    (Array.isArray(g && g.controls) ? g.controls : []).forEach((ctl, j) => {
      if (!nonEmpty(ctl && ctl.id)) e.push(`[${label}] groups[${i}].controls[${j}].id: required`);
      if (!nonEmpty(ctl && ctl.title))
        e.push(`[${label}] groups[${i}].controls[${j}].title: required`);
    });
  });
  if (c['back-matter'])
    e.push(
      ...resourceErrors(c['back-matter'].resources, `[${label}] catalog.back-matter.resources`),
    );
  return e;
}
function validateAssessmentResults(doc, label = 'sar') {
  const e = [];
  const sar = doc && doc['assessment-results'];
  if (!sar) return [`[${label}] assessment-results: required root`];
  if (!UUID_V4_RE.test(sar.uuid || '')) e.push(`[${label}] uuid: required UUID`);
  e.push(...metadataErrors(sar.metadata, `[${label}] metadata`));
  if (!sar['import-ap'] || !nonEmpty(sar['import-ap'].href))
    e.push(`[${label}] import-ap.href: required`);
  const results = Array.isArray(sar.results) ? sar.results : [];
  if (results.length < 1) e.push(`[${label}] results: required (minItems 1)`);
  results.forEach((r, i) => {
    const rp = `[${label}] results[${i}]`;
    if (!UUID_V4_RE.test((r && r.uuid) || '')) e.push(`${rp}.uuid: required UUID`);
    if (!nonEmpty(r && r.title)) e.push(`${rp}.title: required`);
    if (!nonEmpty(r && r.description)) e.push(`${rp}.description: required`);
    if (!isDateTime(r && r.start)) e.push(`${rp}.start: required ISO dateTime with timezone`);
    // OSCAL: result.reviewed-controls is required with >=1 control-selection.
    const sel = r && r['reviewed-controls'] && r['reviewed-controls']['control-selections'];
    if (!Array.isArray(sel) || sel.length < 1)
      e.push(`${rp}.reviewed-controls.control-selections: required (minItems 1)`);
    (Array.isArray(r.findings) ? r.findings : []).forEach((f, j) => {
      const fp = `${rp}.findings[${j}]`;
      if (!UUID_V4_RE.test((f && f.uuid) || '')) e.push(`${fp}.uuid: required UUID`);
      if (!nonEmpty(f && f.title)) e.push(`${fp}.title: required`);
      if (!nonEmpty(f && f.description)) e.push(`${fp}.description: required`);
      const t = f && f.target;
      if (!t || !nonEmpty(t.type) || !nonEmpty(t['target-id']))
        e.push(`${fp}.target: type + target-id required`);
      else if (!t.status || !['satisfied', 'not-satisfied'].includes(t.status.state))
        e.push(`${fp}.target.status.state: satisfied|not-satisfied`);
    });
    (Array.isArray(r.observations) ? r.observations : []).forEach((o, j) => {
      const op = `${rp}.observations[${j}]`;
      if (!UUID_V4_RE.test((o && o.uuid) || '')) e.push(`${op}.uuid: required UUID`);
      if (!nonEmpty(o && o.description)) e.push(`${op}.description: required`);
      if (!Array.isArray(o && o.methods) || o.methods.length < 1)
        e.push(`${op}.methods: required (minItems 1)`);
      if (!isDateTime(o && o.collected)) e.push(`${op}.collected: required ISO dateTime`);
    });
  });
  return e;
}
function validatePoam(doc, label = 'poam') {
  const e = [];
  const poam = doc && doc['plan-of-action-and-milestones'];
  if (!poam) return [`[${label}] plan-of-action-and-milestones: required root`];
  if (!UUID_V4_RE.test(poam.uuid || '')) e.push(`[${label}] uuid: required UUID`);
  e.push(...metadataErrors(poam.metadata, `[${label}] metadata`));
  const systemId = poam['system-id'];
  if (!poam['import-ssp'] && !systemId) {
    e.push(`[${label}]: either import-ssp or system-id is required`);
  }
  if (systemId) {
    if (!nonEmpty(systemId.id)) e.push(`[${label}].system-id.id: required`);
    if (
      systemId['identifier-type'] !== undefined &&
      !/^https?:\/\//.test(systemId['identifier-type'])
    ) {
      e.push(`[${label}].system-id.identifier-type: absolute URI required`);
    }
  }
  const items = Array.isArray(poam['poam-items']) ? poam['poam-items'] : [];
  if (items.length < 1) e.push(`[${label}] poam-items: required (minItems 1)`);
  items.forEach((it, i) => {
    const ip = `[${label}] poam-items[${i}]`;
    if (it.uuid !== undefined && !UUID_V4_RE.test(it.uuid)) e.push(`${ip}.uuid: must be a UUID`);
    if (!nonEmpty(it && it.title)) e.push(`${ip}.title: required`);
    if (!nonEmpty(it && it.description)) e.push(`${ip}.description: required`);
  });
  return e;
}

// ── positive: every bundle member validates against its model ────────────────────
test('B1/B2/B3: the OSCAL bundle and all its members validate', () => {
  const b = buildOscalBundle(EVIDENCE_BUNDLE_MODEL, META)['oscal-bundle'];
  const errors = [
    ...validateCatalog({ catalog: b.catalog }, 'bundle.catalog'),
    ...validateOscal(
      { 'component-definition': b['component-definition'] },
      'bundle.component-definition',
    ),
    ...resourceErrors(
      b['component-definition']['back-matter'] &&
        b['component-definition']['back-matter'].resources,
      'bundle.component-definition.back-matter.resources',
    ),
    ...validateAssessmentResults(
      { 'assessment-results': b['assessment-results'] },
      'bundle.assessment-results',
    ),
    ...(b['plan-of-action-and-milestones']
      ? validatePoam(
          { 'plan-of-action-and-milestones': b['plan-of-action-and-milestones'] },
          'bundle.poam',
        )
      : []),
  ];
  assert.equal(errors.length, 0, `bundle must validate, got:\n${errors.join('\n')}`);
});
test('B3: the bundle carries a hash-pinned evidence back-matter resource (rlink + hash)', () => {
  const cd = buildOscalBundle(EVIDENCE_BUNDLE_MODEL, META)['oscal-bundle']['component-definition'];
  const withHash = cd['back-matter'].resources.filter((r) => r.rlinks && r.rlinks[0].hashes);
  assert.ok(withHash.length >= 1, 'at least one evidence resource with a hash');
  assert.equal(resourceErrors(cd['back-matter'].resources, 'res').length, 0);
});
test('B5: the gate checks the dateTime FORM (not just non-empty) for last-modified / start', () => {
  // A non-ISO string is flagged...
  assert.ok(
    metadataErrors(
      { title: 'x', 'last-modified': 'yesterday', version: '1', 'oscal-version': '1.1.3' },
      'm',
    ).some((e) => /last-modified/.test(e)),
    'flags a non-ISO last-modified',
  );
  // ...and an empty meta.generatedAt (empty last-modified/start) is caught, so the gate
  // gives no false confidence about the pure engine's meta-independent validity.
  const sarErrors = validateAssessmentResults(
    buildOscalAssessmentResults(PROVIDER, { generatedAt: '', documentVersion: 'v1' }),
    'sar-empty-meta',
  );
  assert.ok(
    sarErrors.some((e) => /start|last-modified/.test(e)),
    'flags empty dateTime from empty meta',
  );
});
test('B1: the assessment-results validator REJECTS empty results / missing import-ap (teeth)', () => {
  const broken = {
    'assessment-results': {
      uuid: '00000000-0000-4000-8000-000000000000',
      metadata: { title: 'x', 'last-modified': 't', version: '1', 'oscal-version': '1.1.3' },
      results: [],
    },
  };
  const errors = validateAssessmentResults(broken, 'broken');
  assert.ok(
    errors.some((e) => /import-ap/.test(e)),
    'flags missing import-ap',
  );
  assert.ok(
    errors.some((e) => /results/.test(e)),
    'flags empty results',
  );
});
test('official-conformance: POA&M validator rejects a document without SSP import or system-id', () => {
  const valid = buildOscalPoam(PROVIDER, META);
  assert.ok(valid, 'fixture has an open item');
  const broken = structuredClone(valid);
  delete broken['plan-of-action-and-milestones']['system-id'];
  assert.ok(
    validatePoam(broken, 'missing-system').some((error) => /import-ssp or system-id/.test(error)),
  );
});

test('official-conformance: truncated SHA-256 evidence is rejected and not exported', () => {
  const invalid = {
    ...PROVIDER,
    evidence: {
      'annex:4': {
        refs: [
          {
            id: 'truncated',
            kind: 'test-report',
            label: 'Truncated digest',
            reference: 'grc://dms/TRUNCATED',
            hash: 'sha256:abcd',
          },
        ],
      },
    },
  };
  const component = buildOscalComponentDefinition(invalid, META)['component-definition'];
  assert.equal(
    component['back-matter'].resources.some((resource) =>
      resource.rlinks?.some((rlink) => rlink.href === 'grc://dms/TRUNCATED'),
    ),
    false,
  );
});

// ── conformance constraints of the official NIST 1.1.3 schemas ─────────────────────
// The official NIST OSCAL 1.1.3 JSON schemas are checked with ajv outside this suite; ajv
// is not a dependency, to keep the tree minimal and the license inventory stable. Three
// required constraints of those schemas are encoded structurally below, so a regression
// is caught dependency-free:
//   - result.reviewed-controls with >=1 control-selection,
//   - observation.collected as an ISO dateTime,
//   - props, when present, is never an empty array.
test('official-conformance: assessment-results result carries reviewed-controls + observations are collected', () => {
  const sar = buildOscalAssessmentResults(EVIDENCE_BUNDLE_MODEL, META)['assessment-results'];
  const result = sar.results[0];
  const sel = result['reviewed-controls'] && result['reviewed-controls']['control-selections'];
  assert.ok(
    Array.isArray(sel) && sel.length >= 1,
    'result.reviewed-controls.control-selections has >=1 entry',
  );
  for (const o of result.observations || []) {
    assert.ok(
      isDateTime(o.collected),
      `observation.collected must be an ISO dateTime, got ${o.collected}`,
    );
  }
});
test('official-conformance: props are never empty; unclassified model carries provenance only', () => {
  const cd = buildOscalComponentDefinition({ project: { name: 'X' } }, META)[
    'component-definition'
  ];
  assert.ok(Array.isArray(cd.metadata.props) && cd.metadata.props.length > 0);
  assert.equal(
    cd.metadata.props.some((prop) => prop.name === 'ai-act-risk-class'),
    false,
    'unclassified model must not fabricate a risk-class prop',
  );
  assert.ok(
    cd.metadata.props.some((prop) => prop.name === 'eu-ai-act-content-fingerprint'),
    'standalone provenance remains present even without a classification',
  );
  // Every props array present anywhere in the full bundle is non-empty.
  const b = buildOscalBundle(EVIDENCE_BUNDLE_MODEL, META);
  const emptyProps = [];
  (function walk(node, path) {
    if (Array.isArray(node)) {
      node.forEach((n, i) => walk(n, `${path}[${i}]`));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (k === 'props' && Array.isArray(v) && v.length === 0) emptyProps.push(path);
        else walk(v, `${path}.${k}`);
      }
    }
  })(b, 'bundle');
  assert.equal(emptyProps.length, 0, `no empty props arrays; found at: ${emptyProps.join(', ')}`);
});

// ── Split delivery - every native member is individually valid, ZIP round-trips ──
/** Validate one native member document against its OSCAL model (dispatch by root key). */
function validateMemberDoc(model, doc, label) {
  switch (model) {
    case 'catalog':
      return validateCatalog(doc, label);
    case 'component-definition':
      return [
        ...validateOscal(doc, label),
        ...resourceErrors(
          doc['component-definition']['back-matter'] &&
            doc['component-definition']['back-matter'].resources,
          `${label}.back-matter.resources`,
        ),
      ];
    case 'assessment-results':
      return validateAssessmentResults(doc, label);
    case 'plan-of-action-and-milestones':
      return validatePoam(doc, label);
    default:
      return [`[${label}] unknown OSCAL model "${model}"`];
  }
}

test('B6: every split member is an individually valid native OSCAL 1.1.3 document', () => {
  const members = buildOscalMemberDocuments(EVIDENCE_BUNDLE_MODEL, META);
  assert.ok(members.length >= 3, 'catalog + component-definition + assessment-results at least');
  for (const m of members) {
    // Each member has exactly one native OSCAL root key (no envelope wrapper to strip).
    assert.deepEqual(
      Object.keys(m.doc),
      [m.model],
      `${m.model} member is a single-root native doc`,
    );
    const errors = validateMemberDoc(m.model, m.doc, `split.${m.model}`);
    assert.equal(errors.length, 0, `${m.model} must validate, got:\n${errors.join('\n')}`);
  }
});

test('B6: the split ZIP round-trips - each entry parses back to a valid native OSCAL doc', () => {
  const members = buildOscalMemberDocuments(EVIDENCE_BUNDLE_MODEL, META);
  const entries = members.map((m) => ({
    path: `${m.model}.oscal.json`,
    data: JSON.stringify(m.doc, null, 2),
  }));
  const zip = zipStored(entries, { now: new Date('2026-06-30T09:00:00.000Z') });
  const back = unzipStored(zip);
  assert.equal(back.length, members.length, 'every member survives the ZIP');
  const decoder = new TextDecoder();
  for (const m of members) {
    const entry = back.find((e) => e.path === `${m.model}.oscal.json`);
    assert.ok(entry, `${m.model} present in the ZIP`);
    const parsed = JSON.parse(decoder.decode(entry.data));
    const errors = validateMemberDoc(m.model, parsed, `zip.${m.model}`);
    assert.equal(errors.length, 0, `${m.model} from ZIP must validate, got:\n${errors.join('\n')}`);
    assert.equal(
      JSON.stringify(parsed),
      JSON.stringify(m.doc),
      `${m.model} bytes survive the ZIP unchanged`,
    );
  }
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
