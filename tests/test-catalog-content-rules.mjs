#!/usr/bin/env node
// Content rules of the threat catalogue: legal articles that a text names, relations without a
// second "see also", titles and effects of measures and the wording of NIST outcomes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { getMitigationClassification } from '../src/data/threats/mitigation-classifications.js';
import { threatRelationRationale } from '../src/data/threats/relation-rationales.js';

const json = (file) => JSON.parse(readFileSync(new URL(`../src/data/threats/${file}`, import.meta.url), 'utf8'));
const { threats } = json('catalog.json');
const evidence = json('reference-evidence.json');
const active = threats.filter((threat) => threat.status !== 'retired');
const byId = new Map(threats.map((threat) => [threat.id, threat]));
const textOf = (threat, lang) =>
  ['summaryKey', 'descriptionKey', 'impactKey'].map((key) => (lang === 'de' ? de : en)[threat[key]] || '').join(' ');

// Article 15(5), third subparagraph, of Regulation (EU) 2024/1689 names these attacks. A text that
// names one of them together with the AI Act carries the article.
const AI_ACT = /EU AI Act|KI-Verordnung|AI Act/;
const ATTACKS =
  /Datenvergiftung|Modellvergiftung|adversarial examples|model evasion|data poisoning|model poisoning/;
for (const threat of active)
  for (const lang of ['de', 'en'])
    for (const sentence of textOf(threat, lang).split(/(?<=[.;]) /))
      if (AI_ACT.test(sentence) && ATTACKS.test(sentence))
        assert.ok(
          threat.mappings.euAiAct?.some((clause) => clause.includes('15(5)')),
          `${threat.id} (${lang}) names an attack of Article 15(5) without the reference`,
        );
for (const id of ['T-002', 'T-003', 'T-004', 'T-005', 'T-006', 'T-008', 'T-015'])
  assert.ok(byId.get(id).mappings.euAiAct.includes('Article 15(5)'), `${id}: Article 15(5)`);
// The first subparagraph covers attempts by third parties to alter the use or the outputs of the
// system. Instructions planted in content that the system reads are such attempts.
for (const id of ['T-010', 'T-036', 'T-037', 'T-039', 'T-046'])
  assert.ok(byId.get(id).mappings.euAiAct.includes('Article 15(5)'), `${id}: Article 15(5)`);

// A text that names a law carries at least one of its articles. T-001, T-018, T-019 and T-043 name the
// GDPR only as a general consequence.
const GDPR_GENERAL = new Set(['T-001', 'T-018', 'T-019', 'T-043']);
const hasArticle = (clauses) => (clauses || []).some((clause) => clause.startsWith('Article'));
for (const threat of active)
  for (const lang of ['de', 'en']) {
    const text = textOf(threat, lang);
    if (AI_ACT.test(text))
      assert.ok(hasArticle(threat.mappings.euAiAct), `${threat.id} (${lang}) names the AI Act without an article`);
    if (/DSGVO|GDPR/.test(text) && !GDPR_GENERAL.has(threat.id))
      assert.ok(hasArticle(threat.mappings.gdpr), `${threat.id} (${lang}) names the GDPR without an article`);
  }

// Systems related to products under Annex I, Section B are exempt from the high-risk obligations
// (Article 2(2)). A note on legal applicability that names the start date for Annex I says so.
const applicabilityNotes = [
  ...evidence.relations.filter(({ frameworkId }) => frameworkId === 'euAiAct').map((relation) => relation.applicability),
  ...threats.flatMap((threat) => (threat.mappingApplicability?.euAiAct || []).map(({ appliesWhen }) => appliesWhen)),
];
for (const note of applicabilityNotes) {
  if (/2\. August 2028/.test(note.de)) assert.match(note.de, /Anhang I Abschnitt [AB].*\(Art\. 2 Abs\. 2\)/);
  if (/2 August 2028/.test(note.en)) assert.match(note.en, /Annex I, Section [AB] \(Article 2\(2\)\)/);
}

// Tests of the filters against abuse material run without generation, and hits have a legally
// clarified procedure: neither step may create, obtain or pass on prohibited material.
const { mitigations: details, threatContext } = json('mitigation-info-details.json');
for (const [id, lang, rule] of [
  ['T-054.mit.5', 'de', /Erzeugung ist dabei abgeschaltet/],
  ['T-054.mit.5', 'en', /Generation is switched off/],
  ['T-054.mit.4', 'de', /vorab rechtlich geklärten Ablauf/],
  ['T-054.mit.4', 'en', /legally clarified in advance/],
])
  assert.match(details[id][lang].what, rule, `${id} (${lang})`);
for (const [lang, rule] of [
  ['de', /nur bei abgeschalteter Erzeugung/],
  ['en', /only with generation switched off/],
])
  assert.match(threatContext['T-054'][lang].implementation.join(' '), rule, `T-054 (${lang})`);

// "See also" says that two threats have no other relation of content. Shared mitigations are a
// statement about measures and may stand next to it.
const CONTENT_RELATIONS = new Set(['specializes', 'split-from', 'enables', 'overlaps']);
for (const threat of threats) {
  const relations = threat.relations || [];
  for (const { targetId } of relations.filter(({ type }) => type === 'see-also')) {
    const other = [...relations, ...(byId.get(targetId)?.relations || []).filter((r) => r.targetId === threat.id)].filter(
      (r) => (r.targetId === targetId || r.targetId === threat.id) && CONTENT_RELATIONS.has(r.type),
    );
    assert.deepEqual(other, [], `${threat.id} and ${targetId}: "see also" next to another relation`);
  }
  for (const { type, targetId } of relations)
    for (const lang of ['de', 'en'])
      assert.ok(
        threatRelationRationale({ sourceId: threat.id, type, targetId }, lang),
        `${threat.id} ${type} ${targetId}: no rationale (${lang})`,
      );
}

// A correction, incident or escalation process reduces or repairs a consequence.
const REACTIVE = ['impact-limiting', 'corrective', 'restorative'];
for (const threat of active)
  for (const mitigation of threat.recommendedMitigations.filter(({ status }) => status !== 'retired')) {
    const label = de[mitigation.labelKey];
    const { effects } = getMitigationClassification(mitigation.id, 'de', { label });
    if (/^(?:Korrektur|Notfall|Eskalation|Bereinigung)/.test(label))
      assert.ok(effects.some((effect) => REACTIVE.includes(effect)), `${mitigation.id}: ${effects}`);
  }

// `type` names the main effect of a mitigation and is one of the effects that the application shows.
// The details of a mitigation are shown only under the title they were written for.
for (const threat of active)
  for (const { id, type, labelKey } of threat.recommendedMitigations.filter(({ status }) => status !== 'retired')) {
    const { effects } = getMitigationClassification(id, 'de', { label: de[labelKey] });
    const expected = type === 'reactive' ? REACTIVE : [type];
    assert.ok(effects.some((effect) => expected.includes(effect)), `${id}: ${type}, but ${effects}`);
    assert.deepEqual([details[id].de.title, details[id].en.title], [de[labelKey], en[labelKey]], id);
  }

// "enables" follows the descriptions: a threat that a description names as the way into another one is
// linked to it, and a case that a description assigns to another threat is no link of its own.
const enables = (from, to) => byId.get(from).relations.find(({ type, targetId }) => type === 'enables' && targetId === to);
const LINKED = [
  ['T-010', 'T-036'], ['T-046', 'T-036'], ['T-036', 'T-017'], ['T-003', 'T-006'], ['T-004', 'T-006'], ['T-005', 'T-006'],
  ['T-019', 'T-017'], ['T-010', 'T-018'], ['T-009', 'T-016'], ['T-011', 'T-023'], ['T-011', 'T-027'], ['T-045', 'T-048'],
  ['T-044', 'T-007'], ['T-044', 'T-012'], ['T-012', 'T-009'], ['T-001', 'T-007'], ['T-067', 'T-007'],
];
for (const [from, to] of LINKED) assert.ok(enables(from, to)?.strength, `${from} enables ${to}`);
const SAME_MATTER = [['T-018', 'T-019'], ['T-042', 'T-016'], ['T-045', 'T-016'], ['T-044', 'T-015'], ['T-062', 'T-006'], ['T-053', 'T-033']];
for (const [from, to] of SAME_MATTER) assert.ok(!enables(from, to), `${from} does not enable ${to}`);
// T-017 leaves the theft of the model itself to T-007, so no reason names it.
for (const threat of active)
  for (const lang of ['de', 'en'])
    if (enables(threat.id, 'T-017'))
      assert.doesNotMatch(threatRelationRationale({ sourceId: threat.id, type: 'enables', targetId: 'T-017' }, lang), /Modelle\b|Gewichte|\bmodels\b|[Ww]eights/, `${threat.id} (${lang})`);

// NIST outcomes have no separate title; the catalogue quotes their official wording.
for (const [id, reference] of Object.entries(evidence.references))
  if (reference.documentId === 'nist-ai-rmf-1.0')
    assert.ok(reference.officialTitle && !reference.officialShortContent, `${id}: official wording missing`);

console.log(`Catalogue content rules: ok (${active.length} threats)`);
