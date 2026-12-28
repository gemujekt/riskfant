// Names and references of the frameworks as the interface shows them. The catalogue stores legal
// references in English ("Article 53(1)(a)", "Art. 9(3)"); the German interface writes
// "Art. 53 Abs. 1 Buchst. a". Works on single identifiers and on running text.
import { lang } from '../../lib/lang.js';

const LEVELS = ['Abs.', 'Buchst.', 'Ziffer'];
const CITE =
  /\b(?:Article|Art\.)\s+(\d+[a-z]?(?:\([0-9a-z]+\))*(?:\u2013\([0-9a-z]+\))?(?:,\s*(?:\d+[a-z]?(?:\([0-9a-z]+\))+|\([0-9a-z]+\)))*)/gi;
function citeDe(list) {
  const out = [];
  let cur = null;
  for (const tok of list.split(/,\s*/)) {
    const m = tok.match(/^(\d+[a-z]?)((?:\([0-9a-z]+\))*)(?:\u2013\(([0-9a-z]+)\))?$/i);
    if (m) {
      const parts = [...m[2].matchAll(/\(([0-9a-z]+)\)/gi)].map((x) => [x[1]]);
      cur = { art: m[1], parts, to: m[3] };
      out.push(cur);
    } else if (cur && cur.parts.length)
      cur.parts[cur.parts.length - 1].push(tok.replace(/[()]/g, ''));
    else out.push({ raw: tok });
  }
  return out
    .map((c) =>
      c.raw
        ? c.raw
        : `Art. ${c.art}${c.parts.map((p, i) => ` ${LEVELS[i] || ''} ${p.join(', ')}`).join('')}${c.to ? ` bis ${c.to}` : ''}`.replace(
            /\s+/g,
            ' ',
          ),
    )
    .join(', ');
}
export function deCite(text) {
  if (lang() !== 'de') return text;
  return String(text ?? '')
    .replace(CITE, (_, list) => citeDe(list))
    .replace(
      /\bAnnex ([IVX]+)(?:, point (\d+)(?:\(([a-z])\))?)?/g,
      (_, annex, point, letter) =>
        `Anhang ${annex}${point ? ` Nr. ${point}` : ''}${letter ? ` Buchst. ${letter}` : ''}`,
    )
    .replace(/\bEDPB Opinion\b/g, 'EDSA-Stellungnahme')
    .replace(/\bSections (\d[\d.]*)\u2013(\d[\d.]*)/g, 'Abschnitte $1 bis $2')
    .replace(/\bSection (\d[\d.]*)/g, 'Abschnitt $1');
}
// Catalog texts carry English legal terms; the German interface shows them in plain German.
const DE_TERMS = [
  [
    /\bProvider eines GPAI-Modells\b/g,
    'Anbieter eines KI-Modells mit allgemeinem Verwendungszweck',
  ],
  [/\bProvider von GPAI-Modellen\b/g, 'Anbieter von KI-Modellen mit allgemeinem Verwendungszweck'],
  [
    /\bfreie\/Open-Source-GPAI-Modelle\b/g,
    'freie und quelloffene KI-Modelle mit allgemeinem Verwendungszweck',
  ],
  [/\bGPAI-Modell(s|en)?\b/g, (_, e) => `KI-Modell${e || ''} mit allgemeinem Verwendungszweck`],
  [/\bProvider(n)?\b/g, 'Anbieter$1'],
  [/\bDeployer(n)?\b/g, 'Betreiber$1'],
  [/\bkein technischer Mitigations-Control\b/g, 'keine technische Schutzmaßnahme'],
  [/\bMitigations-Control\b/g, 'Schutzmaßnahme'],
  [/\bder Threat-Name\b/g, 'der Name der Bedrohung'],
  [/\bwenn der Threat\b/g, 'wenn die Bedrohung'],
  [/\bDer Threat\b/g, 'Die Bedrohung'],
  [/\bder Threat\b/g, 'die Bedrohung'],
  [/\bim Opinion\b/g, 'in der Stellungnahme'],
  [/\bAutomation Bias\b/g, 'Automatisierungsverzerrung'],
  [/\bEntwicklung\/Design\b/g, 'Entwicklung und Gestaltung'],
  [/\bEntwicklung\/Verwendung\b/g, 'Entwicklung oder Verwendung'],
  [/\bBetriebsüberwachung\/Weitergabe\b/g, 'Betriebsüberwachung und Weitergabe'],
];
export function deText(text) {
  if (lang() !== 'de') return text;
  return deCite(DE_TERMS.reduce((s, [re, to]) => s.replace(re, to), String(text ?? '')));
}
// Framework names of the German interface: the regulations by their German short names.
export function fwName(fwId, label) {
  if (lang() !== 'de') return label;
  return { euAiAct: 'EU-KI-VO', gdpr: 'DSGVO' }[fwId] || label;
}
// BIML identifiers are raw catalog keys ("[inference:9:hosting]"): shown as "inference 9, Hosting".
function bimlId(id) {
  const m = String(id || '').match(/^\[?([a-z0-9-]+):(\d+):([^\]]+)\]?$/i);
  if (!m) return id;
  const name = m[3].replace(/[-_]/g, ' ');
  return `${m[1]} ${m[2]}, ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}
export const refId = (fwId, id) => (fwId === 'biml' ? bimlId(id) : deCite(id));

/** Everything a search has to find the references of a threat by: `mappings` { framework: [reference] }. */
export const referenceWords = (mappings, labelOf) =>
  Object.entries(mappings || {}).flatMap(([fwId, ids]) => {
    const list = [ids].flat().filter(Boolean);
    return list.length ? [fwName(fwId, labelOf(fwId)), ...list, ...list.map((id) => refId(fwId, id))] : [];
  });
