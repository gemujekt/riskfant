#!/usr/bin/env node
import assert from 'node:assert/strict';

import { CONTENT_SOURCES, CONTENT_SOURCES_VERSION } from '../src/data/content-sources.js';
import { listFrameworks } from '../src/data/threats/mappings.js';
import { DECEMBER_12_SOURCES, NOVEMBER_3_SOURCES } from './helpers/eu-ai-act-historical-source-stamps.mjs';
import sourceCatalog from '../src/data/threats/catalog.json' with { type: 'json' };

console.log('Content source registry');

assert.match(
  CONTENT_SOURCES_VERSION,
  /^\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/,
  'content source version should carry a date and may add a same-day evidence revision',
);

// Primary source: https://genai.owasp.org/resource/owasp-top-10-for-llm-applications-2025/
// The official resource page dates the 2025 list to 17 November 2024.
assert.equal(
  CONTENT_SOURCES['owasp-llm-top-10-2025'].publicationDate,
  '2024-11-17',
  'the retired OWASP 2025 family anchor should match the official publication date',
);
// The 2025 list is a historical source; the
// active threat relations cite the 2026 list (one pinned PDF, DOI anchored)
// and MITRE ATLAS content release 2026.09.
assert.equal(CONTENT_SOURCES['owasp-llm-top-10-2025'].supersededBy, 'owasp-llm-top-10-2026');
assert.equal(CONTENT_SOURCES['owasp-llm-top-10-2025'].retiredAt, '2026-10-07');
for (let index = 1; index <= 10; index += 1) {
  const sourceId = `owasp-llm${String(index).padStart(2, '0')}-2025`;
  assert.equal(CONTENT_SOURCES[sourceId], undefined, `${sourceId} is no longer a relation source`);
}
assert.equal(CONTENT_SOURCES['owasp-llm-top-10-2026'].publicationDate, '2026-08-04');
assert.equal(
  CONTENT_SOURCES['owasp-llm-top-10-2026'].sha256,
  'sha256:ef87993a4e50ae9d83b41ff7a3d3e6320a82dfa8d4ec6bf98d0ce264b2e6108e',
);
assert.equal(CONTENT_SOURCES['mitre-atlas-data-v5.6.0'].supersededBy, 'mitre-atlas-2026.09');
assert.equal(CONTENT_SOURCES['mitre-atlas-2026.09'].version, '2026.09');
assert.equal(
  CONTENT_SOURCES['mitre-atlas-2026.09'].sha256,
  'sha256:935efa93e28294432d3e2f537eb94991ef8d1f8c58341cd360ea3321ddb66688',
);
// ATLAS 2026.12 is the cited release; 2026.09 and 2026.10 are historical sources
// that no framework cites.
assert.equal(CONTENT_SOURCES['mitre-atlas-2026.09'].supersededBy, 'mitre-atlas-2026.10');
assert.equal(CONTENT_SOURCES['mitre-atlas-2026.09'].releaseUse, 'historical-context-only');
assert.equal(
  CONTENT_SOURCES['mitre-atlas-2026.10'].sha256,
  'sha256:ac41ee9f99a47084ba5fdfc77ae83a28687e12390240fffeb37df7914ffe142d',
);
assert.equal(CONTENT_SOURCES['mitre-atlas-2026.10'].supersededBy, 'mitre-atlas-2026.12');
assert.equal(CONTENT_SOURCES['mitre-atlas-2026.10'].releaseUse, 'historical-context-only');
assert.equal(
  CONTENT_SOURCES['mitre-atlas-2026.12'].sha256,
  'sha256:bfb8d17d7f9759a56e72cb036815c3d9d167e30d7f49c1165ca8ef1580e7ffe8',
);
for (const superseded of ['mitre-atlas-2026.09', 'mitre-atlas-2026.10'])
  assert.ok(
    listFrameworks().every((framework) => !framework.sourceRefs.includes(superseded)),
    `no framework may cite the superseded release ${superseded}`,
  );

for (const framework of listFrameworks()) {
  assert.ok(
    Array.isArray(framework.sourceRefs) && framework.sourceRefs.length > 0,
    `${framework.id} should pin sourceRefs`,
  );
  for (const sourceRef of framework.sourceRefs) {
    const source = CONTENT_SOURCES[sourceRef];
    assert.ok(source, `${framework.id} sourceRef ${sourceRef} should resolve`);
    assert.ok(source.authority, `${sourceRef} should define authority`);
    assert.ok(source.title, `${sourceRef} should define title`);
    assert.ok(source.version, `${sourceRef} should define version`);
    assert.match(
      source.publicationDate,
      /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/,
      `${sourceRef} should define an ISO publicationDate without inventing unavailable precision`,
    );
    assert.match(source.url, /^https:\/\/.+/i, `${sourceRef} should define official HTTPS URL`);
    assert.ok(
      Array.isArray(source.modules) && source.modules.length > 0,
      `${sourceRef} should define modules`,
    );
    assert.ok(
      Array.isArray(source.evidence) && source.evidence.length > 0,
      `${sourceRef} should define evidence notes`,
    );
  }
}

for (const required of [
  'nist-ai-rmf-core',
  'nist-ai-600-1',
  'nist-ai-100-2e2025',
  'iso-iec-23894-2023',
  'mitre-atlas-data-v5.6.0',
  'bsi-ai-cyber-threat-landscape-2024',
  'bsi-generative-ai-models-2025',
  'enisa-cybersecurity-ai-standardisation-2023',
  'enisa-multilayer-ai-cybersecurity-2023',
  'edpb-opinion-28-2024-ai-models',
  'dsk-muss-liste-art35-4',
  'eu-ai-act-art-113',
  'ec-ai-act-ai-literacy-faq-2025',
  'ec-ai-act-page-2026-05',
  'ec-ip-26-1024',
  'eu-ai-act-digital-omnibus-signed-final-2026',
  'eu-ai-act-digital-omnibus-oj',
  'ep-oeil-digital-omnibus-ai-2026',
  'ec-ai-system-definition-guidelines-2025',
  'ec-ai-act-prohibited-practices-guidelines-2025',
  'ec-ai-act-gpai-guidelines-2025',
  'ec-ai-act-gpai-code-2025',
  'ec-ai-act-gpai-code-adequacy-2025',
  'ec-ai-act-gpai-code-faq-2026',
  'ec-ai-act-gpai-training-summary-template-2025',
  'ec-ai-act-transparency-code-2026',
  'ec-ai-act-transparency-code-signing-faq-2026',
  'ec-ai-act-transparency-eu-icons-2026',
  'ec-ai-act-transparency-code-opinion-2026',
  'ai-board-transparency-code-assessment-2026',
  'ec-ai-act-art50-guidelines-2026',
  'ec-ai-act-art50-faq-2026',
  'ec-ai-act-article-112-review-report-2026',
]) {
  assert.ok(CONTENT_SOURCES[required], `${required} should be pinned`);
}

const dskMustList = CONTENT_SOURCES['dsk-muss-liste-art35-4'];
assert.equal(dskMustList.version, 'Version 1.1');
assert.equal(dskMustList.publicationDate, '2018-10-17');
assert.equal(dskMustList.bindingLevel, 'art35-4-supervisory-list');
assert.match(dskMustList.url, /datenschutzkonferenz-online\.de\/media\/ah\/.*Muss-Liste/i);

assert.equal(
  CONTENT_SOURCES['eu-ai-act-digital-omnibus-signed-final-2026'].bindingLevel,
  'informational-official',
  'the signed final text must remain historical after Official Journal publication',
);
const omnibusOj = CONTENT_SOURCES['eu-ai-act-digital-omnibus-oj'];
assert.equal(omnibusOj.version, 'Regulation (EU) 2026/1744; CELEX 32026R1744');
assert.equal(omnibusOj.sourceStatus, 'official-journal-publication');
assert.equal(omnibusOj.bindingLevel, 'binding-amending-law');
assert.equal(omnibusOj.ojPublicationDate, '2026-07-24');
assert.equal(omnibusOj.entryIntoForce, '2026-07-27');
assert.equal(omnibusOj.activationMode, 'static-in-force');
assert.deepEqual(
  omnibusOj.artifacts.map(({ language, sha256 }) => [language, sha256]),
  [
    ['de', 'cbb0793bae7751c7ee94176a20e893039708762ea021e367317c18ce021df1d1'],
    ['en', '0bea4d808256b08275777949ba9cb3c70b7d02e4ebb3ac9b205671b1f552d386'],
  ],
);

assert.equal(CONTENT_SOURCES['eu-ai-act-2024-1689'].sourceClass, 'primary-legal-text');
assert.equal(CONTENT_SOURCES['eu-ai-act-2024-1689'].sourceStatus, 'official-primary-source');
assert.equal(CONTENT_SOURCES['eu-ai-act-2024-1689'].verifiedAt, '2026-12-12');
assert.equal(NOVEMBER_3_SOURCES['eu-ai-act-2024-1689'].verifiedAt, '2026-10-24');
assert.equal(CONTENT_SOURCES['eu-ai-act-art-113'].sourceClass, 'official-consolidation-guidance');
assert.equal(CONTENT_SOURCES['eu-ai-act-art-113'].verifiedAt, '2026-12-12');
assert.equal(NOVEMBER_3_SOURCES['eu-ai-act-art-113'].verifiedAt, '2026-10-07');
assert.equal(omnibusOj.verifiedAt, '2026-12-12');
assert.equal(NOVEMBER_3_SOURCES['eu-ai-act-digital-omnibus-oj'].verifiedAt, '2026-10-24');
const NOVEMBER_3_REVERIFIED = Object.entries(NOVEMBER_3_SOURCES).filter(
  ([, source]) => source.verifiedAt === '2026-11-03',
);
assert.equal(NOVEMBER_3_REVERIFIED.length, 6);
for (const [sourceRef, source] of NOVEMBER_3_REVERIFIED) {
  assert.equal(source.reviewBy, '2027-02-01', `${sourceRef} review date`);
}
const DECEMBER_12_REVERIFIED = Object.entries(DECEMBER_12_SOURCES).filter(
  ([, source]) => source.verifiedAt === '2026-12-12',
);
assert.equal(DECEMBER_12_REVERIFIED.length, 20);
// The register is part of the application and its exports: its evidence states facts about the
// source, never notes about how or when somebody checked it. The date of the last check is a field.
const WORKING_NOTE =
  /\b(?:re-?verified|re-?checked|re-?hash(?:ed)?|adversarial|independent checks?|previous review|next review|review cadence|record kept|internet archive|must be updated|can be kept|registered version label|pinned|attestations? (?:stay|are)|product (?:release|texts?)|threat reference evidence|bot protection|HTTP \d{3}|refs\/|outdated)\b/i;
for (const [sourceRef, source] of Object.entries(CONTENT_SOURCES)) {
  for (const line of source.evidence || []) {
    assert.doesNotMatch(line, WORKING_NOTE, `${sourceRef}: ${line}`);
  }
}
assert.match(
  CONTENT_SOURCES['ec-ai-act-art50-guidelines-2026'].evidence.join(' '),
  /adopted on 5 November 2026 as Communication C\(2026\) 7702 final.*12 November 2026 \(C\/2026\/6005/,
  'the formal adoption of the Article 50 guidelines must be recorded',
);
assert.match(
  CONTENT_SOURCES['ec-ai-act-prohibited-practices-guidelines-2025'].evidence.join(' '),
  /draft addendum \(document 135633\).*8 January 2027/,
  'the draft addendum on the new Article 5 prohibitions must be recorded',
);
assert.equal(CONTENT_SOURCES['ep-oeil-digital-omnibus-ai-2026'].verifiedAt, '2026-10-07');
assert.match(
  CONTENT_SOURCES['eu-ai-act-2024-1689'].evidence.join(' '),
  /^Official document.*Regulation \(EU\) 2026\/1744/,
  'the overlay must append to, not replace, the evidence of the reviewed document',
);
assert.match(
  omnibusOj.evidence.join(' '),
  /OJ L 2026\/90810.*Ungeachtet des Absatzes 1a/,
  'the 29 September 2026 corrigendum of Regulation (EU) 2026\/1744 must be recorded',
);
assert.equal('evidenceAppend' in CONTENT_SOURCES['eu-ai-act-2024-1689'], false);
const highRiskDraft = CONTENT_SOURCES['ec-ai-act-high-risk-draft-guidelines-2026'];
assert.equal(highRiskDraft.verifiedAt, '2026-12-12');
assert.equal(highRiskDraft.consultationEndDate, '2026-07-23');
assert.equal(highRiskDraft.reviewBy, '2026-12-26');
assert.equal(
  CONTENT_SOURCES['eu-ai-act-digital-omnibus-signed-final-2026'].ojPublicationDate,
  '2026-07-24',
);

for (const voluntarySource of [
  'ec-ai-act-transparency-code-2026',
  'ec-ai-act-transparency-code-signing-faq-2026',
  'ec-ai-act-transparency-code-opinion-2026',
  'ai-board-transparency-code-assessment-2026',
]) {
  assert.equal(
    CONTENT_SOURCES[voluntarySource].bindingLevel,
    'voluntary-non-conclusive',
    `${voluntarySource} must not be represented as binding or conclusive proof`,
  );
  assert.equal(
    CONTENT_SOURCES[voluntarySource].releaseUse,
    'implementation-support-only',
    `${voluntarySource} must remain an implementation-support source`,
  );
}

const transparencySigningFaq = CONTENT_SOURCES['ec-ai-act-transparency-code-signing-faq-2026'];
assert.equal(transparencySigningFaq.initialSignatoryListDeadline, '2026-07-27T18:00:00+02:00');
assert.equal(transparencySigningFaq.signingRemainsOpenAfterDeadline, true);
assert.equal(transparencySigningFaq.version, 'last-updated-2026-07-29');
assert.equal(transparencySigningFaq.verifiedAt, '2026-12-12');
assert.equal(transparencySigningFaq.reviewBy, '2027-02-01');
assert.deepEqual(transparencySigningFaq.codeSections, ['section-1-provider', 'section-2-deployer']);
assert.match(transparencySigningFaq.evidence.join(' '), /may still sign later/i);

const transparencyIcons = CONTENT_SOURCES['ec-ai-act-transparency-eu-icons-2026'];
// Source page edited editorially on 6 Aug, 10 Aug
// and 24 Sep 2026; optional use, Section 2 and icon files are unchanged.
assert.equal(transparencyIcons.version, 'last-updated-2026-09-24');
assert.equal(transparencyIcons.verifiedAt, '2026-12-12');
assert.equal(transparencyIcons.reviewBy, '2027-02-01');
assert.deepEqual(transparencyIcons.codeSections, ['section-2-deployer']);
assert.match(transparencyIcons.evidence.join(' '), /deployers.*Section 2/i);
assert.match(transparencyIcons.evidence.join(' '), /does not.*legal compliance/i);

const finalArticle50Guidelines = CONTENT_SOURCES['ec-ai-act-art50-guidelines-2026'];
assert.equal(finalArticle50Guidelines.version, 'C(2026) 7702 final, C/2026/6005');
assert.equal(finalArticle50Guidelines.adoptionDate, '2026-11-05');
assert.equal(finalArticle50Guidelines.publicationDate, '2026-11-12');
assert.equal(finalArticle50Guidelines.ojPublicationDate, '2026-11-12');
assert.equal(finalArticle50Guidelines.applicableFrom, '2026-08-02');
assert.equal(finalArticle50Guidelines.url, 'https://eur-lex.europa.eu/eli/C/2026/6005/oj');
assert.deepEqual(
  finalArticle50Guidelines.supersededVersions.map(({ version, sha256 }) => [version, sha256]),
  [
    [
      'C(2026) 5054 final',
      '30861fc5de31205846f023068069c92fabc7271ebeac6af7bef68b97f0a33f66',
    ],
  ],
);
assert.equal(finalArticle50Guidelines.sourceStatus, 'final-official-guidance');
assert.equal(finalArticle50Guidelines.releaseUse, 'implementation-support-only');
assert.equal(finalArticle50Guidelines.bindingLevel, 'informational-official');
assert.equal(finalArticle50Guidelines.verifiedAt, '2026-12-22');
assert.equal(finalArticle50Guidelines.reviewBy, '2027-02-01');
assert.equal(
  finalArticle50Guidelines.artifactUrl,
  'https://ec.europa.eu/newsroom/dae/redirection/document/131215',
);
assert.equal(
  finalArticle50Guidelines.sha256,
  '9198d83876dcdffadce77078a468a426cb2fb9859aefcb6080aee6f9fe089bf3',
);
assert.match(finalArticle50Guidelines.evidence.join(' '), /non-binding/i);

const article50Faq = CONTENT_SOURCES['ec-ai-act-art50-faq-2026'];
assert.equal(article50Faq.version, 'last-updated-2026-07-24');
assert.equal(article50Faq.publicationDate, '2026-07-20');
assert.equal(article50Faq.sourceStatus, 'current-official-faq');
assert.equal(article50Faq.releaseUse, 'implementation-support-only');
assert.equal(article50Faq.bindingLevel, 'informational-official');
assert.equal(article50Faq.verifiedAt, '2026-12-12');
assert.equal(article50Faq.reviewBy, '2027-02-01');

const aiLiteracyFaq = CONTENT_SOURCES['ec-ai-act-ai-literacy-faq-2025'];
assert.equal(aiLiteracyFaq.version, 'last-updated-2026-07-27');
assert.equal(aiLiteracyFaq.verifiedAt, '2026-12-12');
assert.equal(aiLiteracyFaq.reviewBy, '2027-02-01');
assert.equal(aiLiteracyFaq.sourceStatus, 'current-official-faq');
assert.equal(aiLiteracyFaq.bindingLevel, 'informational-official');
assert.match(aiLiteracyFaq.evidence.join(' '), /does not impose.*mandatory training/i);

for (const [sourceRef, artifactUrl, sha256] of [
  [
    'ec-ai-act-transparency-code-2026',
    'https://ec.europa.eu/newsroom/dae/redirection/document/129555',
    '7bd22c5a3c56eaefda27a5bf7a6118198ef2a9c9255241bd97abf7cdedf9bc28',
  ],
  [
    'ec-ai-act-transparency-code-opinion-2026',
    'https://ec.europa.eu/newsroom/dae/redirection/document/130913',
    'e9b85373cde28a6081fab307fa17fa4c90c2560a1c9a145fb461f696bca424ce',
  ],
  [
    'ai-board-transparency-code-assessment-2026',
    'https://ec.europa.eu/newsroom/dae/redirection/document/130916',
    'a01d832e0d4b10ebb66d27d0e8cf621aabb18aa56e5c24d39d6b4000a9adfcd2',
  ],
  [
    'ec-ai-act-article-112-review-report-2026',
    'https://ec.europa.eu/newsroom/dae/redirection/document/128788',
    '04229d96c765f1193e212ba5b545fdb5a7d47ba15dc2f8e1f38d54c665a92255',
  ],
]) {
  assert.equal(CONTENT_SOURCES[sourceRef].artifactUrl, artifactUrl);
  assert.equal(CONTENT_SOURCES[sourceRef].sha256, sha256);
}
assert.equal(
  CONTENT_SOURCES['ec-ai-act-article-112-review-report-2026'].bindingLevel,
  'informational-official',
);
assert.match(
  CONTENT_SOURCES['ec-ai-act-article-112-review-report-2026'].evidence.join(' '),
  /not binding law/i,
);

const supersededArticle50Draft = CONTENT_SOURCES['ec-ai-act-art50-draft-guidelines-2026'];
assert.equal(supersededArticle50Draft.sourceStatus, 'superseded-draft');
assert.equal(supersededArticle50Draft.releaseUse, 'historical-context-only');
assert.equal(supersededArticle50Draft.reviewBy, '2026-07-20');
assert.equal(supersededArticle50Draft.retiredAt, '2026-07-20');
assert.equal(supersededArticle50Draft.supersededBy, 'ec-ai-act-art50-guidelines-2026');

const definitionGuidelines = CONTENT_SOURCES['ec-ai-system-definition-guidelines-2025'];
assert.equal(definitionGuidelines.version, 'C(2025) 5053 final');
assert.equal(definitionGuidelines.publicationDate, '2025-07-29');
assert.equal(
  definitionGuidelines.sha256,
  'fe39f41d061184a913c32f1f92aaaa30a096858fa168c6053e22a19eef58910e',
);
assert.equal(
  definitionGuidelines.artifactUrl,
  'https://ec.europa.eu/newsroom/dae/redirection/document/112455',
);
assert.deepEqual(definitionGuidelines.supersededVersions, [
  {
    version: 'C(2025) 924 final',
    publicationDate: '2025-02-06',
    status: 'superseded-by-revised-communication',
  },
]);

const prohibitedGuidelines = CONTENT_SOURCES['ec-ai-act-prohibited-practices-guidelines-2025'];
assert.equal(prohibitedGuidelines.version, 'C(2025) 5052 final');
assert.equal(prohibitedGuidelines.publicationDate, '2025-07-29');
assert.equal(
  prohibitedGuidelines.sha256,
  '298bf8677884b333fae6d5f84aac947f45a59dff6027ca038ba08615092fd82f',
);
assert.equal(
  prohibitedGuidelines.artifactUrl,
  'https://ec.europa.eu/newsroom/dae/redirection/document/112367',
);
assert.deepEqual(prohibitedGuidelines.supersededVersions, [
  {
    version: 'C(2025) 884 final',
    publicationDate: '2025-02-04',
    status: 'superseded-by-revised-communication',
  },
]);

const gpaiGuidelines = CONTENT_SOURCES['ec-ai-act-gpai-guidelines-2025'];
assert.equal(gpaiGuidelines.version, 'C(2025) 7719 final');
assert.equal(gpaiGuidelines.publicationDate, '2025-11-19');
assert.equal(
  gpaiGuidelines.sha256,
  '13481bd90108505c477165c8aefb13dbe7a83847bad0e983e09115f78aeefe78',
);
assert.equal(
  gpaiGuidelines.artifactUrl,
  'https://ec.europa.eu/newsroom/dae/redirection/document/118340',
);

const gpaiTrainingSummary = CONTENT_SOURCES['ec-ai-act-gpai-training-summary-template-2025'];
assert.equal(gpaiTrainingSummary.version, 'C(2025) 8311 final');
assert.equal(gpaiTrainingSummary.publicationDate, '2025-12-05');
assert.equal(
  gpaiTrainingSummary.sha256,
  'be6cdf10131c3fd9eb9265e592b23609fd7df2d2c9692517017f739188d408be',
);
assert.equal(
  gpaiTrainingSummary.artifactUrl,
  'https://ec.europa.eu/newsroom/dae/redirection/document/118480',
);

const gpaiCode = CONTENT_SOURCES['ec-ai-act-gpai-code-2025'];
assert.deepEqual(
  gpaiCode.artifacts.map((artifact) => artifact.id),
  ['copyright', 'safety-security', 'transparency'],
  'GPAI Code chapter artifacts must remain in stable id order',
);
assert.deepEqual(
  gpaiCode.artifacts.map(({ id, sha256 }) => [id, sha256]),
  [
    ['copyright', 'cdb3c117e8e51282ab61fad8af9d5cd1acaf1773a5eadce178c3d10498ca864a'],
    ['safety-security', 'd879f9b54c6068aae57ebaead9d90ddaa46f2503312b9185367a724fa8da2f4a'],
    ['transparency', '407e3a0a66327847a4bddb811fe619c8a588892ec451d23435d06485c20a4cf8'],
  ],
);
assert.equal(
  CONTENT_SOURCES['ec-ai-act-gpai-code-adequacy-2025'].bindingLevel,
  'voluntary-non-conclusive',
);
assert.equal(CONTENT_SOURCES['ec-ai-act-gpai-code-faq-2026'].version, 'last-updated-2026-07-20');
assert.match(
  CONTENT_SOURCES['ec-ai-act-gpai-code-faq-2026'].evidence.join(' '),
  /not the source of finality/i,
);

for (const draftOrPolitical of ['ec-ip-26-1024', 'ec-ai-act-high-risk-draft-guidelines-2026']) {
  assert.equal(
    CONTENT_SOURCES[draftOrPolitical].releaseUse,
    'review-only-context',
    `${draftOrPolitical} must be marked review-only`,
  );
}

for (const threat of sourceCatalog.threats || []) {
  const euAiActRefs = threat.mappings?.euAiAct || [];
  for (const ref of euAiActRefs) {
    assert.doesNotMatch(
      String(ref),
      /\b(GDPR|DSGVO|EDPB|EDSA)\b/i,
      `${threat.id} must not mix privacy-law refs into euAiAct`,
    );
  }
}

for (const threatId of ['T-015', 'T-016', 'T-017', 'T-042']) {
  const nistMappings =
    sourceCatalog.threats.find((threat) => threat.id === threatId)?.mappings?.nist || [];
  assert(
    nistMappings.includes('MEASURE 2.10'),
    `${threatId} must carry the official privacy measurement identifier`,
  );
  assert(
    !nistMappings.includes('MEASURE 2.11'),
    `${threatId} privacy mapping must not drift to the fairness/bias outcome`,
  );
}

console.log('\nContent source registry tests passed');
