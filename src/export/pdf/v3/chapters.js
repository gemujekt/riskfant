/**
 * @file export/pdf/v3/chapters.js
 * Which chapters a legal report writes. Numbers, annex letters, references and the reading guide follow
 * them, so a chapter that is not written is mentioned nowhere.
 * @module export/pdf/v3/chapters
 */

import { tFor } from '../../../core/i18n.js';
import { chosenSectionsText, writtenSections } from '../../report-sections.js';
import { makeDict, sectionLabel } from './shared.js';

const L = makeDict('pdf.v3');
const ANNEXES = ['sources', 'docInfo', 'approval'];

/**
 * @param {'aiact'|'gdpr'} report
 * @param {string[]} present chapters with content
 * @param {string[]|null} [chosen] choice of the user
 * @param {'de'|'en'} locale
 * @returns {{ has: (id: string) => boolean, numbers: Record<string, string>,
 *   letters: Record<string, string>, ref: (id: string) => string, included: string }}
 *   `ref`: "Chapter 3" or "Annex A", '' for a chapter that is not written; `included`: line for the
 *   document information, '' without a choice that leaves something out
 */
export function chapterPlan(report, present, chosen, locale) {
  const written = new Set(writtenSections(report, present, chosen));
  const has = (id) => written.has(id);
  const numbers = {};
  // The release is a row on the cover, not a chapter of these reports.
  [...written]
    .filter((id) => id !== 'release' && !ANNEXES.includes(id))
    .forEach((id, i) => (numbers[id] = String(i + 1)));
  const letters = {};
  ANNEXES.filter((id) => id === 'docInfo' || has(id)).forEach(
    (id, i) => (letters[id] = String.fromCharCode(65 + i)),
  );
  return {
    has,
    numbers,
    letters,
    ref: (id) =>
      numbers[id]
        ? sectionLabel(numbers[id])
        : letters[id]
          ? L('appendixLabel', locale, letters[id])
          : '',
    included: chosenSectionsText(report, present, chosen, locale),
  };
}

/** "a, b and c"; `and` in the report language. */
export function joinList(list, and) {
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} ${and} ${list[list.length - 1]}`;
}

// Lines of the contents in mm (drawTocRows in shared.js) that leave room for the guide on their page.
const GUIDE_ROOM = 190;
const contentsHeight = (heads) =>
  heads.reduce((h, head) => h + (head.level === 1 ? 8.8 : head.toc === false ? 0 : 5), 0);

/**
 * Columns of the reading guide (drawTocPage): per reader what the written chapters hold and a link to
 * each. A reader without a written chapter is left out; null when the contents fill the page.
 * @param {ReturnType<typeof chapterPlan>} plan
 * @param {{ level: number, toc?: boolean }[]} heads headings of the report (navChapterHead, navSubHead)
 * @param {Record<string, string>} keys jump target per chapter
 * @param {(id: string) => string} phrase what a chapter holds
 */
export function readingGuide(plan, heads, keys, phrase, locale) {
  if (contentsHeight(heads) > GUIDE_ROOM) return null;
  const chapters = Object.keys(plan.numbers);
  return [
    ['guideMgmt', chapters.filter((id) => id === 'summary')],
    // The first ones are enough for a start, and the page has room for them next to the contents.
    ['guideExpert', chapters.filter((id) => id !== 'summary').slice(0, 4)],
    ['guideAudit', Object.keys(plan.letters)],
  ]
    .filter(([, ids]) => ids.length)
    .map(([who, ids]) => {
      const what = joinList(ids.map(phrase), tFor('pdf.v3.ai.and', locale));
      return [
        L(who, locale),
        `${what.charAt(0).toUpperCase()}${what.slice(1)}.`,
        ids.map((id) => [keys[id], plan.ref(id)]),
      ];
    });
}
