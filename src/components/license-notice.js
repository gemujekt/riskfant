/**
 * @file components/license-notice.js
 * @module components/license-notice
 * @description
 * License notice of riskfant shown in the legal information. The application is licensed under the
 * Apache License, Version 2.0 and needs no acceptance before use.
 */

export const LICENSE_NOTICE_VERSION = 'Apache-2.0';
export const LICENSE_NOTICE_LAST_UPDATED = '2026-12-05';
const AUTHORITATIVE_TEXT_NOTE = Object.freeze({
  de: 'Maßgeblich ist der englische Lizenztext in der Datei LICENSE.',
  en: 'The English license text in the LICENSE file is authoritative.',
});

function isoToGermanDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : String(iso);
}

const META_DE = `Apache-Lizenz 2.0. Stand: ${isoToGermanDate(LICENSE_NOTICE_LAST_UPDATED)}. ${AUTHORITATIVE_TEXT_NOTE.de}`;
const META_EN = `Apache License 2.0. Last updated: ${LICENSE_NOTICE_LAST_UPDATED}. ${AUTHORITATIVE_TEXT_NOTE.en}`;

export const LICENSE_NOTICE_TEXT = Object.freeze({
  de: {
    title: 'Lizenz (Apache 2.0)',
    intro:
      'riskfant ist Open-Source-Software. Sie dürfen die Anwendung im Rahmen der Apache-Lizenz 2.0 nutzen, verändern und weitergeben, auch kommerziell. Eine Zustimmung vor der Nutzung ist nicht erforderlich.',
    meta: META_DE,
    sections: [
      {
        heading: 'Nutzung, Veränderung und Weitergabe',
        body:
          'Der Quellcode steht unter der Apache-Lizenz, Version 2.0. Bei der Weitergabe müssen eine Kopie der Lizenz, die Datei NOTICE und Hinweise auf vorgenommene Änderungen beiliegen.',
        bullets: [
          'Lizenztext: Datei LICENSE im Quellcode und im Releasepaket, auch unter https://www.apache.org/licenses/LICENSE-2.0',
          'Urheber- und Herkunftshinweise: Datei NOTICE',
          'Lizenztexte der Komponenten Dritter in der Anwendung: Datei THIRD_PARTY_LICENSES.md im Releasepaket',
          'Komponentenliste (SBOM) und Schwachstellenbewertung (VEX): unter Rechtliche Informationen, Drittanbieter-Übersicht',
        ],
      },
      {
        heading: 'Inhalte des Bedrohungskatalogs',
        body:
          'Beschreibungen, Maßnahmen, Begründungen und Vorfallzusammenfassungen des Bedrohungskatalogs stehen unter der Lizenz Creative Commons Namensnennung 4.0 International (CC BY 4.0). Bei Weiterverwendung nennen Sie Quelle, Katalogversion, Rechteinhaber und Lizenz und kennzeichnen Änderungen. Kennungen, Titel und Rechtstexte Dritter behalten ihre eigenen Bedingungen.',
        bullets: [
          'Einzelheiten: Datei LICENSE-CONTENT.md',
          'Quellen Dritter: Datei NOTICE',
        ],
      },
      {
        heading: 'Keine Gewährleistung, keine Rechtsberatung',
        body:
          'Die Software wird ohne Gewährleistung bereitgestellt, soweit gesetzlich zulässig (Abschnitte 7 und 8 der Lizenz). Ergebnisse sind Arbeitshilfen für eine eigene fachliche Bewertung und ersetzen keine Rechtsberatung.',
      },
      {
        heading: 'Name und Logo',
        body:
          'Die Lizenz gewährt keine Rechte an Name und Logo von riskfant (Abschnitt 6 der Lizenz). Veränderte Fassungen dürfen nicht den Eindruck erwecken, sie stammten vom ursprünglichen Projekt. Einzelheiten stehen in der Datei TRADEMARKS.md.',
      },
      {
        heading: 'Daten',
        body:
          'Die Anwendung arbeitet lokal im Browser. Bewertungen werden im Speicher dieses Browsers abgelegt und nur auf Ihre Veranlassung exportiert.',
      },
    ],
  },
  en: {
    title: 'License (Apache 2.0)',
    intro:
      'riskfant is open-source software. You may use, modify and redistribute the application under the Apache License 2.0, including for commercial purposes. No acceptance is required before use.',
    meta: META_EN,
    sections: [
      {
        heading: 'Use, modification and redistribution',
        body:
          'The source code is licensed under the Apache License, Version 2.0. Redistributions must include a copy of the license, the NOTICE file and notices of any changes made.',
        bullets: [
          'License text: LICENSE file in the source code and in the release package, also at https://www.apache.org/licenses/LICENSE-2.0',
          'Copyright and attribution notices: NOTICE file',
          'License texts of the third-party components inside the application: THIRD_PARTY_LICENSES.md in the release package',
          'Component list (SBOM) and vulnerability assessment (VEX): under Legal information, Third-party overview',
        ],
      },
      {
        heading: 'Threat catalogue content',
        body:
          'Descriptions, mitigations, rationales and incident summaries of the threat catalogue are licensed under Creative Commons Attribution 4.0 International (CC BY 4.0). When you reuse them, name the source, the catalogue version, the rights holders and the license, and indicate changes. Third-party identifiers, titles and legal texts keep their own terms.',
        bullets: [
          'Details: LICENSE-CONTENT.md file',
          'Third-party sources: NOTICE file',
        ],
      },
      {
        heading: 'No warranty, no legal advice',
        body:
          'The software is provided without warranty to the extent permitted by law (sections 7 and 8 of the license). Results support your own professional assessment and are not legal advice.',
      },
      {
        heading: 'Name and logo',
        body:
          'The license grants no rights to the riskfant name and logo (section 6 of the license). Modified versions must not suggest that they originate from the original project. See TRADEMARKS.md for details.',
      },
      {
        heading: 'Data',
        body:
          'The application runs locally in the browser. Assessments are stored in this browser and only exported at your request.',
      },
    ],
  },
});

/** License notice in the given interface language; German for any other language. */
export function licenseNoticeFor(lang) {
  const key = String(lang || '')
    .toLowerCase()
    .slice(0, 2);
  return LICENSE_NOTICE_TEXT[key] || LICENSE_NOTICE_TEXT.de;
}
