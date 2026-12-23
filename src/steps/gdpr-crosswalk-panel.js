/**
 * @file src/steps/gdpr-crosswalk-panel.js
 * @module steps/gdpr-crosswalk-panel
 *
 * AI Act x GDPR dual-regulation panel.
 *
 * The panel presents `data/crosswalk/aiact-dsgvo.js`: four overlap areas,
 * article pairings, consolidation logic, resolver and summary. The DORA
 * crosswalk of the same design has its own panel, a PDF section and an XLSX
 * sheet.
 *
 * Descriptive governance evidence, NOT a conformity statement: the panel says
 * where one piece of evidence can serve both regimes, not that a regime is
 * met. The disclaimer sits above the table.
 *
 * DOM nodes instead of HTML strings (createElement + textContent), so the
 * render gate and the delivery CSP hold; same construction as
 * dora-evidence-panel.js.
 */

import { getState } from '../core/state.js';
import { getCurrentLanguage, tFor } from '../core/i18n.js';
import {
  extractCoverageFromObligations,
  resolveCrosswalk,
  summarizeCrosswalk,
} from '../data/crosswalk/aiact-dsgvo.js';
import { SECTIONS } from '../data/dsgvo/questions.js';

/**
 * Area key -> i18n key.
 *
 * The panel texts live in src/i18n (DE/EN parity-checked), NOT as inline
 * `{ de, en }` literals: the inline-i18n gate is a ratchet and does not allow
 * new bilingual literals outside src/i18n.
 */
function fmt(template, ...values) {
  return String(template ?? '').replace(/\{(\d+)\}/g, (match, index) => {
    const value = values[Number(index)];
    return value === undefined ? match : String(value);
  });
}

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/**
 * EU AI Act obligation IDs from the step 5 slice.
 * Depending on their origin, the slice holds strings or objects with `id`.
 * @returns {string[]}
 */
export function readAiActObligationIds(aiactState = getState('aiact')) {
  const raw = aiactState?.obligations;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => (typeof entry === 'string' ? entry : entry?.id))
    .filter((id) => typeof id === 'string' && id.length > 0);
}

/**
 * GDPR article numbers the assessment actually addressed.
 *
 * "Addressed" means ANSWERED, not "present in the catalogue"; otherwise every
 * row would always be green and the panel worthless. The article numbers are
 * read from the `article` field of the answered questions; paragraph details
 * and recitals are dropped because the crosswalk pairs at article level.
 *
 * @param {object} answers - flat GDPR answers
 * @returns {string[]} article numbers, e.g. ['13','22','30','32']
 */
export function readAddressedDsgvoArticles(answers = {}) {
  const negativeAnswers = new Set([
    'no',
    'none',
    'unclear',
    'unknown',
    'notApplicable',
    'not-applicable',
    'na',
    'n/a',
    'false',
  ]);
  const addressed = new Set();
  for (const section of SECTIONS) {
    for (const question of section.questions || []) {
      const value = answers?.[question.id];
      if (value === undefined || value === null || value === '') continue;
      if (Array.isArray(value) && value.length === 0) continue;
      const values = Array.isArray(value) ? value : [value];
      if (values.every((entry) => negativeAnswers.has(String(entry ?? '').trim()))) {
        continue;
      }
      const article = String(question.article || '');
      // "Art. 13, Art. 14" / "Art. 35 Abs. 7 lit. a" / "Art. 5(1)(c)"
      for (const match of article.matchAll(/Art\.\s*(\d+)/gi)) {
        addressed.add(match[1]);
      }
    }
  }
  return [...addressed];
}

/**
 * Crosswalk register from both assessments.
 * Pure composition of the existing resolvers; no new domain logic here.
 */
export function buildGdprCrosswalkModel(answers = {}, aiactState = getState('aiact')) {
  const coverage = extractCoverageFromObligations(
    readAiActObligationIds(aiactState),
    readAddressedDsgvoArticles(answers),
  );
  const rows = resolveCrosswalk(coverage);
  return { rows, summary: summarizeCrosswalk(rows) };
}

/**
 * Panel as a DOM node.
 * @param {object} answers - flat GDPR answers
 * @returns {HTMLElement}
 */
export function renderGdprCrosswalkNode(answers = {}) {
  const lang = getCurrentLanguage() === 'de' ? 'de' : 'en';
  const L = (key) => tFor(key, lang);
  const { rows, summary } = buildGdprCrosswalkModel(answers);

  const section = el('div', 'gdpr-crosswalk-section');
  section.id = 'gdpr-crosswalk-section';
  section.append(
    el('h3', 'gdpr-crosswalk-title', L('gdpr.crosswalk.title')),
    el('p', 'gdpr-crosswalk-intro', L('gdpr.crosswalk.intro')),
  );
  const disclaimer = el('p', 'gdpr-crosswalk-disclaimer', L('gdpr.crosswalk.disclaimer'));
  disclaimer.setAttribute('role', 'note');
  section.append(disclaimer);

  section.append(
    el(
      'p',
      'gdpr-crosswalk-summary',
      fmt(L('gdpr.crosswalk.summary'), summary.consolidatable, summary.total, summary.gaps),
    ),
  );

  const coveredLabel = L('gdpr.crosswalk.covered');
  const openLabel = L('gdpr.crosswalk.open');
  const list = el('ul', 'gdpr-crosswalk-list');
  for (const row of rows) {
    const item = el('li', `gdpr-crosswalk-row${row.consolidatable ? ' is-consolidatable' : ''}`);
    const localizedArea = L(row.labelKey);
    item.append(
      el(
        'div',
        'gdpr-crosswalk-area',
        localizedArea && localizedArea !== row.labelKey ? localizedArea : row.labelFallback,
      ),
    );

    const sides = el('div', 'gdpr-crosswalk-sides');
    sides.append(
      el(
        'span',
        `gdpr-crosswalk-side${row.aiActCovered ? ' is-covered' : ''}`,
        `${L('gdpr.crosswalk.aiActSide')} Art. ${row.aiActArticles.join(', ')} - ${row.aiActCovered ? coveredLabel : openLabel}`,
      ),
      el(
        'span',
        `gdpr-crosswalk-side${row.dsgvoCovered ? ' is-covered' : ''}`,
        `${L('gdpr.crosswalk.dsgvoSide')} Art. ${row.dsgvoArticles.join(', ')} - ${row.dsgvoCovered ? coveredLabel : openLabel}`,
      ),
    );
    item.append(sides);

    if (row.consolidatable) {
      const localizedConsolidation = L(row.consolidationKey);
      item.append(
        el(
          'div',
          'gdpr-crosswalk-consolidation',
          localizedConsolidation && localizedConsolidation !== row.consolidationKey
            ? localizedConsolidation
            : row.consolidationFallback,
        ),
      );
    }
    list.append(item);
  }
  section.append(list);
  return section;
}
