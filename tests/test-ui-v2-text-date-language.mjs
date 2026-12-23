#!/usr/bin/env node
// A date inside a free text reads in the language of that text, not of the interface.
// German evidence of the learning example ("Backup- und Restore-Übung vom 02.07.2026") stays German
// in the English interface and its date must not be rewritten to "vom Jul 2, 2026" by the text rules
// of the interface (src/ui-v2/lib/dom.js noDots/keepUnits). English texts still follow the US format.
import assert from 'node:assert/strict';

const { setLanguage } = await import('../src/core/i18n.js');
const { noDots } = await import('../src/ui-v2/lib/dom.js');
const NB = / | |⁠/g;
const plain = (s) => noDots(s).replace(NB, ' ');

let failures = 0;
const check = (label, fn) => {
  try {
    fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures++;
    console.log(`FEHL ${label}\n     ${e.message.split('\n').join('\n     ')}`);
  }
};

setLanguage('en');
check('EN-Oberfläche: deutscher Freitext behält das deutsche Datum', () => {
  for (const [text, date] of [
    [
      'Fiktiver Demo-Nachweis: Backup- und Restore-Übung vom 02.07.2026 sowie Business-Continuity-Test.',
      '02.07.2026',
    ],
    ['Stellungnahme vom 22.07.2026 liegt vor.', '22.07.2026'],
    ['Übung vom 02.07.2026', '02.07.2026'],
    ['Die Anforderungen gelten ab 02.12.2027 für Systeme nach Anhang III.', '02.12.2027'],
  ]) {
    const out = plain(text);
    assert.ok(out.includes(date), `${text} -> ${out}`);
    assert.doesNotMatch(out, /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/, out);
  }
});
// Own German free texts without umlaut or many function words. A German preposition
// directly before the date is enough on its own; the language heuristic of the whole text is not needed.
check('EN-Oberfläche: deutsches Präpositionswort vor dem Datum genügt (ohne Umlaut)', () => {
  for (const [text, date] of [
    ['Audit vom 02.07.2026', '02.07.2026'],
    ['Pentest-Bericht vom 02.07.2026', '02.07.2026'],
    ['Freigabe am 02.07.2026', '02.07.2026'],
    ['DSFA-Review vom 2026-07-02', '02.07.2026'],
    ['Penetrationstest am 15.06.2026 abgeschlossen', '15.06.2026'],
    ['Vertrag gültig bis 31.12.2026', '31.12.2026'],
    ['Vertrag bis 31.12.2026', '31.12.2026'],
    ['Schulung seit 2026-01-15', '15.01.2026'],
    ['Stand: 01.10.2026', '01.10.2026'],
    ['Am 02.07.2026 Audit, Review zum 2026-08-01', '02.07.2026'],
  ]) {
    const out = plain(text);
    assert.ok(out.includes(date), `${text} -> ${out}`);
    assert.doesNotMatch(out, /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/, out);
  }
});
check('EN-Oberfläche: englische Präposition vor dem Datum bleibt US-Format', () => {
  assert.match(plain('Audit on 02.07.2026'), /Jul 2, 2026/);
  assert.match(plain('Contract valid until 31.12.2026'), /Dec 31, 2026/);
  assert.match(plain('Review from 2026-07-02'), /Jul 2, 2026/);
  assert.match(plain('Pen test since 15.06.2026 by the team'), /Jun 15, 2026/);
});
check('EN-Oberfläche: ISO-Datum im deutschen Freitext deutsch', () => {
  const out = plain('Prüfung der Rechtsquellen vom 2026-10-07 und Freigabe');
  assert.match(out, /07\.10\.2026/, out);
});
check('EN-Oberfläche: englischer Text folgt weiter dem US-Format', () => {
  assert.match(plain('Legal sources checked on 07.10.2026'), /Oct 7, 2026/);
  assert.match(plain('Oldest review 2026-10-07'), /Oct 7, 2026/);
  assert.match(plain('Applies from 2 August 2026'), /August 2, 2026/);
});
setLanguage('de');
check('DE-Oberfläche: ISO-Datum wird deutsch', () => {
  assert.match(plain('ältester Prüfstand 2026-10-07'), /07\.10\.2026/);
});

// A textarea shows the stored text as its content. If the text rules rewrote that content, saving the
// field would write the rewritten text back into the assessment. User input in a textarea therefore
// stays exactly as stored (date, separators, dashes, spelling).
{
  class Node {
    constructor(tag) {
      this.tagName = tag;
      this.children = [];
      this.attrs = {};
      this.nodeType = 1;
    }
    setAttribute(k, v) {
      this.attrs[k] = v;
    }
    addEventListener() {}
    append(...n) {
      this.children.push(...n);
    }
  }
  globalThis.document = {
    createElement: (t) => new Node(t.toUpperCase()),
    createElementNS: (ns, t) => new Node(t),
    createTextNode: (t) => ({ nodeType: 3, nodeValue: t }),
    createDocumentFragment: () => new Node('#fragment'),
  };
  const { h } = await import('../src/ui-v2/lib/dom.js');
  const stored = 'Backup- und Restore-Übung vom 02.07.2026 · Test 2026-07-02 - organisation';
  for (const L of ['en', 'de']) {
    setLanguage(L);
    check(
      `${L.toUpperCase()}-Oberfläche: Textfeld zeigt den gespeicherten Freitext unverändert`,
      () => {
        const ta = h('textarea', {}, stored);
        assert.equal(ta.children.map((c) => c.nodeValue).join(''), stored);
      },
    );
  }
}

if (failures) {
  console.log(`${failures} Fehler`);
  process.exit(1);
}
console.log('Datumsangaben in Freitexten folgen der Sprache des Textes');
