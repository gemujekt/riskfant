/**
 * @file core/content-assurance/dsgvo-edpb-pack.js
 * @module src/core/content-assurance/dsgvo-edpb-pack
 */

import {
  ACTIONS,
  ARTICLE_DB,
  ART35_HARD_TRIGGERS,
  LEGAL_BASES,
  SECTIONS,
  WP248,
} from '../../data/dsgvo/index.js';
import { actionI18nKey } from '../../data/dsgvo/actions.js';
import { MUSS_LISTE, mussListeQuestionId } from '../../data/dsgvo/muss-liste.js';
import {
  GDPR_CONTROL_TYPE,
  GDPR_OBLIGATIONS,
  listGdprRequirements,
} from '../../data/dsgvo/obligations.js';
import {
  GDPR_LEGAL_SOURCE_REFS,
  evaluateGdprSourceIntegrity,
} from '../../data/dsgvo/legal-status.js';
import {
  GDPR_NORM_CALENDAR,
  GDPR_NORM_CALENDAR_VERSION,
  findGdprNormCalendarDateMismatches,
  findGdprNormCalendarSourceGaps,
  findGdprNormCalendarStatusGaps,
} from '../../data/dsgvo/norm-calendar.js';
import { GDPR_EDPB_CONTENT_PACK_VERSION } from '../../data/regulatory-content-pack-versions.js';
import deTranslations from '../../i18n/de.js';
import enTranslations from '../../i18n/en.js';
import { createContentPack, createGate, stripHtml, uniqueValues } from './contract.js';

const GDPR_SOURCE_REF = 'gdpr-2016-679';

function splitLegalRefs(value) {
  return uniqueValues(
    String(value || '')
      .split(/\s*,\s*(?=(?:Art\.|EG\b|WP248\b|EDPB\b|EDSA\b))/i)
      .map((part) => part.trim())
      .filter(Boolean),
  );
}

function sourceRefsForDsgvo(value) {
  const text = String(value || '');
  const refs = [];
  if (/\bArt\.|DSGVO|GDPR|EG\b/i.test(text)) refs.push(GDPR_SOURCE_REF);
  if (/WP248|DSFA|DPIA|EG\s*91/i.test(text)) refs.push('edpb-wp248-dpia-guidelines');
  if (/DSK|Muss-Liste|Art\.\s*35\s*(?:Abs\.\s*)?4/i.test(text)) {
    refs.push('dsk-muss-liste-art35-4');
  }
  if (/EDPB\s*07\/2020|EDSA\s*07\/2020|controller|processor/i.test(text))
    refs.push('edpb-guidelines-07-2020-controller-processor');
  if (/EDPB\s*05\/2020|Einwilligung|consent/i.test(text))
    refs.push('edpb-guidelines-05-2020-consent');
  if (/EDPB\s*2\/2018|Art\.\s*49|derogation/i.test(text)) refs.push('edpb-guidelines-2-2018-art49');
  if (/01\/2020|Transfer|Drittl/i.test(text)) refs.push('edpb-recommendations-01-2020-transfers');
  if (/WP251|Art\.\s*22|profiling|Profiling/i.test(text))
    refs.push('edpb-wp251-automated-decisions');
  if (/C-634\s*\/\s*21|SCHUFA/i.test(text)) refs.push('cjeu-c-634-21-schufa');
  if (/C-311\s*\/\s*18|Schrems[\s-]*II/i.test(text)) refs.push('cjeu-c-311-18-schrems-ii');
  if (/\bBDSG\b/i.test(text)) refs.push('bdsg-2018');
  if (/\bAI Act\b|\bKI-VO\b/i.test(text)) refs.push('eu-ai-act-2024-1689');
  if (/AI model|KI-Modell|Opinion\s*28\/2024/i.test(text))
    refs.push('edpb-opinion-28-2024-ai-models');
  // Art. 33/34: the breach notification questions cite the EDPB guidelines,
  // not only the regulation text.
  if (
    /EDPB\s*9\/2022|EDSA\s*9\/2022|Art\.\s*3[34]\b|Datenpanne|data breach|Verletzung des Schutzes/i.test(
      text,
    )
  )
    refs.push('edpb-guidelines-9-2022-breach');
  return uniqueValues(refs.length ? refs : [GDPR_SOURCE_REF]);
}

function questionItems() {
  return SECTIONS.flatMap((section) =>
    (section.questions || []).flatMap((question) => {
      const legalRefs = splitLegalRefs(question.article || question.source);
      const questionSourceRefs = sourceRefsForDsgvo(
        `${question.article || ''} ${question.source || ''} ${question.help || ''}`,
      );
      const base = {
        id: `gdpr-edpb.question.${question.id}`,
        type: 'question',
        moduleId: 'gdpr-edpb',
        frameworkTrack: 'gdpr-edpb',
        titleKey: question.textKey || '',
        title: question.text,
        textKey: question.helpKey || '',
        text: stripHtml(question.help || section.intro || ''),
        value: question.text,
        legalRefs,
        affectedIds: [question.id],
        runtimeRef: question.condition
          ? `dsgvo.questions.${question.id}.condition`
          : `dsgvo.questions.${question.id}`,
        sourceRefs: questionSourceRefs,
        reviewStatus: question.condition ? 'needs-condition-review' : 'needs-privacy-review',
      };
      const options = (question.options || []).map((option) => ({
        id: `gdpr-edpb.question.${question.id}.option.${option.v}`,
        type: 'option',
        moduleId: 'gdpr-edpb',
        frameworkTrack: 'gdpr-edpb',
        titleKey: option.labelKey || '',
        title: option.l || option.label || option.v,
        text: option.description || '',
        value: option.v,
        legalRefs: splitLegalRefs(option.article || question.article),
        affectedIds: [question.id, option.v],
        runtimeRef: `dsgvo.questions.${question.id}.options.${option.v}`,
        sourceRefs: sourceRefsForDsgvo(
          `${option.article || ''} ${question.article || ''} ${question.source || ''}`,
        ),
        reviewStatus: 'needs-privacy-review',
      }));
      return [base, ...options];
    }),
  );
}

function actionItems() {
  return ACTIONS.map((action) => {
    const legalRefs = splitLegalRefs(action.r);
    return {
      id: `gdpr-edpb.action.${action.tKey}`,
      type: 'action',
      moduleId: 'gdpr-edpb',
      frameworkTrack: 'gdpr-edpb',
      // Resolved i18n keys, not the short catalogue keys: the dictionary has
      // `gdpr.action.1t`, the catalogue `act1t`. The DE/EN parity check of the
      // measure texts needs the resolved key.
      titleKey: actionI18nKey(action, 't'),
      title: action.t,
      textKey: actionI18nKey(action, 'd'),
      text: action.d,
      value: action.r,
      legalRefs,
      affectedIds: [action.tKey, ...(legalRefs.length ? legalRefs : [action.r])],
      runtimeRef: `dsgvo.actions.${action.tKey}.cond`,
      sourceRefs: sourceRefsForDsgvo(`${action.r} ${action.t} ${action.d}`),
      reviewStatus: 'needs-condition-review',
    };
  });
}

function legalBasisItems() {
  return LEGAL_BASES.map((basis) => ({
    id: `gdpr-edpb.legal-basis.${basis.id}`,
    type: 'legalBasis',
    moduleId: 'gdpr-edpb',
    frameworkTrack: 'gdpr-edpb',
    titleKey: basis.labelKey || '',
    title: basis.label,
    text: basis.description || '',
    value: basis.article,
    legalRefs: splitLegalRefs(basis.article),
    affectedIds: [basis.id],
    runtimeRef: `dsgvo.legal-bases.${basis.id}`,
    sourceRefs: sourceRefsForDsgvo(basis.article),
    reviewStatus: 'needs-privacy-review',
  }));
}

function criterionItems() {
  return WP248.map((criterion) => ({
    id: `gdpr-edpb.wp248.${criterion.id}`,
    type: 'criterion',
    moduleId: 'gdpr-edpb',
    frameworkTrack: 'gdpr-edpb',
    titleKey: criterion.labelKey || '',
    title: criterion.label,
    text: criterion.label,
    value: criterion.id,
    legalRefs: [`WP248 ${criterion.id}`],
    affectedIds: [criterion.id],
    runtimeRef: `dsgvo.wp248.${criterion.id}`,
    sourceRefs: ['edpb-wp248-dpia-guidelines'],
    reviewStatus: 'needs-source-review',
  }));
}

function hardTriggerItems() {
  return ART35_HARD_TRIGGERS.map((trigger) => ({
    id: `gdpr-edpb.art35-trigger.${trigger.id}`,
    type: 'art35-hard-trigger',
    moduleId: 'gdpr-edpb',
    frameworkTrack: 'gdpr-edpb',
    titleKey: trigger.descriptionKey || '',
    title: trigger.id,
    text: trigger.description,
    value: trigger.article,
    legalRefs: splitLegalRefs(trigger.article),
    affectedIds: [trigger.id],
    runtimeRef: `dsgvo.wp248.art35.${trigger.id}.condition`,
    sourceRefs: sourceRefsForDsgvo(trigger.article),
    reviewStatus: 'needs-condition-review',
  }));
}

// Art. 35(4) mandatory list. Its entries produce hard "DPIA required"
// verdicts with a citation and therefore share the fingerprint and source
// contract of questions and actions: a change to a condition, title or
// citation invalidates the approval, and a dead sourceRef fails the
// item-source-contract gate.
function mussListeItems() {
  return MUSS_LISTE.map((entry) => ({
    id: `gdpr-edpb.muss-liste.${entry.id}`,
    type: 'art35-4-muss-liste',
    moduleId: 'gdpr-edpb',
    frameworkTrack: 'gdpr-edpb',
    titleKey: entry.titleKey || '',
    title: entry.title,
    text: entry.citation,
    value: `${entry.authority} Nr. ${entry.listNo} ${entry.version}`,
    legalRefs: splitLegalRefs('Art. 35 Abs. 4 DSGVO'),
    affectedIds: [entry.id, mussListeQuestionId(entry.listNo)],
    runtimeRef: `dsgvo.muss-liste.${entry.id}.condition`,
    sourceRefs: uniqueValues([entry.sourceRef, GDPR_SOURCE_REF]),
    reviewStatus: 'needs-condition-review',
  }));
}

// Role-specific obligation catalogue: it produces user-visible legal
// statements ("this obligation applies to you") and is therefore part of the
// fingerprint scope as well.
function obligationItems() {
  return listGdprRequirements().map((requirement) => ({
    id: `gdpr-edpb.obligation.${requirement.controlId}`,
    type: 'obligation-requirement',
    moduleId: 'gdpr-edpb',
    frameworkTrack: 'gdpr-edpb',
    titleKey: requirement.obligationTitleKey,
    title: requirement.obligationTitle,
    textKey: requirement.textKey,
    text: requirement.text,
    value: requirement.article,
    legalRefs: splitLegalRefs(requirement.article),
    affectedIds: [requirement.controlId, requirement.obligationId],
    runtimeRef: `dsgvo.obligations.${requirement.obligationId}.${requirement.controlId}`,
    sourceRefs: sourceRefsForDsgvo(`${requirement.article} ${requirement.text}`),
    reviewStatus: 'needs-privacy-review',
  }));
}

function articleInfoItems() {
  return Object.entries(ARTICLE_DB).map(([id, info]) => ({
    id: `gdpr-edpb.article-info.${id}`,
    type: 'articleInfo',
    moduleId: 'gdpr-edpb',
    frameworkTrack: 'gdpr-edpb',
    title: info.t?.de || info.t?.en || id,
    text: info.d?.de || info.d?.en || '',
    value: id,
    legalRefs: splitLegalRefs(id),
    affectedIds: [id],
    runtimeRef: `dsgvo.article-info.${id}`,
    sourceRefs: sourceRefsForDsgvo(id),
    reviewStatus: 'needs-privacy-review',
  }));
}

export function buildGdprEdpbContentPack() {
  const questionCount = SECTIONS.reduce(
    (sum, section) => sum + (section.questions || []).length,
    0,
  );
  const optionCount = SECTIONS.reduce(
    (sum, section) =>
      sum +
      (section.questions || []).reduce(
        (inner, question) => inner + (question.options || []).length,
        0,
      ),
    0,
  );
  const items = [
    ...questionItems(),
    ...actionItems(),
    ...legalBasisItems(),
    ...criterionItems(),
    ...hardTriggerItems(),
    ...mussListeItems(),
    ...obligationItems(),
    ...articleInfoItems(),
  ];

  const actionConditionFailures = ACTIONS.flatMap((action) => {
    try {
      const result = action.cond({}, new Set());
      return typeof result === 'boolean' ? [] : [`${action.tKey}:non-boolean`];
    } catch (err) {
      return [`${action.tKey}:${err.message}`];
    }
  });

  // ── Gate inputs ──────────────────────────────────────────────────────────
  // The gate inputs check structure ("conditions return booleans",
  // "question count > 0") and whether the legal material behind the
  // statements is intact, complete in both languages and cited
  // consistently.

  const mussListeConditionFailures = MUSS_LISTE.flatMap((entry) => {
    try {
      const result = entry.condition({});
      return typeof result === 'boolean' ? [] : [`${entry.id}:non-boolean`];
    } catch (err) {
      return [`${entry.id}:${err.message}`];
    }
  });

  // Every list entry needs its own screening question; without one the entry
  // is unreachable.
  const mussListeQuestionFailures = MUSS_LISTE.filter(
    (entry) =>
      !SECTIONS.some((section) =>
        (section.questions || []).some((q) => q.id === mussListeQuestionId(entry.listNo)),
      ),
  ).map((entry) => `${entry.id}:missing-question:${mussListeQuestionId(entry.listNo)}`);

  const sourceReleaseFailures = evaluateGdprSourceIntegrity().failures;

  const calendarFailures = [
    ...findGdprNormCalendarSourceGaps(),
    ...findGdprNormCalendarDateMismatches(),
    ...findGdprNormCalendarStatusGaps(),
  ];

  // DE/EN parity of user-visible legal text, as in the AI Act pack: an
  // English user must never see a German legal statement.
  const i18nParityFailures = uniqueValues(
    items
      .flatMap((item) => [item.titleKey, item.textKey])
      .filter(Boolean)
      .flatMap((key) => {
        const missing = [];
        if (typeof deTranslations[key] !== 'string') missing.push(`${key}:de`);
        if (typeof enTranslations[key] !== 'string') missing.push(`${key}:en`);
        return missing;
      }),
  );

  const obligationFailures = [];
  const seenControlIds = new Set();
  const seenEvidenceKeys = new Set();
  for (const block of GDPR_OBLIGATIONS) {
    if (!GDPR_NORM_CALENDAR[block.calendarKey]) {
      obligationFailures.push(`${block.id}:calendar-key:${block.calendarKey}`);
    }
    if (!Array.isArray(block.appliesTo) || block.appliesTo.length === 0) {
      obligationFailures.push(`${block.id}:no-role`);
    }
  }
  for (const requirement of listGdprRequirements()) {
    if (seenControlIds.has(requirement.controlId)) {
      obligationFailures.push(`${requirement.controlId}:duplicate-control-id`);
    }
    seenControlIds.add(requirement.controlId);
    if (requirement.controlType === GDPR_CONTROL_TYPE.evidence) {
      const evidence = requirement.evidence || {};
      if (!evidence.key || !evidence.label || !evidence.placeholder) {
        obligationFailures.push(`${requirement.controlId}:incomplete-evidence-metadata`);
      } else if (seenEvidenceKeys.has(evidence.key)) {
        obligationFailures.push(`${requirement.controlId}:duplicate-evidence-key:${evidence.key}`);
      } else {
        seenEvidenceKeys.add(evidence.key);
      }
    } else if (requirement.evidence) {
      obligationFailures.push(`${requirement.controlId}:guidance-with-evidence-field`);
    }
  }

  // A declared source that no content references is reported: the register
  // is evidence, not decoration.
  const referencedSourceRefs = new Set(items.flatMap((item) => item.sourceRefs || []));
  const unreferencedSources = GDPR_LEGAL_SOURCE_REFS.filter(
    (ref) => !referencedSourceRefs.has(ref),
  );

  return createContentPack({
    packId: 'gdpr-edpb',
    moduleId: 'gdpr-edpb',
    label: 'DSGVO / EDPB',
    // Own content version instead of an alias of the shared source register
    // version, so a GDPR verdict binds to a named content state.
    packVersion: GDPR_EDPB_CONTENT_PACK_VERSION,
    updatedAt: '2026-07-28',
    sourceRegistryVersion: GDPR_EDPB_CONTENT_PACK_VERSION,
    normCalendarVersion: GDPR_NORM_CALENDAR_VERSION,
    items,
    gates: [
      createGate(
        'gdpr-edpb.action-condition-contract',
        'DSGVO action conditions must evaluate without exceptions and return booleans.',
        actionConditionFailures,
      ),
      createGate(
        'gdpr-edpb.question-count-contract',
        'DSGVO content pack must cover the modular questionnaire runtime count.',
        questionCount > 0 ? [] : ['questions:0'],
      ),
      createGate(
        'gdpr-edpb.muss-liste-condition-contract',
        'Art. 35(4) Muss-Liste conditions must evaluate without exceptions and return booleans.',
        mussListeConditionFailures,
      ),
      createGate(
        'gdpr-edpb.muss-liste-question-contract',
        'Every Art. 35(4) list position has its own screening question in the catalogue.',
        mussListeQuestionFailures,
      ),
      createGate(
        'gdpr-edpb.source-release-contract',
        'Every DSGVO legal source carries a binding level, a verification date and, where required, an integrity pin.',
        sourceReleaseFailures,
      ),
      createGate(
        'gdpr-edpb.norm-calendar-contract',
        'DSGVO norm-calendar entries resolve to registered sources, agree with their publication dates and use the approved status vocabulary.',
        calendarFailures,
      ),
      createGate(
        'gdpr-edpb.translation-contract',
        'Every DSGVO content item with an i18n key is present in both DE and EN.',
        i18nParityFailures,
      ),
      createGate(
        'gdpr-edpb.obligation-contract',
        'Every GDPR obligation requirement has a unique controlId, a resolvable calendar key and complete evidence metadata.',
        obligationFailures,
      ),
      createGate(
        'gdpr-edpb.source-usage-contract',
        'Every declared DSGVO legal source is actually referenced by pack content.',
        unreferencedSources,
      ),
    ],
    counts: {
      sections: SECTIONS.length,
      questions: questionCount,
      options: optionCount,
      actions: ACTIONS.length,
      legalBases: LEGAL_BASES.length,
      wp248Criteria: WP248.length,
      art35HardTriggers: ART35_HARD_TRIGGERS.length,
      mussListe: MUSS_LISTE.length,
      legalSources: GDPR_LEGAL_SOURCE_REFS.length,
      obligations: GDPR_OBLIGATIONS.length,
      obligationRequirements: listGdprRequirements().length,
      articleInfo: Object.keys(ARTICLE_DB).length,
    },
    review: {
      status: 'external-approval-required',
      approvalRef: '',
    },
  });
}
