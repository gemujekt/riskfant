/**
 * @file components/info-dialog.js
 * @module components/info-dialog
 *
 * Click-only contextual help for the certification and risk information
 * buttons. The shared modal primitive owns focus trapping, focus restoration,
 * Escape and backdrop dismissal; this module owns only safe, localized content.
 */

import { getCurrentLanguage, t } from '../core/i18n.js';
import { showModal } from './modal.js';

const DIALOG_ID = 'rkf-context-info-dialog';

function translated(key, fallback = '') {
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return String(fallback || '');
  const value = t(cleanKey);
  return value && value !== cleanKey ? value : String(fallback || '');
}

function resolveTitle(anchor) {
  const fallback = anchor?.getAttribute?.('data-info-title') || '';
  const key = anchor?.getAttribute?.('data-info-title-key') || '';
  return translated(key, fallback) || translated('infoUi.dialogTitle', 'Information');
}

/**
 * Build the dialog body without interpreting imported/customized guidance as
 * markup. When guidance contains pipe-separated scale explanations, the first
 * segment is rendered as the introduction and the remaining segments as a
 * plain list. Every value reaches the DOM through textContent.
 *
 * @param {string} rawText
 * @returns {HTMLElement}
 */
export function buildInfoDialogContent(rawText) {
  const content = document.createElement('div');
  content.className = 'rkf-context-info-content';

  const copy = document.createElement('div');
  copy.className = 'rkf-context-info-copy';

  const guidance =
    rawText && typeof rawText === 'object'
      ? {
          description: String(rawText.description || '').trim(),
          examples: Array.isArray(rawText.examples)
            ? rawText.examples.map((item) => String(item || '').trim()).filter(Boolean)
            : [],
          assessmentRules: Array.isArray(rawText.assessmentRules)
            ? rawText.assessmentRules.map((item) => String(item || '').trim()).filter(Boolean)
            : [],
          external: rawText.external === true,
        }
      : null;

  if (guidance) {
    if (guidance.external) {
      const source = document.createElement('p');
      source.className = 'rkf-context-info-source';
      source.textContent = translated(
        'infoUi.customerSpecificSource',
        'Customer-specific · external/unreviewed',
      );
      copy.appendChild(source);
    }

    const paragraph = document.createElement('p');
    paragraph.className = 'rkf-context-info-lead';
    paragraph.textContent = guidance.description;
    copy.appendChild(paragraph);

    const appendSection = (titleKey, fallback, values) => {
      if (!values.length) return;
      const section = document.createElement('section');
      section.className = 'rkf-context-info-section';
      const heading = document.createElement('h3');
      heading.textContent = translated(titleKey, fallback);
      const list = document.createElement('ul');
      list.className = 'rkf-context-info-list';
      for (const value of values) {
        const item = document.createElement('li');
        item.textContent = value;
        list.appendChild(item);
      }
      section.append(heading, list);
      copy.appendChild(section);
    };

    appendSection('infoUi.examples', 'Examples', guidance.examples);
    appendSection('infoUi.assessmentRules', 'Assessment guidance', guidance.assessmentRules);
    content.appendChild(copy);
    return content;
  }

  const rows = String(rawText || '')
    .split(/\s*\|\s*/)
    .map((row) => row.trim())
    .filter(Boolean);

  if (rows.length > 1) {
    const paragraph = document.createElement('p');
    paragraph.className = 'rkf-context-info-lead';
    paragraph.textContent = rows[0];
    copy.appendChild(paragraph);

    const list = document.createElement('ul');
    list.className = 'rkf-context-info-list';
    for (const row of rows.slice(1)) {
      const item = document.createElement('li');
      item.textContent = row;
      list.appendChild(item);
    }
    copy.appendChild(list);
  } else {
    const paragraph = document.createElement('p');
    paragraph.textContent = rows[0] || '';
    copy.appendChild(paragraph);
  }

  content.appendChild(copy);
  return content;
}

/**
 * Open contextual help for a delegated iButton.
 *
 * @param {HTMLElement} anchor
 * @returns {boolean} true when a dialog was opened
 */
export function showInfoDialog(anchor) {
  if (!anchor?.getAttribute) return false;
  const text = String(anchor.getAttribute('data-tip') || '').trim();
  const guidanceId = String(anchor.getAttribute('data-rkf-guidance-id') || '').trim();
  const guidance = guidanceId
    ? globalThis.__rkfCustomizationRuntime?.getGuidanceContent?.(guidanceId, getCurrentLanguage())
    : null;
  if (!text && !guidance) return false;

  const content = buildInfoDialogContent(guidance || text);
  const descriptionId = `${DIALOG_ID}-description`;
  content.id = descriptionId;

  const controller = showModal({
    id: DIALOG_ID,
    title: resolveTitle(anchor),
    content,
    closeable: true,
    boxClass: 'rkf-context-info-dialog',
  });
  controller.element.setAttribute('aria-describedby', descriptionId);
  return true;
}
