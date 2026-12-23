/**
 * @file components/legal-imprint-privacy.js
 * @module components/legal-imprint-privacy
 * @description
 * Content builders for the "Imprint" and "Privacy notice" tiles in the Legal
 * Information hub (legal-info.js).
 *
 * riskfant runs offline in the browser; the notice describes exactly that. Operator-specific
 * facts are deliberately left to whoever operates a build instead of being inferred by the
 * product.
 *
 * LEGAL CONTENT BINDING: the publisher block reuses the single verified source
 * (release-compliance.profile.json, already used for release artefacts). The privacy
 * copy is snapshot-bound in the deployment-copy test, including its export
 * clarification. Any content drift invalidates
 * the respective fail-closed release gate.
 *
 * i18n: all user-facing strings live in src/i18n/de.js + en.js under the
 * `legalImprint.*` / `legalPrivacy.*` namespaces (parity-checked).
 *
 * Security: all content is built via textContent/createElement (no
 * innerHTML), consistent with the rest of this module family.
 */

import providerProfile from '../../security/release-compliance.profile.json' with { type: 'json' };
import { tFor } from '../core/i18n.js';
import { showDataDeletionConsole } from './data-deletion-console.js';

/** Single verified source for publisher/contact data (see file header). */
export const LEGAL_PROVIDER = Object.freeze({
  legalName: providerProfile.provider.legalName,
  postalAddress: providerProfile.provider.postalAddress,
  email: providerProfile.provider.email,
  website: providerProfile.provider.website,
  representative: providerProfile.provider.representative,
  register: providerProfile.provider.register,
  vatId: providerProfile.provider.vatId,
  governingLaw: providerProfile.legal.governingLaw,
});

/** Publisher details and license section of the imprint in the interface language. */
const IMPRINT_PROVIDER_TEXT = Object.freeze({
  de: Object.freeze({}),
  en: Object.freeze({
    representative: 'Patrick Thoma, managing director',
    postalAddress: 'Moselstraße 14, 64683 Einhausen, Germany',
    register: 'Darmstadt Local Court, HRB 109613; VAT ID DE463703074',
  }),
});
const IMPRINT_LICENSE_TEXT = Object.freeze({
  de: Object.freeze({
    heading: 'Lizenz',
    text: 'Die Software steht unter der Apache-Lizenz, Version 2.0. Wer einen eigenen Build weitergibt oder betreibt, ergänzt die eigenen Anbieterangaben.',
  }),
  en: Object.freeze({
    heading: 'License',
    text: 'The software is licensed under the Apache License, Version 2.0. Anyone who distributes or operates their own build adds their own provider details.',
  }),
});

const IMPRINT_SHARED_FIELDS = Object.freeze([
  'publisherHeading',
  'legalName',
  'representative',
  'postalAddress',
  'email',
  'website',
  'register',
  'lawHeading',
  'operatorHeading',
]);

const PRIVACY_FIELDS = Object.freeze([
  'controllerHeading',
  'controllerText',
  'purposeHeading',
  'purposeText',
  'storageHeading',
  'storageText',
  'exportHeading',
  'exportText',
  'rightsHeading',
  'rightsText',
  'deletionHeading',
  'deletionButton',
]);

/**
 * Resolve legal/privacy copy without reading DOM or runtime globals.
 *
 * The translator is injectable so tests and non-DOM consumers can validate
 * the copy directly.
 *
 * `workingFiles` adds the offline paragraph about local/encrypted working
 * files (file outside the browser, file link and private key in the browser
 * profile, scope of the deletion console).
 *
 * @param {{
 *   lang?: 'de'|'en',
 *   workingFiles?: boolean,
 *   translator?: (key: string, lang: 'de'|'en') => string
 * }} [options]
 */
export function resolveLegalPrivacyCopy(options = {}) {
  const lang = options.lang === 'en' ? 'en' : 'de';
  const workingFiles = options.workingFiles === true;
  const translator = options.translator ?? tFor;
  if (typeof translator !== 'function') {
    throw new TypeError('resolveLegalPrivacyCopy requires a translator function');
  }

  const translate = (key) => translator(key, lang);
  const imprint = Object.fromEntries(
    IMPRINT_SHARED_FIELDS.map((fieldName) => [fieldName, translate(`legalImprint.${fieldName}`)]),
  );
  imprint.operatorText = translate('legalImprint.operatorText');

  const privacy = Object.fromEntries(
    PRIVACY_FIELDS.map((fieldName) => [fieldName, translate(`legalPrivacy.${fieldName}`)]),
  );
  privacy.deletionText = null;
  privacy.workingFileText = workingFiles ? translate('legalPrivacy.workingFileText') : null;

  return Object.freeze({
    deployment: 'offline',
    lang,
    imprint: Object.freeze(imprint),
    privacy: Object.freeze(privacy),
  });
}

/** Runtime adapter for the compile-time working-file seams. */
export function hasWorkingFileLegalCopy() {
  return true;
}

function resolveRuntimeCopy(lang, options = {}) {
  return resolveLegalPrivacyCopy({
    lang,
    workingFiles:
      typeof options.workingFiles === 'boolean' ? options.workingFiles : hasWorkingFileLegalCopy(),
    translator: options.translator ?? tFor,
  });
}

function el(tag, opts = {}) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  }
  if (opts.text != null) node.textContent = String(opts.text);
  if (opts.children) {
    for (const c of opts.children) node.appendChild(c);
  }
  return node;
}

function section(heading, ...children) {
  return el('div', {
    className: 'rkf-legal-section',
    children: [el('h4', { className: 'rkf-legal-section-heading', text: heading }), ...children],
  });
}

function field(label, value) {
  return el('div', {
    className: 'rkf-legal-field',
    children: [
      el('span', { className: 'rkf-legal-field-label', text: label }),
      el('span', { className: 'rkf-legal-field-value', text: value }),
    ],
  });
}

function para(text) {
  return el('p', { className: 'rkf-legal-para', text });
}

/** Builds the deployment-aware "Imprint" tab content. */
export function buildImprintContent(lang, options = {}) {
  const { imprint: copy } = resolveRuntimeCopy(lang, options);
  const lk = String(lang || '').toLowerCase().startsWith('en') ? 'en' : 'de';
  const p = { ...LEGAL_PROVIDER, ...IMPRINT_PROVIDER_TEXT[lk] };
  return el('div', {
    className: 'rkf-legal-content',
    children: [
      section(
        copy.publisherHeading,
        field(copy.legalName, p.legalName),
        field(copy.representative, p.representative),
        field(copy.postalAddress, p.postalAddress),
        field(copy.email, p.email),
        field(copy.website, p.website),
        field(copy.register, p.register),
      ),
      section(IMPRINT_LICENSE_TEXT[lk].heading, para(IMPRINT_LICENSE_TEXT[lk].text)),
      section(copy.operatorHeading, para(copy.operatorText)),
    ],
  });
}

/** Builds the deployment-aware "Privacy notice" tab content. */
export function buildPrivacyContent(lang, options = {}) {
  const { privacy: copy } = resolveRuntimeCopy(lang, options);
  const deletionButton = el('button', {
    className: 'rkf-deletion-btn',
    attrs: { type: 'button' },
    text: copy.deletionButton,
  });
  deletionButton.addEventListener('click', () => showDataDeletionConsole({ lang }));
  const deletionChildren = copy.deletionText
    ? [para(copy.deletionText), deletionButton]
    : [deletionButton];
  return el('div', {
    className: 'rkf-legal-content',
    children: [
      section(copy.controllerHeading, para(copy.controllerText)),
      section(copy.purposeHeading, para(copy.purposeText)),
      section(
        copy.storageHeading,
        para(copy.storageText),
        ...(copy.workingFileText ? [para(copy.workingFileText)] : []),
      ),
      section(copy.exportHeading, para(copy.exportText)),
      section(copy.rightsHeading, para(copy.rightsText)),
      section(copy.deletionHeading, ...deletionChildren),
    ],
  });
}
