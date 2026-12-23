/**
 * Stable identities for EU AI Act checklist controls.
 *
 * An array index as identity would let an inserted requirement make a stored
 * checkbox attest a different legal control. The identity is derived from
 * the control's canonical legal meaning, is independent of display order, and
 * deliberately changes when that meaning is edited, so an edited control never
 * silently carries an attestation forward.
 */

import { EU_AI_ACT_CONTROL_ID_MANIFEST } from './compliance-control-id-manifest.js';

export const EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION = 'eu-ai-act-compliance-keys/v1';

const KEY_PREFIX = 'euai1__';

function canonicalText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

function stableHash(value, seed = 0x811c9dc5) {
  let hash = seed >>> 0;
  for (const char of canonicalText(value)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function buildEuAiActRequirementSemanticSignature({
  obligationId = '',
  sectionArticle = '_',
  article = '',
  text = '',
  evidenceKey = '',
  controlType = '',
} = {}) {
  return [obligationId, sectionArticle || '_', article, text, evidenceKey, controlType]
    .map(canonicalText)
    .join('\u001f');
}

export function buildEuAiActControlManifestKey(input = {}) {
  const semantic = buildEuAiActRequirementSemanticSignature(input);
  const forward = stableHash(semantic);
  const reverse = stableHash([...semantic].reverse().join(''), 0x9e3779b9);
  return `${forward}${reverse}`;
}

export function deriveEuAiActControlId(input = {}) {
  const explicit = canonicalText(input.controlId);
  if (explicit) return explicit;
  const obligationId = canonicalText(input.obligationId);
  if (!obligationId) return '';
  return EU_AI_ACT_CONTROL_ID_MANIFEST[buildEuAiActControlManifestKey(input)] || '';
}

export function buildEuAiActStableComplianceKey(controlId) {
  const normalized = canonicalText(controlId);
  return normalized ? `${KEY_PREFIX}${normalized}` : '';
}

export function isEuAiActStableComplianceKey(value) {
  return (
    typeof value === 'string' && value.startsWith(KEY_PREFIX) && value.length > KEY_PREFIX.length
  );
}

export function readEuAiActControlIdFromKey(value) {
  return isEuAiActStableComplianceKey(value) ? value.slice(KEY_PREFIX.length) : '';
}

function withControlId(obligation, requirement, sectionArticle = '_') {
  const controlId = deriveEuAiActControlId({
    ...requirement,
    obligationId: obligation.id,
    sectionArticle,
    article: requirement.article || sectionArticle || obligation.article || '',
    evidenceKey: requirement.evidence?.key || '',
  });
  if (!controlId) {
    throw new Error(
      `EU AI Act requirement without an immutable control manifest entry: ${obligation.id}`,
    );
  }
  return { ...requirement, controlId };
}

/**
 * Materialise control IDs in the exported catalog so UI, exports, fingerprints
 * and migrations all use one canonical identity.
 */
export function applyEuAiActControlIds(catalog = {}) {
  const seen = new Set();
  const decorated = Object.fromEntries(
    Object.entries(catalog).map(([key, obligation]) => {
      const next = { ...obligation };
      if (Array.isArray(obligation.sections)) {
        next.sections = obligation.sections.map((section, sectionIndex) => ({
          ...section,
          requirements: (section.requirements || []).map((requirement) => {
            const item = withControlId(
              obligation,
              requirement,
              section.article || `section-${sectionIndex}`,
            );
            if (seen.has(item.controlId)) {
              throw new Error(`Duplicate EU AI Act controlId: ${item.controlId}`);
            }
            seen.add(item.controlId);
            return item;
          }),
        }));
      }
      if (Array.isArray(obligation.requirements)) {
        next.requirements = obligation.requirements.map((requirement) => {
          const item = withControlId(obligation, requirement, '_');
          if (seen.has(item.controlId)) {
            throw new Error(`Duplicate EU AI Act controlId: ${item.controlId}`);
          }
          seen.add(item.controlId);
          return item;
        });
      }
      return [key, next];
    }),
  );
  return decorated;
}
