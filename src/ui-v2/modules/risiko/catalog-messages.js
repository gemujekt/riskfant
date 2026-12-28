// What the check of a catalogue file (data/threats/catalog-validate.js) found, in words. The check names
// places of the file ("threats[1].id 'T-001' is duplicated."); the interface names the entry the way a
// person counts it and what happens to it. Pure functions, unit-tested in Node
// (tests/test-catalog-messages.mjs).

const ENTRY = '^(?:strict: )?threats\\[(\\d+)\\]';
const rule = (code, rest, flags = '') => ({ code, re: new RegExp(ENTRY + rest, flags) });

// Reasons for a refusal.
const ERRORS = [
  rule('duplicateId', "\\.id '(.*)' is duplicated"),
  rule('duplicateNumber', '\\.number (\\d+) is duplicated'),
  rule('noObject', ' (?:is not|must be) an object'),
  { code: 'noThreats', re: /^threats\[\] must contain|^Missing required field: threats|^No valid threats/ },
  { code: 'noCatalog', re: /^Catalog must be/ },
  { code: 'tooMany', re: /^threats\[\] exceeds hard limit of (\d+)/, value: 1 },
];
// What is adapted when a catalogue is taken over.
const WARNINGS = [
  rule('phase', '\\.phase missing or unknown'),
  rule('type', '\\.riskType/type missing or unknown'),
  rule('number', '\\.number (?:\\d+ duplicated|missing); assigned (\\d+)'),
  rule('name', '\\.name missing'),
  rule('measures', '\\.recommendedMitigations(?:\\[\\d+\\])?.*(?:dropped|truncated)'),
  rule('references', '\\.mappings\\..*(?:dropped|truncated)'),
];

function read(messages, rules) {
  const found = new Map();
  let other = 0;
  for (const message of messages || []) {
    const hit = rules.map((r) => ({ r, m: String(message).match(r.re) })).find((x) => x.m);
    if (!hit) {
      other += 1;
      continue;
    }
    const { r, m } = hit;
    const byEntry = r.value === undefined;
    const item = found.get(r.code) || { code: r.code, entries: [], values: [] };
    if (byEntry && m[1] !== undefined && !item.entries.includes(Number(m[1]) + 1))
      item.entries.push(Number(m[1]) + 1);
    const value = byEntry ? m[2] : m[r.value];
    if (value !== undefined) item.values.push(value);
    found.set(r.code, item);
  }
  return { items: [...found.values()], other };
}

/** Errors as { items: [{ code, entries, values }], other }; `other` counts what has no wording. */
export const catalogErrors = (errors) => read(errors, ERRORS);
/** Adaptations in the same shape. Notes on the form of the file are no adaptation and are left out. */
export const catalogWarnings = (warnings) => read(warnings, WARNINGS).items;

const SHOWN = 5;
/** One sentence for a finding. `t`: translate function; keys v2.risiko.catalogCheck.<code>. */
export function catalogSentence({ code, entries, values }, t) {
  const more = entries.length - SHOWN;
  const place = more > 0 ? 'entriesMore' : entries.length === 1 ? 'entry' : 'entries';
  return t(`v2.risiko.catalogCheck.${code}`, {
    where: t(`v2.risiko.catalogCheck.${place}`, { list: entries.slice(0, SHOWN).join(', '), n: more }),
    value: [...new Set(values)].slice(0, SHOWN).join(', '),
  });
}
