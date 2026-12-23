/**
 * @file threats/threat-identity.ts
 *
 * One rule for "the same threat in two catalogues". Measures, AI proposals and the comparison all
 * refer to a threat by its number or ID; after a catalogue was replaced, the same ID can stand for
 * another content. All of them ask this function before they carry anything over.
 *
 * The same threat has the same ID and the same name or the same description. The other texts do not
 * count: a short text alone says too little about the content.
 *
 * A text is compared by its dictionary key. A shipped text keeps its key when its wording is
 * corrected in a later version, so a corrected shipped catalogue still holds the same threats. A
 * text of an own catalogue has a key derived from its content, so another wording is another text.
 * Without a key on both sides the literal texts are compared.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

const squash = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

function stableIdOf(threat: any): string {
  for (const value of [threat?.stableId, threat?.id]) {
    const id = squash(value).toUpperCase();
    if (/^T-\d+$/.test(id)) return id;
  }
  // A normalized comparison threat carries its number as `id`.
  const number = Number(threat?.number ?? threat?.id);
  return Number.isInteger(number) && number > 0 ? `T-${String(number).padStart(3, '0')}` : '';
}

function sameText(keyA: unknown, keyB: unknown, textA: unknown, textB: unknown): boolean {
  if (squash(keyA) && squash(keyB)) return squash(keyA) === squash(keyB);
  return squash(textA) !== '' && squash(textA) === squash(textB);
}

/** True when both catalogue entries are the same threat; false in every case of doubt. */
export function isSameThreat(a: any, b: any): boolean {
  const id = stableIdOf(a);
  if (!id || id !== stableIdOf(b)) return false;
  return (
    sameText(a.nameKey, b.nameKey, a.name, b.name) ||
    sameText(
      a.descriptionKey || a.descKey,
      b.descriptionKey || b.descKey,
      a.description,
      b.description,
    )
  );
}
