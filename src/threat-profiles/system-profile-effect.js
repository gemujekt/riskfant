/**
 * @file threat-profiles/system-profile-effect.js
 *
 * DOM-free description of what one system profile option does in the application:
 * how many threats of the standard catalogue it recommends, rates as not relevant or
 * marks with a higher possible severity, and which threat groups are mainly concerned. Read from the
 * recommendation rules (src/data/threats/system-profile-rules.json, unchanged) through the profile
 * model; counted over the active threats of the standard catalogue (retired threats left out).
 * Both interfaces render the result with the texts of src/i18n/system-profile-help.js.
 */
import CATALOG from '../data/threats/catalog.json' with { type: 'json' };
import { optionById, RECOMMENDATION_AXES } from './system-profile-model.js';
import { SYSTEM_PROFILE_HELP } from '../i18n/system-profile-help.js';

const ACTIVE = new Map(
  (CATALOG.threats || []).filter((th) => !th.status).map((th) => [th.id, th.groupId]),
);
const activeOnly = (ids) => (ids || []).filter((id) => ACTIVE.has(id));

/**
 * Effect of one option.
 * @returns {{axis: string, kind: 'arch'|'raise'|'phase'|'none', recommended: number,
 *   notRelevant: number, higherSeverity: number, implies: string[], groups: string[]}}
 *   groups: up to three threat group ids with the most recommended threats, most first.
 */
export function optionEffect(axis, id) {
  const opt = optionById(axis, id);
  if (!opt) return null;
  if (!RECOMMENDATION_AXES.includes(axis)) {
    return {
      axis,
      kind: 'phase',
      recommended: 0,
      notRelevant: 0,
      higherSeverity: 0,
      implies: [],
      groups: [],
    };
  }
  const recommended = activeOnly(opt.recommended);
  const counts = new Map();
  for (const tid of recommended) {
    const g = ACTIVE.get(tid);
    counts.set(g, (counts.get(g) || 0) + 1);
  }
  const groups = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, 3)
    .map(([g]) => g);
  return {
    axis,
    kind: axis === 'arch' ? 'arch' : recommended.length ? 'raise' : 'none',
    recommended: recommended.length,
    notRelevant: activeOnly(opt.notRelevant).length,
    higherSeverity: activeOnly(opt.higherSeverity).length,
    implies: Array.isArray(opt.implies) ? opt.implies.slice() : [],
    groups,
  };
}

const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m));
const pickLang = (lang) => SYSTEM_PROFILE_HELP[lang === 'en' ? 'en' : 'de'];

/**
 * Sentences that describe the effect of an option, ready to render.
 * @param {string} axis
 * @param {string} id
 * @param {{lang?: string, groupName: (id: string) => string, optionName: (axis: string, id: string) => string}} ctx
 * @returns {string[]}
 */
export function optionEffectText(axis, id, { lang = 'de', groupName, optionName }) {
  const e = optionEffect(axis, id);
  const c = pickLang(lang).effect;
  if (!e) return [];
  if (e.kind === 'phase') return [c.phase];
  const out = [];
  if (e.kind === 'arch') {
    out.push(
      fill(e.notRelevant ? c.arch : c.archNoneNotRelevant, {
        r: e.recommended,
        n: e.notRelevant,
      }),
    );
    if (e.implies.length)
      out.push(fill(c.implies, { types: e.implies.map((x) => optionName('arch', x)).join(', ') }));
  } else if (e.kind === 'raise') {
    out.push(e.recommended === 1 ? c.raiseOne : fill(c.raise, { r: e.recommended }));
  } else {
    out.push(c.none);
  }
  if (e.higherSeverity)
    out.push(e.higherSeverity === 1 ? c.higherOne : fill(c.higher, { k: e.higherSeverity }));
  if (e.groups.length) out.push(fill(c.groups, { groups: e.groups.map(groupName).join('; ') }));
  return out;
}

/**
 * Everything the info field of an option shows besides its name and short description.
 * @returns {{rows: Array<{label: string, text: string}>, disclaimer: string|null}}
 */
export function optionHelp(axis, id, ctx) {
  const copy = pickLang(ctx.lang);
  const o = copy.options[`${axis}.${id}`] || {};
  const rows = [];
  if (o.examples) rows.push({ label: copy.labels.examples, text: o.examples });
  if (o.excludes) rows.push({ label: copy.labels.excludes, text: o.excludes });
  if (o.legal) rows.push({ label: copy.labels.legal, text: o.legal });
  const effect = optionEffectText(axis, id, ctx);
  if (effect.length) rows.push({ label: copy.labels.effect, text: effect.join(' ') });
  return { rows, disclaimer: o.legal ? copy.labels.disclaimer : null };
}

/** Explanation of the deployment phase question, shown with the question in both interfaces. */
export const phaseQuestionNote = (lang) => pickLang(lang).effect.phase;
/** The same explanation, short, next to the phase filter of the threat catalogue. */
export const phaseFilterNote = (lang) => pickLang(lang).phaseFilter;
