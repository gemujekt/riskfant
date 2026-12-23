/**
 * @file export/pdf/v3/lexicon.js
 * Mapping table of the PDF reports for model values that the content package
 * carries in one language only (legal references, titles and citations of the
 * legal sources). Presentation only: the data modules stay unchanged. Values
 * not listed here are printed unchanged.
 *
 * Wording without an established equivalent (e.g. "n. F." for "Digital Omnibus
 * replacement") is deliberately neutral.
 * @module export/pdf/v3/lexicon
 */

/** Legal references in the German report: [pattern, replacement]. */
const ARTICLE_DE = Object.freeze([
  [/ ?\(Digital Omnibus replacement\)/g, ' n. F.'],
  [/Law Enforcement Directive \(LED\)/g, 'Richtlinie (EU) 2016/680'],
  [/Regulation \(EU\) 2018\/1725 \(EUDPR\)/g, 'Verordnung (EU) 2018/1725'],
  [/,? as applicable/g, ', soweit anwendbar'],
  [/\bGDPR\b/g, 'DSGVO'],
  [/\bAnnex ([IVX]+)/g, 'Anhang $1'],
  [/Anhang ([IVX]+), (\d+)/g, 'Anhang $1 Nr. $2'],
  [/\bRegulation \(EU\)/g, 'Verordnung (EU)'],
]);

/** Legal reference in the report language. */
export function localizeArticleRef(value, locale) {
  let out = String(value ?? '');
  if (locale === 'de') ARTICLE_DE.forEach(([re, rep]) => (out = out.replace(re, rep)));
  return out;
}

/**
 * Title and issuing body of the legal sources in the other language:
 * { id: { de: [title, body, citation?], en: [...] } }. The content package
 * carries them in one language only.
 */
const SOURCE_TITLES = Object.freeze({
  'eu-ai-act-2024-1689': {
    de: [
      'Verordnung (EU) 2024/1689 (KI-Verordnung), geändert durch Verordnung (EU) 2026/1744; konsolidierte Fassung',
      'Europäische Union (EUR-Lex)',
    ],
  },
  'eu-ai-act-art-113': {
    de: [
      'KI-Verordnung, Art. 113: Inkrafttreten und Geltungsbeginn',
      'Europäische Kommission, Servicestelle zur KI-Verordnung',
    ],
  },
  'eu-ai-act-digital-omnibus-oj': {
    de: [
      'Verordnung (EU) 2026/1744 (Digitaler Omnibus zur KI), amtlicher Text im Amtsblatt',
      'Europäisches Parlament und Rat der Europäischen Union',
    ],
  },
  'ec-ai-act-page-2026-05': {
    de: ['Themenseite der Kommission zum Rechtsrahmen für KI', 'Europäische Kommission'],
  },
  'ep-oeil-digital-omnibus-ai-2026': {
    de: [
      'Verfahren 2025/0359(COD), Digitaler Omnibus zur KI',
      'Legislative Beobachtungsstelle des Europäischen Parlaments',
    ],
  },
  'ec-ai-system-definition-guidelines-2025': {
    de: [
      'Leitlinien zur Definition eines KI-Systems nach der KI-Verordnung',
      'Europäische Kommission',
    ],
  },
  'ec-ai-act-ai-literacy-faq-2025': {
    de: ['KI-Kompetenz: Fragen und Antworten', 'Europäische Kommission, Europäisches Büro für KI'],
  },
  'ec-ai-act-art50-guidelines-2026': {
    de: [
      'Leitlinien für die Umsetzung der Transparenzpflichten für bestimmte KI-Systeme gemäß Artikel 50 der KI-Verordnung',
      'Europäische Kommission',
    ],
  },
  'ec-ai-act-art50-faq-2026': {
    de: [
      'Transparenzpflichten nach Art. 50 KI-Verordnung: Fragen und Antworten',
      'Europäische Kommission',
    ],
  },
  'ec-ai-act-transparency-code-2026': {
    de: [
      'Verhaltenskodex zur Transparenz KI-generierter Inhalte',
      'Europäische Kommission, Europäisches Büro für KI',
    ],
  },
  'ec-ai-act-transparency-code-signing-faq-2026': {
    de: [
      'Unterzeichnung des Verhaltenskodex zur Transparenz KI-generierter Inhalte',
      'Europäische Kommission, Europäisches Büro für KI',
    ],
  },
  'ec-ai-act-transparency-code-opinion-2026': {
    de: [
      'Stellungnahme der Kommission zur Angemessenheit des Verhaltenskodex zur Transparenz KI-generierter Inhalte',
      'Europäische Kommission',
    ],
  },
  'ai-board-transparency-code-assessment-2026': {
    de: [
      'Bewertung des KI-Gremiums zur Angemessenheit des Verhaltenskodex zur Transparenz KI-generierter Inhalte',
      'Europäisches KI-Gremium',
    ],
  },
  'gdpr-2016-679': {
    de: [
      'Verordnung (EU) 2016/679 (DSGVO), amtlicher Text im Amtsblatt',
      'Europäische Union (EUR-Lex)',
    ],
  },
  'bdsg-2018': {
    en: [
      'Federal Data Protection Act (BDSG), official consolidated text',
      'Federal Ministry of Justice, Federal Office of Justice',
      'as last amended by Art. 3 of the Act of 12 May 2026 (BGBl. 2026 I No. 139, BDSG part in force from 20 November 2026) and Art. 3 of the Act of 3 July 2026 (BGBl. 2026 I No. 199, in force since 10 July 2026)',
    ],
  },
  'cjeu-c-634-21-schufa': {
    de: [
      'Urteil in der Rechtssache C-634/21, SCHUFA Holding (Scoring)',
      'Gerichtshof der Europäischen Union (CURIA)',
    ],
  },
  'cjeu-c-311-18-schrems-ii': {
    de: [
      'Urteil in der Rechtssache C-311/18, Data Protection Commissioner gegen Facebook Ireland und Schrems',
      'Gerichtshof der Europäischen Union (CURIA)',
    ],
  },
  'edpb-wp248-dpia-guidelines': {
    de: [
      'Leitlinien zur Datenschutz-Folgenabschätzung (WP 248 rev.01)',
      'Europäischer Datenschutzausschuss, Artikel-29-Datenschutzgruppe',
    ],
  },
  'edpb-wp251-automated-decisions': {
    de: [
      'Leitlinien zu automatisierten Entscheidungen im Einzelfall und Profiling (WP 251 rev.01)',
      'Europäischer Datenschutzausschuss, Artikel-29-Datenschutzgruppe',
    ],
  },
  'edpb-guidelines-2-2018-art49': {
    de: [
      'Leitlinien 2/2018 zu den Ausnahmen nach Art. 49 DSGVO',
      'Europäischer Datenschutzausschuss',
    ],
  },
  'edpb-guidelines-05-2020-consent': {
    de: ['Leitlinien 05/2020 zur Einwilligung nach der DSGVO', 'Europäischer Datenschutzausschuss'],
  },
  'edpb-guidelines-07-2020-controller-processor': {
    de: [
      'Leitlinien 07/2020 zu den Begriffen Verantwortlicher und Auftragsverarbeiter',
      'Europäischer Datenschutzausschuss',
    ],
  },
  'edpb-guidelines-9-2022-breach': {
    de: [
      'Leitlinien 9/2022 zur Meldung von Verletzungen des Schutzes personenbezogener Daten',
      'Europäischer Datenschutzausschuss',
    ],
  },
  'edpb-recommendations-01-2020-transfers': {
    de: [
      'Empfehlungen 01/2020 zu Maßnahmen, die Übermittlungsinstrumente ergänzen',
      'Europäischer Datenschutzausschuss',
    ],
  },
  'edpb-opinion-28-2024-ai-models': {
    de: [
      'Stellungnahme 28/2024 zu Datenschutzaspekten der Verarbeitung personenbezogener Daten im Zusammenhang mit KI-Modellen',
      'Europäischer Datenschutzausschuss',
    ],
  },
  'dsk-muss-liste-art35-4': {
    en: [
      'List of processing operations under Art. 35(4) GDPR for the non-public sector (must-list)',
      'German Data Protection Conference (DSK)',
    ],
  },
});

const MONTHS_DE = Object.freeze({
  January: 'Januar',
  February: 'Februar',
  March: 'März',
  April: 'April',
  May: 'Mai',
  June: 'Juni',
  July: 'Juli',
  August: 'August',
  September: 'September',
  October: 'Oktober',
  November: 'November',
  December: 'Dezember',
});

/** Citation of a legal source in the report language (the model is mostly English). */
function localizeSourceVersion(value, locale) {
  const s = String(value ?? '');
  if (locale !== 'de') return s;
  return s
    .replace(
      /^OJ L 2024\/1689, 12\.07\.2024, as amended by Regulation \(EU\) 2026\/1744 \(OJ L 2026\/1744, 24\.07\.2026\); consolidated version (\S+)$/,
      'ABl. L 2024/1689 vom 12.07.2024, geändert durch Verordnung (EU) 2026/1744 (ABl. L 2026/1744 vom 24.07.2026); konsolidierte Fassung $1',
    )
    .replace(/^OJ L (\d+), (\S+)$/, 'ABl. L $1 vom $2')
    .replace(/^Regulation \(EU\) (\S+) Article (\d+)$/, 'Verordnung (EU) $1, Art. $2')
    .replace(/^Regulation \(EU\) /, 'Verordnung (EU) ')
    .replace(
      /^Judgment of (\d+) (\w+) (\d{4})/,
      (m, d, mo, y) => `Urteil vom ${d}. ${MONTHS_DE[mo] || mo} ${y}`,
    )
    .replace(/^Opinion /, 'Stellungnahme ')
    .replace(/^Guidelines /, 'Leitlinien ');
}

/** Name of an official version (artefact) in the report language. */
export function localizeArtifactTitle(value, locale) {
  const s = String(value ?? '');
  if (locale === 'de') {
    if (/German/i.test(s)) return 'deutsche Amtsblattfassung (PDF)';
    if (/English/i.test(s)) return 'englische Amtsblattfassung (PDF)';
  } else {
    if (/German/i.test(s)) return 'German Official Journal version (PDF)';
    if (/English/i.test(s)) return 'English Official Journal version (PDF)';
  }
  return s;
}

/**
 * Title, issuing body and citation of a legal source in the report language.
 * `version` is the model's citation, already prepared for the language; the
 * table replaces it only where it carries its own version.
 */
export function localizeLegalSource(source, version, locale) {
  const id = source?.id || source?.sourceRef || '';
  const map = SOURCE_TITLES[id]?.[locale];
  return {
    id,
    title: map?.[0] || String(source?.title || ''),
    authority: map?.[1] || String(source?.authority || ''),
    version: map?.[2] || localizeSourceVersion(version, locale),
  };
}
