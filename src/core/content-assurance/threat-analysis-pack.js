/**
 * @file core/content-assurance/threat-analysis-pack.js
 * @module src/core/content-assurance/threat-analysis-pack
 */

import defaultCatalog from '../../data/threats/catalog.json' with { type: 'json' };
import {
  buildContentQualityModel,
  buildContentQualityStatements,
  buildThreatAuditModel,
} from '../../data/threats/audit-model.js';
import {
  PROFILE_HIDDEN_BASELINE_IDS,
  PROFILE_HIDDEN_BASELINE_VERSION,
  SCOPE_GATE_RULES,
  THREAT_PROFILES,
  THREAT_PROFILE_VERSION,
} from '../../data/threats/profiles.js';
import SYSTEM_PROFILE_RULES from '../../data/threats/system-profile-rules.json' with { type: 'json' };
import { getMitigationClassification } from '../../data/threats/mitigation-classifications.js';
import { I18N } from '../../i18n/index.js';
import { createContentPack, createGate, uniqueValues } from './contract.js';
import { CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT } from './constants.js';

// .2: the identity also covers the system-profile
// rules and the mitigation classifications.
const THREAT_APPROVAL_CONTENT_IDENTITY_VERSION = '2026.11-threat-approval-content-identity.2';
const CANONICAL_CONTENT_LANGUAGES = Object.freeze(['de', 'en']);

function itemTypeFromStatement(statementType) {
  const type = String(statementType || '');
  if (type.includes('mapping')) return 'mapping';
  if (type.includes('mitigation')) return 'mitigation';
  if (type.includes('profile')) return 'profile-decision';
  if (type.includes('proposal')) return 'review-proposal';
  return 'threat-statement';
}

function normalizeText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalTranslate(language) {
  const primary = I18N[language] || {};
  const fallback = I18N.en || {};
  return (key) => {
    if (!key) return '';
    const value = primary[key];
    if (value !== undefined && value !== '') return value;
    const fallbackValue = fallback[key];
    return fallbackValue !== undefined && fallbackValue !== '' ? fallbackValue : key;
  };
}

function contentItems(statements) {
  return statements.map((statement) => ({
    id: statement.statementId,
    type: itemTypeFromStatement(statement.statementType),
    moduleId: 'threat-analysis',
    frameworkTrack: statement.frameworkTrack,
    title: statement.statementType,
    text: statement.statement,
    value: statement.newValue,
    legalRefs: [],
    affectedIds: statement.affectedIds,
    sourceRefs: statement.sourceRefs,
    reviewStatus: statement.reviewStatus,
    changeId: statement.changeId,
  }));
}

/**
 * Project the actual user-relevant text fields that need approval. Keeping
 * this projection independent of the selected UI language allows one approval
 * fingerprint to cover both DE and EN without dropping either language.
 */
export function threatPackRenderedContentProjection(items = [], changeRecords = []) {
  return {
    items: items.map((item) => ({
      id: normalizeText(item.id),
      type: normalizeText(item.type),
      titleKey: normalizeText(item.titleKey),
      title: normalizeText(item.title),
      textKey: normalizeText(item.textKey),
      text: normalizeText(item.text),
      value: normalizeText(item.value),
    })),
    changeRecords: changeRecords.map((record) => ({
      changeId: normalizeText(record.changeId),
      statementId: normalizeText(record.statementId),
      statementType: normalizeText(record.statementType),
      oldValue: normalizeText(record.oldValue),
      newValue: normalizeText(record.newValue),
      rationale: normalizeText(record.rationale),
    })),
  };
}

function changeRecordsFromStatements(statements) {
  return statements.map((statement) => ({
    changeId: statement.changeId,
    statementId: statement.statementId,
    statementType: statement.statementType,
    oldValue: statement.oldValue,
    newValue: statement.newValue,
    rationale: statement.statement,
  }));
}

function referencedThreatTranslationKeys(catalog) {
  return uniqueValues(
    (catalog?.threats || []).flatMap((threat) => [
      threat.nameKey,
      threat.descKey,
      threat.summaryKey,
      threat.descriptionKey,
      threat.impactKey,
      threat.exampleKey,
      ...(threat.recommendedMitigations || []).map((mitigation) => mitigation.labelKey),
    ]),
  ).sort();
}

function localizedThreatCopy(catalog) {
  return Object.fromEntries(
    referencedThreatTranslationKeys(catalog).map((key) => [
      key,
      {
        de: normalizeText(I18N.de?.[key]),
        en: normalizeText(I18N.en?.[key]),
      },
    ]),
  );
}

function jsonSnapshot(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Type, secondary types, effects, levels and rendered rationale (DE/EN) of
 * every catalogue mitigation, retired ones included. A changed classification
 * moves the approval fingerprint.
 */
function mitigationClassificationIdentity(catalog) {
  const mitigations = (catalog?.threats || []).flatMap(
    (threat) => threat.recommendedMitigations || [],
  );
  return Object.fromEntries(
    mitigations
      .map((mitigation) => String(mitigation.id || ''))
      .filter(Boolean)
      .sort()
      .map((id) => {
        const labelKey = mitigations.find((mitigation) => mitigation.id === id)?.labelKey;
        return [
          id,
          Object.fromEntries(
            CANONICAL_CONTENT_LANGUAGES.map((language) => [
              language,
              jsonSnapshot(
                getMitigationClassification(id, language, {
                  label: normalizeText(I18N[language]?.[labelKey]),
                }) ?? null,
              ),
            ]),
          ),
        ];
      }),
  );
}

function buildCanonicalThreatApprovalContentIdentity(catalog, options = {}) {
  const { language: _language, translate: _translate, ...stableOptions } = options;
  const languages = Object.fromEntries(
    CANONICAL_CONTENT_LANGUAGES.map((language) => {
      const statements = buildContentQualityStatements(catalog, {
        ...stableOptions,
        language,
        translate: canonicalTranslate(language),
      });
      return [
        language,
        threatPackRenderedContentProjection(
          contentItems(statements),
          changeRecordsFromStatements(statements),
        ),
      ];
    }),
  );

  return {
    schemaVersion: THREAT_APPROVAL_CONTENT_IDENTITY_VERSION,
    languages,
    localizedThreatCopy: localizedThreatCopy(catalog),
    catalog: jsonSnapshot(catalog || {}),
    profiles: jsonSnapshot({
      version: THREAT_PROFILE_VERSION,
      hiddenBaselineVersion: PROFILE_HIDDEN_BASELINE_VERSION,
      definitions: THREAT_PROFILES,
      hiddenBaselineIds: PROFILE_HIDDEN_BASELINE_IDS,
      scopeGateRules: SCOPE_GATE_RULES,
    }),
    systemProfileRules: jsonSnapshot(SYSTEM_PROFILE_RULES),
    mitigationClassifications: mitigationClassificationIdentity(catalog),
  };
}

export function buildThreatAnalysisContentPack(catalog = defaultCatalog, options = {}) {
  const contentLocale = options.language === 'en' ? 'en' : 'de';
  const resolvedOptions = {
    ...options,
    language: contentLocale,
    translate:
      typeof options.translate === 'function'
        ? options.translate
        : canonicalTranslate(contentLocale),
  };
  const quality = buildContentQualityModel(catalog, resolvedOptions);
  const audit = buildThreatAuditModel(catalog, resolvedOptions);
  const items = contentItems(quality.statements);

  const gates = [
    ...quality.gates.map((gate) =>
      createGate(`threat-analysis.${gate.id}`, gate.label, gate.failures, {
        sourceGateId: gate.id,
      }),
    ),
    createGate(
      'threat-analysis.audit-coverage',
      'Threat pack covers all canonical threats, mitigations, mappings and profile decisions.',
      [
        audit.counts.threats === audit.threats.length ? '' : `threats:${audit.counts.threats}`,
        audit.counts.mitigations === audit.controls.length
          ? ''
          : `mitigations:${audit.controls.length}/${audit.counts.mitigations}`,
        audit.counts.mappings === audit.mappings.length
          ? ''
          : `mappings:${audit.mappings.length}/${audit.counts.mappings}`,
        audit.profileDecisions.length === audit.counts.profileDecisions
          ? ''
          : `profileDecisions:${audit.profileDecisions.length}/${audit.counts.profileDecisions}`,
      ].filter(Boolean),
    ),
  ];

  const pack = createContentPack({
    packId: 'threat-analysis',
    moduleId: 'threat-analysis',
    label: 'Bedrohungsanalyse',
    packVersion: quality.schemaVersion,
    updatedAt: quality.contentSourcesVersion,
    sourceRefs: quality.sourceRefs,
    items,
    changeRecords: quality.changeRecords,
    gates,
    counts: {
      threats: audit.counts.threats,
      mitigations: audit.counts.mitigations,
      mappings: audit.counts.mappings,
      profileDecisions: audit.counts.profileDecisions,
      sourceRefs: uniqueValues(quality.sourceRefs).length,
    },
    rendererExportContract: CONTENT_ASSURANCE_RENDERER_EXPORT_CONTRACT,
    review: {
      status: 'external-approval-required',
      approvalRef: '',
    },
  });

  return {
    ...pack,
    contentLocale,
    approvalContentIdentity: buildCanonicalThreatApprovalContentIdentity(catalog, resolvedOptions),
  };
}
