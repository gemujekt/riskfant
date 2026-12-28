/**
 * @file Step 6 DSFA presentation helpers
 * @module src/steps/dsfa-presentation
 * @description
 * Pure, side-effect-free helpers for presenting the DSFA verdict:
 *  - A persistent DPIA status banner + clear separation of
 *    completeness vs. DPIA obligation vs. compliance.
 *  - The EU-AI-Act Art. 27 FRIA bridge note shown when a high-risk AI
 *    system (Step 5) coincides with a required DPIA (Step 6).
 *
 * These are unit-testable (string-returning) and imported by step6-dsgvo.js.
 */

import { getCurrentLanguage } from '../core/i18n.js';
import { isDsfaMussListeEnabled } from '../core/dsfa-muss-liste-flag.js';
import { resolveGdprLegalStatus } from '../data/dsgvo/legal-status.js';
import {
  resolveMussListeCitation,
  resolveMussListeMatches,
  resolveMussListeTitle,
} from '../data/dsgvo/muss-liste-i18n.js';
import { gdprDsfaVerdictKeys } from '../export/gdpr-findings.js';

/** Minimal HTML escape (mirrors the escaping used in the step modules). */
function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Identity translate fallback. */
function t(tr, key, fallback) {
  return (typeof tr === 'function' ? tr(key, fallback) : undefined) || fallback;
}

function localizedFallback(de, en) {
  return getCurrentLanguage() === 'en' ? en : de;
}

function normalizeReviewState(review) {
  if (!review || typeof review !== 'object') return null;
  const total = Math.max(0, Number(review.total) || 0);
  const reviewed = Math.min(total, Math.max(0, Number(review.reviewed) || 0));
  return {
    complete: review.complete === true,
    manualRequired: review.manualRequired === true,
    reviewed,
    total,
    reason: String(review.reason || ''),
    sector: String(review.sector || ''),
  };
}

/** Results with a wording of their own, by reason. */
const REASON_LABEL_KEYS = Object.freeze({
  'high-residual-risk': 'gdpr.dsfaResidualRiskBadge',
  'dpia-facts-open': 'gdpr.dsfaFactsReviewBadge',
});

function reviewRequiredLabel(review, tr, reason = '') {
  if (REASON_LABEL_KEYS[reason])
    return t(
      tr,
      REASON_LABEL_KEYS[reason],
      localizedFallback('DSFA-Pflichtprüfung offen', 'DPIA obligation review open'),
    );
  if (review?.manualRequired) {
    return t(
      tr,
      'gdpr.dsfaManualReviewRequiredBadge',
      localizedFallback(
        'DSFA-Prüfung offen: Bitte prüfen Sie die Liste der zuständigen Aufsichtsbehörde nach Art. 35 Abs. 4 manuell.',
        'DPIA review open: please manually check the competent supervisory authority’s list under Art. 35(4).',
      ),
    );
  }
  return t(
    tr,
    'gdpr.dsfaReviewRequiredBadge',
    localizedFallback(
      'DSFA-Prüfung offen – DSK-Muss-Liste vollständig prüfen',
      'DPIA review open – complete the DSK must-list review',
    ),
  );
}

/**
 * Compute the DSFA banner view-model from a scoring breakdown.
 *
 * With `options.answers` (flat DSGVO answers) the model also knows whether the DPIA is in place
 * (shared rule gdprDsfaVerdictKeys, export/gdpr-findings.js): the status stays, the statement
 * reads "required and in place" in tone 'ok' and `inPlace` is true.
 * Without answers the model states the obligation only.
 *
 * @param {object} breakdown - result of generateScoreBreakdown()
 * @param {Function} [tr] - translate(key, fallback)
 * @param {{answers?: Record<string, any>}} [options]
 * @returns {{ status:string, tone:'danger'|'warning'|'neutral'|'ok', label:string, citation:string, mussListe:object|null, review:object|null, inPlace:boolean }}
 */
export function dsfaBannerModel(breakdown, tr, options = {}) {
  const model = dsfaObligationModel(breakdown, tr);
  const verdict = gdprDsfaVerdictKeys(model.status, options?.answers);
  if (!verdict.inPlace || !verdict.labelKey) return { ...model, inPlace: false };
  const label = t(tr, verdict.labelKey, '');
  return label && label !== verdict.labelKey
    ? { ...model, tone: verdict.tone, label, inPlace: true }
    : { ...model, inPlace: false };
}

function dsfaObligationModel(breakdown, tr) {
  const dpia = breakdown?.dpia || {};
  const status = dpia.status || 'not-evaluated';
  // The scoring result owns the runtime-gate decision. A caller-supplied
  // presentation snapshot must never turn `muss-list-engine-disabled` into a
  // contradictory 17/17 "complete" state.
  const review = normalizeReviewState(dpia.mussListeReview || breakdown?.mussListeReview);
  if (status === 'required') {
    const viaMuss = dpia.reason === 'muss-liste';
    return {
      status,
      reason: dpia.reason || '',
      tone: 'danger',
      label: viaMuss
        ? t(tr, 'gdpr.muss.badge', 'DSFA zwingend erforderlich (Muss-Liste, Art. 35 Abs. 4).')
        : t(
            tr,
            REASON_LABEL_KEYS[dpia.reason] || 'gdpr.dsfaRequiredBadge',
            'DSFA erforderlich (Art. 35 DSGVO)',
          ),
      citation: dpia.article || 'Art. 35 DSGVO',
      mussListe: viaMuss ? dpia.mussListe || null : null,
      mussListeMatches: resolveMussListeMatches(dpia),
      review,
    };
  }
  if (status === 'presumed-required') {
    return {
      status,
      tone: 'warning',
      label: t(
        tr,
        'gdpr.dsfaPresumedRequiredBadge',
        'DSFA in der Regel erforderlich: Bitte dokumentieren Sie die abschließende Entscheidung nach Art. 35 Abs. 1.',
      ),
      citation: dpia.article || 'Art. 35(1) DSGVO i.V.m. EDSA WP248 rev.01',
      mussListe: null,
      review,
    };
  }
  if (status === 'recommended') {
    return {
      status,
      tone: 'warning',
      label: t(tr, 'gdpr.dsfaRecommendedBadge', 'DSFA empfohlen'),
      citation: dpia.article || 'Art. 35(1) DSGVO',
      mussListe: null,
      review,
    };
  }
  if (
    status === 'review-required' ||
    (status === 'not-required' && review && (review.manualRequired || !review.complete))
  ) {
    return {
      status: 'review-required',
      reason: dpia.reason || '',
      tone: 'warning',
      label:
        dpia.reason === 'art35-3-evaluation-open'
          ? t(
              tr,
              'gdpr.dsfaEvaluationReviewBadge',
              localizedFallback(
                'DSFA-Prüfung offen: Bitte geben Sie an, ob sich Entscheidungen auf die Bewertung stützen (Art. 35 Abs. 3 lit. a).',
                'DPIA review open: please state whether decisions are based on the evaluation (Art. 35(3)(a)).',
              ),
            )
          : reviewRequiredLabel(review, tr, dpia.reason),
      citation: dpia.article || 'Art. 35(1), Art. 35(4) DSGVO',
      mussListe: null,
      review,
    };
  }
  if (status === 'not-required') {
    return {
      status,
      tone: 'neutral',
      label: t(
        tr,
        'gdpr.dsfaNoAutomaticTriggerBadge',
        localizedFallback(
          'Kein Pflichttatbestand aus den geprüften Kriterien: Bitte dokumentieren Sie die Einzelfallentscheidung nach Art. 35 Abs. 1.',
          'No mandatory trigger from the reviewed criteria: please document the case-specific decision under Art. 35(1).',
        ),
      ),
      citation: dpia.article || 'Art. 35(1) DSGVO',
      mussListe: null,
      review,
    };
  }
  if (status === 'not-applicable') {
    return {
      status,
      tone: 'neutral',
      label: t(tr, 'gdpr.dsfaNotApplicableBadge', 'DSGVO nicht anwendbar'),
      citation: dpia.article || 'Art. 2, Art. 3 DSGVO',
      mussListe: null,
      review: null,
    };
  }
  return {
    status: 'not-evaluated',
    tone: 'neutral',
    label: t(tr, 'gdpr.dsfaNotEvaluated', 'Noch nicht bewertet'),
    citation: '',
    mussListe: null,
    review,
  };
}

/**
 * Render the visible review state of the applicable Art. 35(4) list.
 * A completed checklist is deliberately presented as a neutral review state,
 * not as proof that no DPIA is required under Art. 35(1).
 */
export function renderMussListeReviewProgress(reviewState, tr, { compact = false } = {}) {
  const review = normalizeReviewState(reviewState);
  if (!review) return '';

  const title = t(
    tr,
    'gdpr.muss.reviewTitle',
    localizedFallback('Prüfstand Art.-35(4)-Muss-Liste', 'Art. 35(4) must-list review status'),
  );
  const stateLabel = review.manualRequired
    ? t(
        tr,
        'gdpr.muss.manualReview',
        localizedFallback(
          'Manuelle Prüfung der zuständigen Aufsichtsbehördenliste erforderlich',
          'Manual review of the competent supervisory-authority list required',
        ),
      )
    : review.complete
      ? t(
          tr,
          'gdpr.muss.reviewComplete',
          localizedFallback(
            'Checkliste vollständig geprüft; Art. 35 Abs. 1 bleibt gesondert zu bewerten',
            'Checklist fully reviewed; Art. 35(1) still requires a separate assessment',
          ),
        )
      : t(
          tr,
          'gdpr.muss.reviewOpen',
          localizedFallback(
            'Checklistenprüfung noch nicht vollständig',
            'Checklist review incomplete',
          ),
        );
  const progressText =
    review.total > 0
      ? `${review.reviewed} / ${review.total}`
      : t(tr, 'gdpr.muss.reviewManualShort', localizedFallback('manuell', 'manual'));
  const progressElement =
    review.total > 0
      ? `<progress class="dsfa-review-progress-bar" max="${esc(review.total)}" value="${esc(review.reviewed)}" aria-label="${esc(`${title}: ${progressText}`)}">${esc(progressText)}</progress>`
      : '';
  const tone = review.manualRequired || !review.complete ? 'warning' : 'neutral';

  return (
    `<div class="dsfa-review-progress dsfa-review-progress--${tone}${compact ? ' dsfa-review-progress--compact' : ''}" ` +
    `data-dsfa-review-progress data-review-complete="${review.complete ? 'true' : 'false'}" ` +
    `data-review-manual="${review.manualRequired ? 'true' : 'false'}" role="group" aria-label="${esc(title)}">` +
    `<div class="dsfa-review-progress-head">` +
    `<strong>${esc(title)}</strong><span class="dsfa-review-progress-value">${esc(progressText)}</span>` +
    `</div>` +
    progressElement +
    `<div class="dsfa-review-progress-note">${esc(stateLabel)}</div>` +
    `</div>`
  );
}

/**
 * Positional placeholder fill ({0}, {1}, ...).
 *
 * Done locally instead of through `tr`: callers (and tests) pass their own
 * translation function, and not every one of them forwards parameters. The
 * formatting must not depend on that.
 */
function fmt(template, ...values) {
  return String(template ?? '').replace(/\{(\d+)\}/g, (match, index) => {
    const value = values[Number(index)];
    return value === undefined ? match : String(value);
  });
}

/**
 * Legal status and methodology state.
 *
 * GDPR statements are dated like the EU AI Act ones. The regulation itself is
 * stable, the cited material is not: EDPB guidelines get revised and the DSK
 * updates its Art. 35(4) list. The OLDEST verification is the honest headline;
 * the register is only as current as its longest-unchecked source.
 *
 * The methodology state sits next to it because `__RKF_DSFA_MUSS_LISTE__=false`
 * removes a statutory check path: two builds would otherwise give different
 * verdicts for identical answers without the artefact telling them apart.
 *
 * @returns {{legalStatus:string, disabled:string}}
 */
export function dsfaMethodModel(tr) {
  let legalStatus = '';
  try {
    const status = resolveGdprLegalStatus();
    if (status.lastVerifiedAt) {
      legalStatus = fmt(
        t(tr, 'gdpr.legalStatus.line', 'Rechtsstand: {0} Quellen, aelteste Verifikation {1}'),
        status.sources.length,
        status.lastVerifiedAt,
      );
    }
  } catch (_) {
    legalStatus = '';
  }
  return {
    legalStatus,
    disabled: isDsfaMussListeEnabled()
      ? ''
      : t(
          tr,
          'gdpr.muss.methodDisabled',
          'Hinweis: Diese Ausgabe prüft die Muss-Liste nach Art. 35 Abs. 4 nicht. Prüfen Sie die Liste Ihrer Aufsichtsbehörde bei Bedarf selbst.',
        ),
  };
}

/**
 * Legal-status and methodology line below the verdict.
 * Suppressed where no Art. 35 assessment took place at all.
 * @returns {string} HTML
 */
export function renderDsfaMethodNote(breakdown, tr) {
  const status = breakdown?.dpia?.status || 'not-evaluated';
  if (status === 'not-applicable' || status === 'not-evaluated') return '';
  const model = dsfaMethodModel(tr);
  if (!model.legalStatus && !model.disabled) return '';
  return (
    `<div class="dsfa-banner-method">` +
    (model.legalStatus
      ? `<div class="dsfa-scope-legal-status">${esc(model.legalStatus)}</div>`
      : '') +
    (model.disabled
      ? `<div class="dsfa-banner-method-disabled">${esc(model.disabled)}</div>`
      : '') +
    `</div>`
  );
}

/**
 * Render the persistent DPIA status banner.
 * Clearly separates the DPIA obligation from the completeness.
 * @returns {string} HTML
 */
export function renderDsfaStatusBanner(breakdown, tr, options = {}) {
  const m = dsfaBannerModel(breakdown, tr, options);
  const percent = Number.isFinite(breakdown?.overallScore) ? breakdown.overallScore : 0;
  const fillLabel = t(tr, 'gdpr.fillLevel', 'Befüllungsgrad');
  const obligationLabel = t(tr, 'gdpr.dsfaObligation', 'DSFA-Pflicht');
  // Block-level lines so the banner reads correctly even without dedicated CSS.
  // When an Art. 35(4) list entry matched, its citation+title is the authoritative
  // line and replaces the generic article citation (no duplication).
  // Resolve the report-language title via the shared catalog helper
  // (same lookup the PDF/CSV/XLSX exports use) instead of the raw German
  // `mussListe.title`, so the EN UI shows the localized title too.
  const language = getCurrentLanguage();
  const mussListeMatches = Array.isArray(m.mussListeMatches) ? m.mussListeMatches : [];
  const mussListeLines = mussListeMatches.map((entry) => {
    const citation = resolveMussListeCitation(entry, language);
    const title = resolveMussListeTitle(entry, language);
    return `<div class="dsfa-banner-muss">${esc(citation)} - ${esc(title)}</div>`;
  });
  const primaryCitationLine =
    !m.mussListe && m.citation ? `<div class="dsfa-banner-citation">${esc(m.citation)}</div>` : '';
  const supplementaryHeading =
    !m.mussListe && mussListeLines.length
      ? `<div class="dsfa-banner-additional-trigger"><strong>${esc(
          t(
            tr,
            'gdpr.muss.additionalMandatoryEvidence',
            localizedFallback(
              'Zusätzlicher zwingender Pflichttatbestand',
              'Additional mandatory trigger',
            ),
          ),
        )}:</strong></div>`
      : '';
  const citationLine = `${primaryCitationLine}${supplementaryHeading}${mussListeLines.join('')}`;
  const fillNote = t(
    tr,
    'gdpr.fillVsComplianceNote',
    'Befüllungsgrad ist nicht gleich Rechtskonformität.',
  );
  const reviewProgress = renderMussListeReviewProgress(m.review, tr, { compact: true });
  const fria = renderFriaBridgeNote(breakdown, tr);
  const method = renderDsfaMethodNote(breakdown, tr);
  return (
    `<div class="dsfa-status-banner dsfa-tone-${esc(m.tone)}" role="status" aria-live="polite">` +
    `<div class="dsfa-banner-obligation"><strong>${esc(obligationLabel)}:</strong> ${esc(m.label)}</div>` +
    citationLine +
    reviewProgress +
    `<div class="dsfa-banner-fill">${esc(fillLabel)}: ${esc(String(percent))}% &middot; ${esc(fillNote)}</div>` +
    method +
    fria +
    `</div>`
  );
}

/**
 * EU-AI-Act Art. 27 FRIA bridge note.
 *
 * Shown when a DPIA is required (Step 6) AND a Fundamental Rights Impact
 * Assessment is ACTUALLY applicable per the shared resolver in
 * data/eu-ai-act/fria.js (Art. 27(1)) - not merely "high-risk AI", which
 * also matches Providers and Annex III point 2-only deployers for whom Step 5
 * correctly shows no FRIA form. `applicable` is the single shared predicate:
 * Step-5-form-visible <=> Step-6-note-possible for that value specifically.
 *
 * When R5 has not been answered yet (`aiActFriaPending`), renders a softer,
 * descriptive variant that neither asserts nor rules out the FRIA duty. This
 * pending note is a Step-6-only addition (Step 5 does not yet render a
 * "review pending" hint of its own); it does not extend
 * the applicable/visible symmetry above.
 *
 * @param {object} breakdown - DSGVO breakdown; carries `aiActFriaApplicable`
 *   and `aiActFriaPending` booleans set by the Step-6 join (step6-dsgvo.js)
 * @returns {string} HTML ('' when neither applicable nor pending)
 */
export function renderFriaBridgeNote(breakdown, tr) {
  const required = breakdown?.dpia?.status === 'required';
  if (!required) return '';
  if (breakdown?.aiActFriaApplicable === true) {
    return (
      `<div class="dsfa-fria-note" role="note">` +
      esc(
        t(
          tr,
          'gdpr.friaNote',
          'Hochrisiko-KI erkannt: Prüfen Sie zusätzlich eine Grundrechte-Folgenabschätzung (FRIA) nach Art. 27 EU-AI-Act. ' +
            'Soweit deren Elemente bereits durch diese DSFA abgedeckt sind, kann die FRIA nach Art. 27 Abs. 4 auf die einschlägigen Abschnitte der DSFA verweisen oder relevante Teile daraus übernehmen; eine Doppelerfassung ist nicht nötig.',
        ),
      ) +
      `</div>`
    );
  }
  if (breakdown?.aiActFriaPending === true) {
    return (
      `<div class="dsfa-fria-note dsfa-fria-note-pending" role="note">` +
      esc(
        t(
          tr,
          'gdpr.friaPendingNote',
          'Für dieses System ist eine DSFA erforderlich. Ob zusätzlich eine Grundrechte-Folgenabschätzung (FRIA) nach Art. 27 ' +
            'EU-AI-Act erforderlich ist, hängt von einer noch offenen Frage im EU-KI-VO-Check ab.',
        ),
      ) +
      `</div>`
    );
  }
  return '';
}
