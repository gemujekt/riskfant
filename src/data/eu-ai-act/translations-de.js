/**
 * @file data/eu-ai-act/translations-de.js
 * @module data/eu-ai-act/translations-de
 * @description German translations for EU AI Act questionnaire + obligations.
 *
 * TERMINOLOGY (aligned with official German EU AI Act text, Reg. (EU) 2024/1689):
 *   Provider                  → Anbieter
 *   Deployer                  → Betreiber
 *   Distributor               → Händler
 *   Importer                  → Einführer
 *   Authorised Representative → Bevollmächtigter
 *   Product Manufacturer      → Produkthersteller
 *   AI system                 → KI-System
 *   High-risk                 → Hochrisiko
 *   Prohibited                → verboten
 *   Conformity assessment     → Konformitätsbewertung
 *   Notified body             → notifizierte Stelle
 *   Intended purpose          → Zweckbestimmung
 *   Substantial modification  → wesentliche Veränderung
 *   Market surveillance       → Marktüberwachungsbehörde
 *   Harmonised legislation    → Harmonisierungsrechtsvorschriften
 *   Fundamental Rights IA     → Grundrechte-Folgenabschätzung (FRIA)
 */

import { ANNEX_III_EXCEPTION_START_NOTE_DE } from './annex-iii-exception-start.js';
import { AI_ACT_NORM_CALENDAR } from './norm-calendar.js';

const PROHIBITED_PRACTICES_DEADLINE_DE = AI_ACT_NORM_CALENDAR.prohibitedPractices.labelDe;

export const TRANSLATIONS_DE = {
  // ─────────────────────────────────────────────────────────────────────
  // QUESTIONS
  // ─────────────────────────────────────────────────────────────────────
  questions: {
    A0: {
      sectionLabel: 'KI-System-Gate',
      title: 'Ist der Bewertungsgegenstand ein KI-System nach Art. 3(1)?',
      subtitle:
        'Die EU-KI-Verordnung gilt für KI-Systeme und GPAI-Modelle. Prüfen Sie diesen Gate vor Rollen- oder Risikopflichten.',
      hint: '<strong>Art. 3(1) — Definition KI-System:</strong><br>Ein KI-System ist ein maschinengestütztes System, das für einen in unterschiedlichem Grade autonomen Betrieb ausgelegt ist, nach der Betriebsaufnahme anpassungsfähig sein kann und aus Eingaben ableitet, wie Ausgaben wie Vorhersagen, Inhalte, Empfehlungen oder Entscheidungen erzeugt werden, die physische oder virtuelle Umgebungen beeinflussen können. Ist dies kein KI-System oder GPAI-Modell, sollte der EU-AI-Act-Flow hier enden und die Entscheidung dokumentiert werden.',
      options: {
        yes: {
          label: 'Ja — KI-System / GPAI-Modell',
          description:
            'Der Bewertungsgegenstand erfüllt die KI-System-Definition oder ist ein GPAI-Modell im AI-Act-Rahmen.',
        },
        unclear: {
          label: 'Unklar — rechtlich-technische Einstufung erforderlich',
          description:
            'Das System kann KI sein; konservativ fortfahren und die Einstufungsunsicherheit dokumentieren.',
        },
        no: {
          label: 'Nein — kein KI-System',
          description:
            'Der Bewertungsgegenstand liegt außerhalb des KI-System-/GPAI-Objektbereichs dieser Prüfung.',
        },
      },
    },

    E1: {
      sectionLabel: 'Art der Einrichtung',
      title: 'Welche Art von Einrichtung ist Ihre Organisation?',
      subtitle:
        'Wählen Sie die Rolle, die das Verhältnis Ihrer Organisation zum KI-System am besten beschreibt.',
      hint: '<strong>Warum das wichtig ist:</strong> Nach dem EU AI Act hängen Ihre Pflichten vollständig von Ihrer Rolle in der KI-Wertschöpfungskette ab. <strong>Anbieter</strong> tragen die umfangreichsten Pflichten — Konformitätsbewertung, technische Dokumentation, Registrierung und Marktbeobachtung. <strong>Betreiber</strong> haben geringere, aber dennoch erhebliche Pflichten, einschließlich Sorgfalts- und Aufsichtspflichten. <strong>Händler</strong> und <strong>Einführer</strong> haben Prüf- und Weitergabepflichten. Wählen Sie die Rolle, die Ihr <em>tatsächliches</em> Verhältnis zum KI-System widerspiegelt, nicht eine Wunschrolle.',
      options: {
        provider: {
          label: 'Anbieter',
          description:
            'Entwickelt ein KI-System oder lässt es entwickeln und bringt es unter eigenem Namen oder eigener Handelsmarke in Verkehr oder nimmt es in Betrieb.',
        },
        deployer: {
          label: 'Betreiber',
          description:
            'Verwendet ein KI-System in eigener Verantwortung (ausgenommen persönliche, nicht-berufliche Nutzung).',
        },
        distributor: {
          label: 'Händler',
          description:
            'Stellt KI-Systeme auf dem EU-Markt bereit (nicht als Anbieter oder Einführer).',
        },
        importer: {
          label: 'Einführer',
          description:
            'In der EU ansässige Stelle, die ein KI-System in Verkehr bringt, das den Namen einer nicht in der EU ansässigen Stelle trägt.',
        },
        productManufacturer: {
          label: 'Produkthersteller',
          description: 'Integriert ein KI-System in sein Produkt unter eigenem Namen.',
        },
        authorisedRepresentative: {
          label: 'Bevollmächtigter',
          description:
            'In der EU ansässige Stelle, die beauftragt ist, AI-Act-Pflichten im Namen eines Anbieters zu erfüllen.',
        },
      },
    },

    E1A: {
      sectionLabel: 'Art der Einrichtung',
      title:
        'Vertreten Sie den Anbieter eines KI-Systems oder eines KI-Modells mit allgemeinem Verwendungszweck?',
      subtitle: 'Wählen Sie beides, wenn Ihre Aufträge ein KI-System und ein Modell umfassen.',
      hint: '<strong>Zwei Aufträge mit unterschiedlichen Pflichten:</strong><br>Art. 22 regelt den Bevollmächtigten eines Anbieters von Hochrisiko-KI-Systemen. Art. 54 regelt den Bevollmächtigten eines Anbieters von KI-Modellen mit allgemeinem Verwendungszweck; er gilt seit dem 2. August 2025. In beiden Fällen bestimmt der schriftliche Auftrag die Aufgaben und muss mindestens die im jeweiligen Artikel genannten umfassen.',
      options: {
        aiSystem: {
          label: 'Anbieter eines KI-Systems',
          description:
            'Der Auftrag betrifft ein KI-System. Art. 22 gilt, wenn das System hochriskant ist.',
        },
        gpaiModel: {
          label: 'Anbieter eines KI-Modells mit allgemeinem Verwendungszweck',
          description: 'Der Auftrag betrifft ein Modell, zum Beispiel ein großes Sprachmodell.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description: 'Bis zur Klärung werden die Pflichten aus beiden Artikeln angezeigt.',
        },
      },
    },

    E1B: {
      sectionLabel: 'Art der Einrichtung',
      title: 'Greift für das vertretene Modell die Open-Source-Ausnahme nach Art. 54 Abs. 6?',
      subtitle:
        'Alle Voraussetzungen müssen erfüllt sein. Für Modelle mit systemischem Risiko gilt die Ausnahme nie.',
      hint: '<strong>Art. 54 Abs. 6:</strong><br>Die Pflicht gilt nicht für Anbieter von KI-Modellen, die unter einer freien und quelloffenen Lizenz bereitgestellt werden, die Zugang, Nutzung, Änderung und Verbreitung des Modells ermöglicht, und deren Parameter einschließlich der Gewichte, der Informationen über die Modellarchitektur und der Informationen über die Modellnutzung öffentlich zugänglich sind. Birgt das Modell systemische Risiken, gilt sie uneingeschränkt.',
      options: {
        exemptOpenSource: {
          label: 'Ja, alle Voraussetzungen sind erfüllt',
          description:
            'Freie und quelloffene Lizenz, öffentlich zugängliche Parameter, Angaben zu Architektur und Nutzung und kein systemisches Risiko.',
        },
        notExempt: {
          label: 'Nein',
          description:
            'Mindestens eine Voraussetzung fehlt, oder das Modell birgt systemische Risiken.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description: 'Bis zur Klärung werden die Pflichten aus Art. 54 angezeigt.',
        },
      },
    },

    E4: {
      sectionLabel: 'Organisation & Regulierungskontext',
      title: 'Welche Organisations- und Regulierungsrouting-Fakten treffen zu?',
      subtitle:
        'Erfassen Sie zusätzliche Anbieter-/Betreiberrollen, Verhältnismäßigkeit, Cyber Resilience Act, Bestandssysteme und zuständige Behörden getrennt von der primären Rolle.',
      hint: '<strong>Kontextfakten — AI Act in der Fassung der Verordnung (EU) 2026/1744:</strong><br>Die Rolle aus der Rollenfrage bleibt die primäre Rolle. Erfassen Sie hier jede zusätzliche Anbieter- oder Betreiberrolle, damit räumlicher Anwendungsbereich, rollengebundene Fragen und Hochrisikopflichten kumulativ bewertet werden. KMU- und SMC-Status können Verhältnismäßigkeit und Unterstützung beeinflussen, beseitigen aber keine materiellen Sicherheits- oder Grundrechtsschutzpflichten. CRA-Konformität begründet eine Vermutung für überlappende Cybersicherheitsanforderungen nach Art. 15 nur bei vollständiger Erfüllung aller Voraussetzungen von CRA Art. 12(1). Art. 111(2) stellt auf die erste Einheit desselben Typs und Modells sowie ein unverändertes Design ab. Die Behördenroute ist als Prüffaktor zu erfassen und wird nicht allein durch die Auswahl bestimmt.',
      options: {
        additionalProviderRole: {
          label: 'Die Organisation handelt für das bewertete KI-System auch als Anbieter',
          description:
            'Zusätzlich zur primären Rolle entwickelt die Organisation das System oder lässt es entwickeln und bringt es unter eigenem Namen oder eigener Handelsmarke in Verkehr oder nimmt es in Betrieb.',
        },
        additionalDeployerRole: {
          label: 'Die Organisation handelt für das bewertete KI-System auch als Betreiber',
          description:
            'Zusätzlich zur primären Rolle verwendet die Organisation das System in eigener Verantwortung für eine berufliche Tätigkeit.',
        },
        organisationSME: {
          label: 'Die Organisation ist ein KMU',
          description:
            'Der KMU-Status ist nach Empfehlung 2003/361/EG nachzuweisen und darf nicht nur aus dieser Auswahl abgeleitet werden.',
        },
        organisationSMC: {
          label: 'Die Organisation ist ein kleines Midcap-Unternehmen (SMC)',
          description:
            'Der SMC-Status richtet sich nach Empfehlung (EU) 2025/1099; die Verordnung (EU) 2026/1744 erweitert bestimmte Verhältnismäßigkeitsmaßnahmen auf SMCs.',
        },
        craArticle12Satisfied: {
          label:
            'Die Voraussetzungen des CRA Art. 12(1) sind für dieses Hochrisiko-KI-System belegt',
          description:
            'Das System fällt in den CRA-Anwendungsbereich; die einschlägigen Cybersicherheitsanforderungen sind von der EU-Konformitätserklärung nach CRA erfasst.',
        },
        article111LegacyTypeModel: {
          label:
            'Eine erste Einheit dieses Hochrisiko-Typs und -Modells liegt vor dem einschlägigen Kapitel-III-Termin',
          description:
            'Datum des ersten rechtmäßigen Inverkehrbringens bzw. der Inbetriebnahme und Gleichheit von Typ und Modell späterer Einheiten dokumentieren. Maßgeblich ist der 2. Dezember 2027 für Systeme nach Anhang III und der 2. August 2028 für Produkte nach Anhang I. Ist das System nach beiden Anhängen hochriskant, zählt der frühere Termin, der 2. Dezember 2027.',
        },
        significantDesignChange: {
          label: 'Das Hochrisiko-KI-System weist eine erhebliche Designänderung auf',
          description:
            'Eine erhebliche Designänderung nach dem einschlägigen Termin kann die Bestandssystembehandlung nach Art. 111(2) beenden und eine vollständige Hochrisiko-Prüfung auslösen.',
        },
        aiOfficeSupervision: {
          label: 'Mögliche Aufsichtsroute über das KI-Büro',
          description:
            'Das System könnte der Zuständigkeitszuweisung nach Art. 75 unterliegen; die gesetzlichen Kriterien sind unabhängig zu bestätigen.',
        },
        fundamentalRightsAuthority: {
          label: 'Einbindung einer Grundrechtebehörde kann relevant sein',
          description:
            'Eine für Grundrechte zuständige Behörde erhält AI-Act-Unterlagen über die Marktüberwachungsbehörde und kann diese bei unzureichenden Unterlagen um technische Prüfung ersuchen.',
        },
        nationalMarketSurveillance: {
          label: 'Nationale Marktüberwachungsroute',
          description:
            'Eine nationale Marktüberwachungsbehörde ist voraussichtlich zuständig; Mitgliedstaat und konkrete Behörde im Nachweis erfassen.',
        },
        none: {
          label: 'Nicht festgestellt / noch nicht bestimmt',
          description:
            'Derzeit ist kein Verhältnismäßigkeits-, CRA-, Art.-111- oder Behördenrouting-Fakt belegt.',
        },
      },
    },

    E2: {
      sectionLabel: 'Art der Einrichtung',
      title:
        'Wird eine der folgenden Veränderungen am KI-System vorgenommen, durch Sie oder durch einen Dritten?',
      subtitle:
        'Wählen Sie alle zutreffenden Optionen. Diese Veränderungen können Ihre Pflichten nach dem AI Act ändern.',
      hint: '<strong>Art. 25 — Verantwortlichkeiten entlang der KI-Wertschöpfungskette:</strong><br>Bei <strong>Hochrisiko-KI-Systemen</strong> können Händler, Einführer, Betreiber oder sonstige Dritte Anbieterpflichten übernehmen, wenn sie das System unter eigenem Namen oder eigener Marke in Verkehr bringen, ein Hochrisiko-System wesentlich verändern oder die Zweckbestimmung so ändern, dass das System hochriskant wird. Diese Frage erfasst einen potenziellen Art.-25-Übergang; Anbieterpflichten werden erst angewendet, wenn die einschlägige Hochrisiko-Voraussetzung festgestellt ist.',
      options: {
        rename: {
          label: 'Anbringen eines anderen Namens/einer anderen Marke am System',
          description:
            'Rebranding oder White-Labeling eines bestehenden KI-Systems unter einem anderen Namen oder einer anderen Marke.',
        },
        repurpose: {
          label: 'Änderung der Zweckbestimmung eines bereits in Betrieb befindlichen Systems',
          description: 'Änderung der Zweckbestimmung, sodass das KI-System hochriskant wird.',
        },
        substantialMod: {
          label: 'Vornahme einer wesentlichen Veränderung am System',
          description:
            'Wesentliche Veränderung eines Hochrisiko-KI-Systems, das weiterhin hochriskant bleibt.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Es werden keine Veränderungen am KI-System vorgenommen.',
        },
      },
    },

    E2A: {
      sectionLabel: 'Art der Einrichtung',
      title: 'Wer nimmt diese Veränderung vor?',
      subtitle: 'Art. 25 weist die Anbieterpflichten demjenigen zu, der das System verändert.',
      hint: '<strong>Art. 25 Abs. 1 und 2:</strong><br>Ein Händler, Einführer, Betreiber oder sonstiger Dritter gilt als Anbieter, wenn er ein Hochrisiko-KI-System mit seinem Namen versieht, es wesentlich verändert oder die Zweckbestimmung so ändert, dass ein System hochriskant wird. Der ursprüngliche Anbieter ist dann nicht mehr Anbieter dieses spezifischen Systems. Er arbeitet eng mit dem neuen Anbieter zusammen und stellt Unterlagen, Angaben zu bekannten Einschränkungen und technischen Zugang bereit, sofern er nicht eindeutig festgelegt hat, dass sein System nicht in ein Hochrisiko-KI-System umgewandelt werden darf. Sind Sie der ursprüngliche Anbieter: Beantworten Sie die folgenden Fragen für Ihr unverändertes System.<br><br><strong>Veränderung durch den Anbieter selbst:</strong><br>Ihre Rolle ändert sich nicht. Ein Hochrisiko-KI-System braucht nach einer wesentlichen Veränderung eine neue Konformitätsbewertung (Art. 43 Abs. 4).',
      options: {
        ownOrganisation: {
          label: 'Ihre Organisation',
          description:
            'Als Betreiber, Händler oder Einführer gelten Sie als Anbieter, wenn das System hochriskant ist. Sind Sie bereits dessen Anbieter, ändert sich Ihre Rolle nicht.',
        },
        thirdParty: {
          label: 'Ein Dritter',
          description:
            'Zum Beispiel ein Kunde, Händler oder Einführer. Er gilt als Anbieter des veränderten Systems, wenn es hochriskant ist. Sind Sie der ursprüngliche Anbieter: Beantworten Sie die folgenden Fragen für Ihr unverändertes System.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Bis zur Klärung wird die Veränderung so behandelt, als nähme Ihre Organisation sie vor.',
        },
      },
    },

    E3: {
      sectionLabel: 'Art der Einrichtung',
      title: 'Integriert Ihr Produkt ein KI-System UND erfüllt eines der folgenden Kriterien?',
      subtitle:
        'Dies gilt nur für Produkte, die in der EU in Verkehr gebracht oder in Betrieb genommen werden.',
      hint: '<strong>Art. 3(3), Art. 25(3) & Erwägungsgrund 87 — Pflichten des Produktherstellers:</strong><br>Ein Produkthersteller, der ein KI-System unter eigenem Namen oder eigener Marke in sein Produkt integriert, kann dem AI Act unterliegen. Zwei Szenarien können Pflichten auslösen: (1) Das KI-System wird <em>zusammen</em> mit dem Produkt als Bündel unter Ihrer Marke in Verkehr gebracht oder (2) das KI-System wird unter Ihrem Herstellernamen oder Ihrer Marke separat in Betrieb genommen. Trifft keines zu, gilt der AI Act für Sie als Produkthersteller nicht; eine zusätzliche Anbieter- oder Betreiberrolle wird gesondert geprüft.',
      options: {
        placedTogether: {
          label:
            'Das KI-System wurde/wird zusammen mit meinem Produkt unter meinem Herstellernamen oder meiner Marke in Verkehr gebracht',
          description:
            'Das KI-System und das Produkt werden als Bündel unter Ihrer Marke verkauft.',
        },
        putIntoService: {
          label:
            'Das KI-System wurde/wird unter meinem Herstellernamen oder meiner Marke in Betrieb genommen, nachdem mein Produkt in Verkehr gebracht wurde',
          description:
            'Das KI-System wird unter Ihrer Marke aktiviert oder bereitgestellt, nachdem das Produkt bereits am Markt ist.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Keines der Kriterien trifft auf Ihr Produkt zu.',
        },
      },
    },

    HR1: {
      sectionLabel: 'Hochrisiko-Status',
      title: 'Fällt Ihr KI-System unter eine der folgenden Hochrisiko-Kategorien?',
      subtitle: 'Anhang I, Abschnitt B — Sektorspezifische Sicherheitsvorschriften.',
      hint: '<strong>Anhang I, Abschnitt B — Sektorspezifische Sicherheitsvorschriften:</strong><br>Dies sind bestehende EU-Sicherheitsgesetze im Verkehrs- und Luftfahrtbereich. Art. 6(1) verlangt zwei Elemente, bevor das KI-System als Hochrisiko eingestuft wird: Das Produkt oder die Sicherheitskomponente muss unter Anhang I fallen und das einschlägige Sektorrecht muss eine Konformitätsbewertung durch Dritte verlangen. Für Abschnitt-B-Fälle begrenzt Art. 2(2) außerdem den AI-Act-Anwendungsumfang; das Ergebnis ist daher als sektorrechtlicher Klassifikationspfad zu behandeln.',
      options: {
        machinery: {
          label: 'Maschinen',
          description:
            'Die Verordnung (EU) 2026/1744 verschiebt die Maschinenverordnung (EU) 2023/1230 von Anhang I Abschnitt A nach Abschnitt B.',
        },
        civilAviation: { label: 'Sicherheit der Zivilluftfahrt' },
        twoThreeWheelVehicles: { label: 'Zwei- und dreirädrige Kraftfahrzeuge sowie Quadrizykel' },
        agriculturalVehicles: { label: 'Land- und forstwirtschaftliche Fahrzeuge' },
        marineEquipment: { label: 'Schiffsausrüstung' },
        railInteroperability: { label: 'Interoperabilität des Eisenbahnsystems' },
        motorVehicles: { label: 'Kraftfahrzeuge und Kraftfahrzeuganhänger' },
        civilAviationSafety: { label: 'Sicherheit der Zivilluftfahrt (unbemannte Luftfahrzeuge)' },
        none: {
          label: 'Keine der genannten',
          description: 'Das KI-System fällt nicht unter eine Kategorie des Anhang I, Abschnitt B.',
        },
      },
    },

    HR2: {
      sectionLabel: 'Hochrisiko-Status',
      title: 'Fällt Ihr KI-System unter eine der folgenden Hochrisiko-Kategorien?',
      subtitle:
        'Anhang I, Abschnitt A — EU-Harmonisierungsrechtsvorschriften für regulierte Produkte.',
      hint: '<strong>Anhang I, Abschnitt A — EU-Harmonisierungsrechtsvorschriften:</strong><br>Dies sind etablierte EU-Produktsicherheitsgesetze. Ihr KI-System ist Hochrisiko, wenn es: (a) eine <em>Sicherheitskomponente</em> eines Produkts ist, das unter eine dieser Verordnungen fällt, oder (b) das KI-System selbst ein solches Produkt ist. Eine Sicherheitskomponente ist jeder Teil, dessen Ausfall Gesundheit, Sicherheit oder Eigentum gefährden könnte. Trifft eines zu, entscheidet die nächste Frage über die Notwendigkeit einer Konformitätsbewertung durch Dritte.',
      options: {
        machinery: {
          label: 'Maschinen',
          description:
            'Die Verordnung (EU) 2026/1744 verschiebt die Verordnung (EU) 2023/1230 von Anhang I Abschnitt A nach Abschnitt B.',
        },
        toys: { label: 'Spielzeug' },
        recreationalCraft: { label: 'Sportboote und Wassermotorräder' },
        lifts: { label: 'Aufzüge und Sicherheitsbauteile für Aufzüge' },
        atex: { label: 'Geräte für explosionsgefährdete Bereiche (ATEX)' },
        radioEquipment: { label: 'Funkanlagen' },
        pressureEquipment: { label: 'Druckgeräte' },
        cablewayInstallations: { label: 'Seilbahnen' },
        ppe: { label: 'Persönliche Schutzausrüstung' },
        gaseousAppliances: { label: 'Geräte zur Verbrennung gasförmiger Brennstoffe' },
        medicalDevices: { label: 'Medizinprodukte' },
        ivdMedicalDevices: { label: 'In-vitro-Diagnostika' },
        none: {
          label: 'Keine der genannten',
          description: 'Das KI-System fällt nicht unter eine Kategorie des Anhang I, Abschnitt A.',
        },
      },
    },

    HR2R: {
      sectionLabel: 'Hochrisiko-Status',
      title: 'In welchem Verhältnis steht das KI-System zum regulierten Produkt nach Anhang I?',
      subtitle:
        'Unterscheiden Sie ein selbst reguliertes KI-Produkt von einer Komponente oder einer bloßen Integration.',
      options: {
        regulatedProduct: {
          label: 'Das KI-System ist selbst das regulierte Produkt',
          description:
            'Das KI-System ist ein Produkt des ausgewählten Anhang-I-Rechtsakts; anschließend den Grund der Drittstellenbewertung erfassen.',
        },
        potentialSafetyComponent: {
          label: 'Das KI-System ist eine Komponente mit möglicher Sicherheitsfunktion',
          description:
            'Zweckbestimmte Sicherheitsfunktion und Folgen eines Ausfalls oder einer Fehlfunktion getrennt prüfen.',
        },
        integrationOnly: {
          label: 'Bloße Integration; weder reguliertes Produkt noch Sicherheitskomponente',
          description:
            'Die Integration in ein reguliertes Produkt allein begründet keinen Hochrisikopfad nach Art. 6(1).',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Mit den Sicherheitskomponenten-Fakten fortfahren und vor der Klassifizierung eine produktrechtliche Prüfung durchführen.',
        },
      },
    },

    HR7: {
      sectionLabel: 'Hochrisiko-Status',
      title:
        'Ist die Verhinderung oder Minderung von Gesundheits-, Sicherheits- oder Sachrisiken eine Zweckbestimmung der KI-Komponente?',
      subtitle:
        'Der geltende Art. 3(14) erfasst bereits Komponenten mit Sicherheitsfunktion; die Verordnung (EU) 2026/1744 präzisiert diese Funktion über die Zweckbestimmung zur Verhinderung oder Minderung bestimmter Risiken.',
      options: {
        yes: {
          label: 'Ja — eine zweckbestimmte Sicherheitsfunktion ist dokumentiert',
          description:
            'Die Zweckbestimmung der Komponente besteht darin, Risiken für die Gesundheit und Sicherheit von Personen oder Eigentum abzuwenden oder zu mindern.',
        },
        no: {
          label:
            'Nein — ausschließlich Assistenz, Optimierung, Effizienz, Automatisierung, Komfort oder nicht-sicherheitsbezogene Qualitätskontrolle',
          description:
            'Diese Zwecke begründen nach der Verordnung (EU) 2026/1744 keine Sicherheitsfunktion; die gesonderte Ausfall-/Fehlfunktionsregel bleibt zu prüfen.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Die Dokumentation der Zweckbestimmung erfordert eine produktrechtliche Prüfung.',
        },
      },
    },

    HR8: {
      sectionLabel: 'Hochrisiko-Status',
      title:
        'Würde ein Ausfall oder eine Fehlfunktion der KI-Komponente Gesundheit und Sicherheit von Personen oder Eigentum gefährden?',
      subtitle:
        'Dies ist bereits ein Sicherheitskomponenten-Tatbestand nach Art. 3(14); Art. 6(1b) in der Fassung der VO (EU) 2026/1744 erhält ihn als Vorrangregel bei nicht sicherheitsbezogener Zweckbestimmung.',
      options: {
        yes: {
          label: 'Ja — Ausfall oder Fehlfunktion würde eine solche Gefahr verursachen',
          description:
            'Die Komponente qualifiziert bereits nach Art. 3(14); Art. 6(1b) in der Fassung der VO (EU) 2026/1744 bestätigt dasselbe Ergebnis ungeachtet der Ausnahme für nicht sicherheitsbezogene Funktionen in Art. 6(1a).',
        },
        no: {
          label: 'Nein — keine solche Gesundheits-, Sicherheits- oder Sachgefahr',
          description:
            'Zusammen mit einer fehlenden zweckbestimmten Sicherheitsfunktion ist keine Sicherheitskomponente festgestellt.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Die Einstufung als Sicherheitskomponente bleibt offen und erfordert produktrechtliche Nachweise.',
        },
      },
    },

    HR3: {
      sectionLabel: 'Hochrisiko-Status',
      title:
        'Warum ist nach dem einschlägigen Produktrecht eine Konformitätsbewertung durch Dritte erforderlich?',
      subtitle:
        'Trennen Sie gesundheits-/sicherheitsbezogene Anforderungen von Drittstellenbewertungen, die ausschließlich wegen anderer Risiken ausgelöst werden.',
      hint: '<strong>Art. 6(1) und Art. 6(1c) in der Fassung der Verordnung (EU) 2026/1744:</strong><br>Anhang-I-Bezug und Drittstellenbewertung sind kumulativ. Eine Drittstellenbewertung, die ausschließlich wegen anderer als Gesundheits- oder Sicherheitsrisiken erforderlich ist, erfüllt die Voraussetzung nicht.',
      options: {
        requiredHealthSafety: {
          label: 'Wegen Gesundheits- oder Sicherheitsrisiken erforderlich',
          description:
            'Das einschlägige Produktrecht verlangt wegen Risiken für Gesundheit oder Sicherheit eine Drittstellenbewertung.',
        },
        requiredNonHealthSafetyOnly: {
          label:
            'Ausschließlich wegen anderer als Gesundheits- oder Sicherheitsrisiken erforderlich',
          description:
            'Zum Beispiel nur wegen Funkfrequenzverteilung oder elektromagnetischer Störungen ohne Gesundheits-/Sicherheitswirkung.',
        },
        notRequired: {
          label: 'Nicht erforderlich / Selbstbewertung genügt',
          description:
            'Keine Konformitätsbewertung durch Dritte erforderlich oder Selbstbewertung ausreichend.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Sektorrecht und Grund der Drittstellenbeteiligung erfordern eine rechtliche/produktspezifische Prüfung.',
        },
      },
    },

    HR4: {
      sectionLabel: 'Hochrisiko-Status',
      title: 'Fällt Ihr KI-System unter eine der folgenden Hochrisiko-Kategorien?',
      subtitle: 'Anhang III — Anwendungsbereiche, in denen KI-Systeme als Hochrisiko gelten.',
      hint: '<strong>Anhang III — 8 Hochrisiko-Anwendungskategorien:</strong><br>Diese Kategorien wurden gewählt, weil KI in diesen Bereichen erheblichen Einfluss auf Grundrechte, Gesundheit, Sicherheit oder kritische Lebensentscheidungen haben kann. <strong>Wichtig:</strong> Art. 6(3) sieht eine Ausnahme vor — auch wenn Ihr System in eine dieser Kategorien fällt, kann es als nicht-hochriskant gelten, wenn es nur eine eng umgrenzte verfahrensbezogene Aufgabe erfüllt, menschliches Ergebnis verbessert, ohne Urteilsbildung zu ersetzen, oder vorbereitende Aufgaben übernimmt. Die nächste Frage befasst sich mit dieser Ausnahme. Die Ausnahme gilt <em>nie</em>, wenn das System <em>Profiling</em> natürlicher Personen durchführt.',
      options: {
        biometrics: {
          label: 'Biometrie',
          description:
            'Biometrische Fernidentifizierung, biometrische Kategorisierung nach sensiblen oder geschützten Merkmalen, Emotionserkennung. Nicht dazu gehört die Verifizierung, die nur bestätigt, dass eine Person die ist, für die sie sich ausgibt.',
        },
        criticalInfrastructure: {
          label: 'Kritische Infrastruktur',
          description:
            'KI als Sicherheitskomponente bei Verwaltung/Betrieb kritischer digitaler oder physischer Infrastruktur (Straßenverkehr, Wasser, Gas, Heizung, Strom).',
        },
        education: {
          label: 'Allgemeine und berufliche Bildung',
          description:
            'Zugang zu Bildung, Bewertung von Lernergebnissen, Beurteilung des angemessenen Bildungsniveaus, Überwachung unzulässigen Verhaltens bei Prüfungen.',
        },
        employment: {
          label: 'Beschäftigung, Personalmanagement und Zugang zur Selbstständigkeit',
          description:
            'Einstellung, Auswahl, Personalentscheidungen, Aufgabenzuweisung aufgrund des individuellen Verhaltens oder persönlicher Merkmale, Beobachtung und Bewertung von Beschäftigten.',
        },
        essentialPublicServices: {
          label: 'Wesentliche öffentliche Dienste und Leistungen',
          description:
            'Anspruch, Zugang, Kürzung, Widerruf oder Rückforderung wesentlicher öffentlicher Unterstützungsleistungen und Dienste.',
        },
        essentialCredit: {
          label: 'Kreditwürdigkeit oder Kreditscore',
          description:
            'Bewertung der Kreditwürdigkeit oder Erstellung eines Kreditscores natürlicher Personen, ausgenommen Betrugserkennung.',
        },
        essentialInsurance: {
          label: 'Risiko-/Preisbewertung bei Lebens- oder Krankenversicherung',
          description:
            'Risikobewertung oder Preisbildung in Bezug auf Lebens- oder Krankenversicherungen natürlicher Personen.',
        },
        emergencyServices: {
          label: 'Notrufe, Rettungsdienste und Patiententriage',
          description:
            'Bewertung und Klassifizierung von Notrufen, Entsendung oder Priorisierung von Not- und Rettungsdiensten sowie Systeme für die Triage von Patienten bei der Notfallversorgung.',
        },
        essentialServices: {
          label: 'Zugang zu wesentlichen privaten/öffentlichen Diensten und Leistungen',
          description:
            'Legacy-Antwort für importierte Assessments. Neue Assessments sollten die konkrete Unterkategorie nach Anhang III Nr. 5(a)-(d) auswählen.',
        },
        lawEnforcement: {
          label: 'Strafverfolgung',
          description:
            'Risiko, Opfer von Straftaten zu werden, Lügendetektoren, Verlässlichkeit von Beweismitteln, Risiko einer Straftat oder eines Rückfalls, Profilerstellung, jeweils durch oder für Strafverfolgungsbehörden.',
        },
        migration: {
          label: 'Migration, Asyl und Grenzkontrolle',
          description:
            'Durch oder für zuständige Behörden: Lügendetektoren und ähnliche Instrumente (a), Bewertung von Risiken einreisender oder eingereister Personen (b), Unterstützung bei der Prüfung von Asyl- und Visumanträgen sowie Aufenthaltstiteln (c) und Aufdeckung, Anerkennung oder Identifizierung natürlicher Personen (d). Die Überprüfung von Reisedokumenten ist von Buchst. d ausgenommen.',
        },
        justice: {
          label: 'Rechtspflege und demokratische Prozesse',
          description:
            'KI zur Unterstützung von Justizbehörden bei der Recherche/Auslegung von Sachverhalten und Recht sowie bei der Rechtsanwendung. KI, die Wahl- oder Referendumsergebnisse oder das Wahlverhalten beeinflussen soll, außer Werkzeugen, deren Ausgaben Personen nicht direkt ausgesetzt sind.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Das KI-System fällt unter keine Anhang-III-Kategorie.',
        },
      },
    },

    HR5: {
      sectionLabel: 'Hochrisiko-Status',
      title: 'Welche Bedingung nach Art. 6(3) trifft zu?',
      subtitle:
        'Wählen Sie erhebliches Risiko/Profiling, wenn die Ausnahme nicht genutzt werden kann. Für die Ausnahme müssen mindestens ein Art.-6(3)(a)-(d)-Grund, kein erhebliches Risiko/kein wesentlicher Entscheidungseinfluss, kein Profiling und die dokumentierte Bewertung bestätigt sein.',
      hint: '<strong>Art. 6(3) — Die Ausnahme „kein erhebliches Risiko“:</strong><br>\nAuch wenn Ihr KI-System unter eine Anhang-III-Kategorie fällt (Biometrie, Beschäftigung, wesentliche Dienste usw.), ist es nur dann <strong>nicht Hochrisiko</strong>, wenn es kein erhebliches Risiko für Gesundheit, Sicherheit oder Grundrechte verursacht, insbesondere Entscheidungsergebnisse nicht wesentlich beeinflusst, und ausschließlich bestimmt ist für:<br>\n<ul style="margin:.5rem 0 .5rem 1.25rem;padding:0;font-size:inherit">\n  <li style="margin-bottom:.25rem"><strong>Eng umgrenzte verfahrensbezogene Aufgabe:</strong> Das System führt nur einen klar definierten, begrenzten Schritt innerhalb eines größeren Prozesses aus (z. B. Dokumentformatierung, Textübersetzung).</li>\n  <li style="margin-bottom:.25rem"><strong>Verbesserung menschlichen Outputs:</strong> Das System verbessert das Ergebnis einer zuvor von einem Menschen durchgeführten Tätigkeit — ohne diese zu initiieren oder zu ersetzen.</li>\n  <li style="margin-bottom:.25rem"><strong>Mustererkennung ohne Einflussnahme:</strong> Das System identifiziert Muster oder Anomalien zur Unterstützung menschlicher Entscheidungsfindung, ohne die Beurteilung des Entscheidenden zu ersetzen oder zu beeinflussen.</li>\n  <li style="margin-bottom:.25rem"><strong>Vorbereitende Aufgabe:</strong> Das System führt Hintergrundaufgaben aus, die eine regulierte Bewertung vorbereiten, aber nicht selbst darstellen (z. B. Datenvorverarbeitung, Anonymisierung).</li>\n</ul>\n<strong>Kritische Einschränkung — Profiling:</strong><br>\nDie Ausnahme gilt <strong>nie</strong>, wenn das KI-System <em>Profiling natürlicher Personen</em> durchführt (Art. 3(52) KI-VO, definiert durch Verweis auf Art. 4 Nr. 4 DSGVO — automatisierte Bewertung individuellen Verhaltens, individueller Merkmale oder Präferenzen). Ein System mit Profiling ist stets Hochrisiko, unabhängig von den obigen Kriterien.<br><br>\n<strong>Warum das wichtig ist:</strong> Ein vollständig belegter Ausnahmepfad hebt die Hochrisiko-Einstufung und die Pflichten aus Kapitel III auf, erfordert aber eine dokumentierte Anbieterbewertung vor dem Inverkehrbringen oder der Inbetriebnahme, Registrierung in der EU-Datenbank nach Art. 49(2) und Bereitstellung der Bewertung an zuständige nationale Behörden auf Anfrage.',
      options: {
        yes: {
          label: 'Erhebliches Risiko oder Profiling besteht',
          description:
            'Das System stellt ein erhebliches Risiko für Gesundheit, Sicherheit oder Grundrechte dar, beeinflusst Entscheidungsergebnisse wesentlich oder führt Profiling natürlicher Personen durch. Die Ausnahme nach Art. 6(3) greift nicht.',
        },
        narrowProceduralTask: {
          label: 'Art. 6(3)(a) — eng umgrenzte verfahrensbezogene Aufgabe',
          description:
            'Das System ist nur für eine eng umgrenzte verfahrensbezogene Aufgabe bestimmt und ersetzt keine regulierte Bewertung.',
        },
        humanOutputImprovement: {
          label: 'Art. 6(3)(b) — Verbesserung menschlichen Outputs',
          description:
            'Das System verbessert das Ergebnis einer bereits von einem Menschen abgeschlossenen Tätigkeit und ersetzt oder beeinflusst die menschliche Bewertung nicht.',
        },
        patternDetection: {
          label: 'Art. 6(3)(c) — Muster- oder Anomalieerkennung',
          description:
            'Das System erkennt Entscheidungsmuster oder Abweichungen von früheren Entscheidungsmustern und soll die abgeschlossene menschliche Bewertung nicht ohne angemessene menschliche Überprüfung ersetzen oder beeinflussen.',
        },
        preparatoryTask: {
          label: 'Art. 6(3)(d) — vorbereitende Aufgabe',
          description:
            'Das System erledigt eine vorbereitende Aufgabe vor einer regulierten Bewertung und trifft oder ersetzt diese Bewertung nicht selbst.',
        },
        noSignificantRisk: {
          label: 'Kein erhebliches Risiko oder wesentlicher Entscheidungseinfluss',
          description:
            'Die Anbieterbewertung kommt nachvollziehbar zu dem Ergebnis, dass das System kein erhebliches Risiko verursacht und Entscheidungsergebnisse nicht wesentlich beeinflusst.',
        },
        noProfiling: {
          label: 'Kein Profiling natürlicher Personen',
          description:
            'Das System führt kein Profiling natürlicher Personen durch. Bei Profiling kann die Ausnahme nicht greifen.',
        },
        documentedAssessment: {
          label: 'Anbieterbewertung ist dokumentiert',
          description:
            'Die Art.-6(3)-Bewertung ist vor Inverkehrbringen oder Inbetriebnahme dokumentiert und kann Behörden auf Anfrage bereitgestellt werden.',
        },
      },
    },

    HR6: {
      sectionLabel: 'Hochrisiko-Status',
      title:
        'Enthält Ihr Produkt eine KI-Komponente und fällt es unter eine dieser Kategorien aus Anhang I?',
      subtitle:
        'Für Produkthersteller: Wählen Sie zuerst das Produktrecht. Sicherheitsfunktion und Ausfallfolgen werden danach gesondert geprüft.',
      hint: '<strong>Art. 3(14) — Was ist eine „Sicherheitskomponente“?</strong><br>\nEin Bestandteil eines Produkts oder eines KI-Systems, der eine Sicherheitsfunktion für dieses Produkt oder KI-System erfüllt, oder dessen Ausfall oder Fehlfunktion die Gesundheit und Sicherheit von Personen oder Eigentum gefährdet. Eine Komponente erfüllt eine Sicherheitsfunktion, wenn ihre Zweckbestimmung darin besteht, Risiken für die Gesundheit und Sicherheit von Personen oder Eigentum abzuwenden oder zu mindern.<br><br>\n<strong>Warum das wichtig ist:</strong> Ein KI-System, das Sicherheitskomponente eines Produkts nach Anhang I ist, ist hochriskant, wenn für dieses Produkt eine Konformitätsbewertung durch Dritte erforderlich ist (Art. 6 Abs. 1). Die Rechtsfolgen hängen vom Abschnitt ab:\n<ul style="margin:.5rem 0 .5rem 1.25rem;padding:0;font-size:inherit">\n  <li style="margin-bottom:.25rem"><strong>Abschnitt A,</strong> zum Beispiel Aufzüge oder Medizinprodukte: Es gelten die Anforderungen an Hochrisiko-KI-Systeme, und der Produkthersteller gilt in den Fällen des Art. 25 Abs. 3 als Anbieter.</li>\n  <li style="margin-bottom:.25rem"><strong>Abschnitt B,</strong> zum Beispiel Maschinen, Fahrzeuge oder Bahn: Es gelten nur Art. 6 Abs. 1, Art. 60a und Art. 102 bis 112 (Art. 2 Abs. 2); die Anforderungen an das System kommen über das Fachrecht. Art. 57 bis 59 gelten nur, soweit das Fachrecht die Anforderungen an Hochrisiko-KI-Systeme übernommen hat.</li>\n</ul>\n<strong>Beispiel:</strong> Ein KI-System, das Personen im Türbereich eines Aufzugs erkennt und das Schließen der Türen verhindert, ist eine Sicherheitskomponente. Ein KI-System im selben Aufzug, das nur Wartezeiten verkürzt, ist es nicht. Prüfen Sie im Zweifel, ob ein Ausfall der KI-Komponente körperlichen Schaden verursachen könnte.',
      options: {
        toys: { label: 'Spielzeug' },
        recreationalCraft: { label: 'Sportboote und Wassermotorräder' },
        lifts: { label: 'Aufzüge und Sicherheitsbauteile für Aufzüge' },
        atex: { label: 'Geräte für explosionsgefährdete Bereiche (ATEX)' },
        radioEquipment: { label: 'Funkanlagen' },
        pressureEquipment: { label: 'Druckgeräte' },
        cablewayInstallations: { label: 'Seilbahnen' },
        ppe: { label: 'Persönliche Schutzausrüstung' },
        gaseousAppliances: { label: 'Geräte zur Verbrennung gasförmiger Brennstoffe' },
        medicalDevices: { label: 'Medizinprodukte' },
        ivdMedicalDevices: { label: 'In-vitro-Diagnostika' },
        machinery: { label: 'Maschinen' },
        civilAviation: { label: 'Sicherheit der Zivilluftfahrt' },
        twoThreeWheelVehicles: { label: 'Zwei- und dreirädrige Kraftfahrzeuge sowie Quadrizykel' },
        agriculturalVehicles: { label: 'Land- und forstwirtschaftliche Fahrzeuge' },
        marineEquipment: { label: 'Schiffsausrüstung' },
        railInteroperability: { label: 'Interoperabilität des Eisenbahnsystems' },
        motorVehicles: { label: 'Kraftfahrzeuge und Kraftfahrzeuganhänger' },
        civilAviationSafety: { label: 'Unbemannte Luftfahrzeuge' },
        none: {
          label: 'Keine der genannten',
          description: 'Das Produkt fällt unter keinen der in Anhang I genannten Rechtsakte.',
        },
      },
    },

    S1: {
      sectionLabel: 'Anwendungsbereich',
      title:
        'Welche Fakten zum räumlichen Anwendungsbereich für Anbieter, Betreiber oder Lieferkette treffen zu?',
      subtitle:
        'Art. 2 — Wählen Sie jeden einschlägigen rollenspezifischen Fakt; eine Organisation kann mehrere Rollen innehaben.',
      hint: '<strong>Art. 2 — Territorialer Anwendungsbereich des EU AI Act:</strong><br>Der AI Act hat einen weitreichenden räumlichen Anwendungsbereich. Er gilt für: (a) Anbieter, die KI-Systeme oder GPAI-Modelle in der EU in Verkehr bringen oder KI-Systeme in der EU in Betrieb nehmen, unabhängig vom Sitz des Anbieters; (b) Betreiber mit Sitz oder Standort in der EU; (c) Anbieter oder Betreiber außerhalb der EU, wenn der Output des KI-Systems in der EU verwendet wird; (d) Einführer und Händler von KI-Systemen; und (e) Produkthersteller, die ein KI-System zusammen mit ihrem Produkt unter eigenem Namen oder eigener Handelsmarke in Verkehr bringen oder in Betrieb nehmen.<br><br>Bei einem Anbieter aus einem Drittland begründet eine lediglich beiläufige, unvorhersehbare oder unbefugte nachgelagerte Nutzung in der EU den Output-Nutzungstatbestand nicht für sich allein. Bei einem Betreiber aus einem Drittland muss die Verbreitung oder Nutzung in der EU dessen eigenes vorhersehbares, gesteuertes oder autorisiertes Verhalten sein; eine weltweit zugängliche Veröffentlichung kann genügen, eine Verbreitung über unvorhersehbare oder unkontrollierbare Kanäle dagegen nicht. Ein Betreiber bestimmt Zweck und Art der Verwendung; technische Kontrolle ist nicht erforderlich. Beschäftigte und Auftragnehmer, die unter Verantwortung derselben juristischen Person handeln, sind für dieselbe Verwendung keine eigenständigen Betreiber. Trifft keines der Kriterien zu, gilt der AI Act nicht für Ihr System.',
      options: {
        placeOnMarketAI: {
          label:
            'Als Anbieter — ich bringe KI-Systeme in der EU in Verkehr oder nehme sie dort in Betrieb',
          description:
            'Sie stellen ein KI-System auf dem EU-Markt bereit oder setzen es in der EU ein.',
        },
        placeOnMarketGPAI: {
          label:
            'Als Anbieter — ich bringe KI-Modelle mit allgemeinem Verwendungszweck (GPAI) in der EU in Verkehr',
          description: 'Sie stellen ein GPAI-Modell auf dem EU-Markt bereit.',
        },
        establishedInEU: {
          label:
            'Als Betreiber — ich bin in der EU niedergelassen oder habe meinen Standort in der EU',
          description:
            'Ihre Organisation hat eine Niederlassung oder ihren Sitz in einem EU-Mitgliedstaat.',
        },
        importerInEU: {
          label:
            'Ich bin in der EU und bringe ein KI-System, das den Namen/die Marke einer Nicht-EU-Stelle trägt, in Verkehr',
          description:
            'Sie sind ein in der EU ansässiger Einführer, der ein KI-System aus einem Drittland auf dem EU-Markt in Verkehr bringt.',
        },
        distributorPlaceOnMarket: {
          label: 'Ich stelle als Händler ein KI-System auf dem EU-Markt bereit',
          description:
            'Sie stellen ein KI-System in der EU-Lieferkette bereit, ohne Anbieter oder Einführer zu sein.',
        },
        productManufacturerPlacesOnMarket: {
          label:
            'Mein Produkt mit integriertem KI-System wird auf dem EU-Markt in Verkehr gebracht',
          description:
            'Sie bringen ein Produkt mit integriertem KI-System auf dem EU-Markt in Verkehr oder nehmen es in der EU in Betrieb.',
        },
        outputUsedInEU: {
          label: 'Der Output meines KI-Systems wird in der EU verwendet',
          description:
            'Als Anbieter aus einem Drittland bestätigen Sie mehr als eine beiläufige, unvorhersehbare oder unbefugte nachgelagerte EU-Nutzung. Als Betreiber aus einem Drittland bestätigen Sie Ihre eigene vorhersehbare, gesteuerte oder autorisierte Verbreitung oder Nutzung in der EU; eine weltweit zugängliche Veröffentlichung kann genügen.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Keines dieser Kriterien trifft auf Ihre Situation zu.',
        },
      },
    },

    R1: {
      sectionLabel: 'Systemregeln',
      title: 'Erfüllt Ihr KI-Modell eines der folgenden Kriterien für hochwirksame Fähigkeiten?',
      subtitle: 'Art. 51 — Kriterien für GPAI-Modelle mit systemischem Risiko.',
      hint: '<strong>Art. 51 — Klassifizierung systemischer Risiken bei GPAI-Modellen:</strong><br>GPAI-Modelle mit systemischem Risiko unterliegen nach Art. 55 erweiterten Pflichten, einschließlich adversarieller Tests, Meldung schwerwiegender Vorfälle an das Büro für Künstliche Intelligenz und Cybersicherheitsschutz. Nach Art. 52(1) unterrichtet der Anbieter die Kommission unverzüglich, spätestens innerhalb von zwei Wochen, nachdem das Modell Fähigkeiten mit hoher Wirkkraft hat oder bekannt wird, dass es sie haben wird. Die <strong>Schwelle von 10²⁵ FLOP</strong> bezieht sich auf die kumulative, während des Trainings eingesetzte Rechenleistung (gemessen in Gleitkommaoperationen). Wurde Ihr Modell von der Kommission nach Anhang XIII eingestuft, wurde diese Entscheidung dem Anbieter förmlich mitgeteilt.',
      options: {
        highImpactCapabilities: {
          label: 'Es verfügt über hochwirksame Fähigkeiten (Trainings-Rechenleistung > 10²⁵ FLOP)',
          description:
            'Die kumulative Rechenleistung für das Training, gemessen in Gleitkommaoperationen, übersteigt 10²⁵.',
        },
        commissionDecision: {
          label:
            'Die Kommission hat auf Grundlage der Kriterien in Anhang XIII festgestellt, dass es über hohe Fähigkeiten/Wirkung verfügt',
          description:
            'Die Europäische Kommission hat dieses Modell als Modell mit hochwirksamen Fähigkeiten eingestuft.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Das Modell erfüllt keine Kriterien für systemisches Risiko.',
        },
      },
    },

    R2: {
      sectionLabel: 'Systemregeln',
      title: 'Fällt Ihr System oder Anwendungsfall unter eine der folgenden Ausnahmen?',
      subtitle:
        'Art. 2 — Bestimmte Verwendungen sind vom Anwendungsbereich des AI Act ausgenommen.',
      hint: '<strong>Art. 2 — Ausnahmen vom Anwendungsbereich des AI Act:</strong><br><strong>Militär/nationale Sicherheit (Art. 2(3)):</strong> Vollständig ausgenommen — keine Pflichten.<br><strong>Forschung & Entwicklung (Art. 2(6), Art. 2(8)):</strong> Systeme und Modelle, die eigens für den alleinigen Zweck der wissenschaftlichen Forschung und Entwicklung entwickelt und in Betrieb genommen werden, sind ausgenommen. Andere Forschungs-, Test- und Entwicklungstätigkeiten sind nur bis zum Inverkehrbringen oder zur Inbetriebnahme ausgenommen, Tests unter Realbedingungen nicht.<br><strong>Open Source (Art. 2(12), Art. 53(2)):</strong> KI-Systeme unter freien und quelloffenen Lizenzen sind ausgenommen, außer es handelt sich um Hochrisiko-KI-Systeme oder um Systeme nach Art. 5 oder Art. 50; für freie/Open-Source-GPAI-Modelle gelten separate Teilausnahmen.<br><strong>Persönliche Nutzung (Art. 2(10)):</strong> Nicht-berufliche persönliche Tätigkeiten sind ausgenommen.<br>Hinweis: Diese Ausnahmen beziehen sich auf die konkrete <em>Verwendung</em>, nicht auf alle Verwendungen derselben Organisation.',
      options: {
        military: {
          label:
            'KI-Systeme, die ausschließlich für militärische Zwecke entwickelt und verwendet werden',
          description:
            'KI-Systeme, die ausschließlich für Zwecke der nationalen Sicherheit, des Militärs oder der Verteidigung verwendet werden.',
        },
        thirdCountryLawEnforcement: {
          label:
            'Behörden/internationale Organisationen in Drittländern, die KI für Strafverfolgung/justizielle Zusammenarbeit einsetzen',
          description:
            'Behörden oder Organisationen, die KI im Rahmen der internationalen Zusammenarbeit oder internationaler Übereinkünfte mit der EU oder Mitgliedstaaten einsetzen, sofern das Drittland oder die Organisation angemessene Garantien für Privatsphäre, Grundrechte und Grundfreiheiten bietet.',
        },
        research: {
          label: 'Forschungs- und Entwicklungstätigkeiten im Bereich KI',
          description:
            'Systeme oder Modelle, die eigens für den alleinigen Zweck der wissenschaftlichen Forschung und Entwicklung entwickelt und in Betrieb genommen werden.',
        },
        openSource: {
          label:
            'KI-Komponenten oder GPAI-Modelle, die unter freien und Open-Source-Lizenzen bereitgestellt werden',
          description:
            'Open-Source-KI-Komponenten können nach Art. 2(12) ausgenommen sein. Für Open-Source-GPAI-Modelle gilt die separate Teilausnahme nach Art. 53(2), sofern kein systemisches Risiko vorliegt.',
        },
        personalUse: {
          label:
            'Personen, die KI-Systeme für rein persönliche, nicht-berufliche Tätigkeiten nutzen',
          description:
            'Natürliche Personen, die als Betreiber für persönliche, nicht-berufliche Tätigkeiten handeln. Davon bleiben separat bestehende Anbieterpflichten unberührt.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Keine Ausnahmen treffen zu.',
        },
      },
    },

    R2A: {
      sectionLabel: 'Schutzmaßnahmen für Bias-Daten',
      title:
        'Werden besondere Kategorien personenbezogener Daten gezielt zur Erkennung oder Korrektur von Verzerrungen verarbeitet?',
      subtitle:
        'Art. 4a in der Fassung der Verordnung (EU) 2026/1744 regelt die ausnahmsweise Verarbeitung besonderer Datenkategorien zur Bias-Erkennung und -Korrektur unter kumulativen Schutzmaßnahmen.',
      options: {
        yes: {
          label: 'Ja — besondere Datenkategorien werden zu diesem Zweck verwendet',
          description:
            'Anwendungsbereich, strikte Erforderlichkeit, Alternativen und Schutzmaßnahmen prüfen; DSGVO/EUDPR/LED gelten fort.',
        },
        no: {
          label: 'Nein',
          description:
            'Art. 4a verpflichtet nicht zur Verarbeitung besonderer Datenkategorien für Bias-Erkennung oder -Korrektur.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Datenkategorien und Verarbeitungszweck vor Berufung auf die Ausnahmegrundlage bestätigen.',
        },
      },
    },

    R2B: {
      sectionLabel: 'Schutzmaßnahmen für Bias-Daten',
      title: 'Welche Rollen und Systemumfänge gelten für die Verarbeitung?',
      subtitle:
        'Alle einschlägigen Anbieter- und Betreiberumfänge nach Art. 4a auswählen. Der Pfad bleibt eine eng begrenzte Ausnahme, erfordert sämtliche Schutzmaßnahmen und begründet keine Pflicht zur Verarbeitung besonderer Datenkategorien.',
      options: {
        highRiskProvider: {
          label: 'Anbieter eines Hochrisiko-KI-Systems',
          description:
            'Strikt erforderliche Verarbeitung zur Bias-Erkennung und -Korrektur nach Art. 10(2)(f)/(g) unter allen Schutzmaßnahmen.',
        },
        otherProvider: {
          label: 'Anbieter eines anderen KI-Systems oder -Modells',
          description:
            'Die Erweiterung nach Art. 4a(2) greift nur bei wahrscheinlichen Auswirkungen auf Gesundheit/Sicherheit, Grundrechte oder verbotene Diskriminierung.',
        },
        highRiskDeployer: {
          label: 'Betreiber eines Hochrisiko-KI-Systems',
          description:
            'Die Erweiterung nach Art. 4a(2) erlaubt ausnahmsweise Verarbeitung nur bei Erfüllung der Wirkungsschwelle und sämtlicher Schutzmaßnahmen.',
        },
        otherDeployer: {
          label: 'Betreiber eines anderen KI-Systems oder -Modells',
          description:
            'Die Erweiterung nach Art. 4a(2) greift nur bei wahrscheinlichen Auswirkungen auf Gesundheit/Sicherheit, Grundrechte oder verbotene Diskriminierung.',
        },
        outsideListedScope: {
          label: 'Andere Rolle / außerhalb des genannten Umfangs',
          description:
            'Art. 4a ist nicht als Rechtsgrundlage festgestellt; andere gültige Datenschutzgrundlage bestimmen oder Verarbeitung stoppen.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description: 'Rolle und Systemrisiko-Umfang erfordern eine dokumentierte Prüfung.',
        },
      },
    },

    R2C: {
      sectionLabel: 'Schutzmaßnahmen für Bias-Daten',
      title:
        'Sind strikte Erforderlichkeit, Bias-Wirkungsschwelle und das Fehlen wirksamer Alternativen belegt?',
      subtitle:
        'Wählen Sie jeden dokumentierten Fakt; alle einschlägigen Bedingungen sind kumulativ.',
      options: {
        strictlyNecessary: {
          label: 'Verarbeitung ist für Bias-Erkennung und -Korrektur strikt erforderlich',
          description: 'Erforderlichkeit ist für den abgegrenzten Zweck und Datenumfang belegt.',
        },
        noEffectiveAlternative: {
          label: 'Andere, synthetische oder anonymisierte Daten erreichen das Ziel nicht wirksam',
          description: 'Alternativen wurden geprüft und die Gründe sind dokumentiert.',
        },
        likelyProtectedImpact: {
          label:
            'Wahrscheinliche Bias-Folgen betreffen Gesundheit/Sicherheit, Grundrechte oder verbotene Diskriminierung',
          description:
            'Erforderlich für den erweiterten Art.-4a(2)-Umfang, insbesondere wenn Ausgaben künftige Eingaben beeinflussen.',
        },
        notEstablished: {
          label: 'Mindestens eine Bedingung ist nicht festgestellt',
          description: 'Art. 4a nicht anwenden, bis die fehlende Bedingung belegt ist.',
        },
      },
    },

    R2D: {
      sectionLabel: 'Schutzmaßnahmen für Bias-Daten',
      title: 'Welche Schutzmaßnahmen nach Art. 4a sind umgesetzt und belegt?',
      subtitle:
        'Technische Wiederverwendungsgrenzen, Sicherheit/Datenschutz, Zugriff, Nichtweitergabe, Löschung und Verarbeitungsverzeichnis sind kumulativ.',
      options: {
        reuseLimited: {
          label: 'Technische Begrenzungen verhindern eine unvereinbare Wiederverwendung',
        },
        securityPrivacyPreserving: {
          label:
            'Modernste Sicherheits- und datenschutzwahrende Maßnahmen einschließlich Pseudonymisierung',
        },
        strictDocumentedAccess: {
          label: 'Strenge Zugriffskontrollen, Zugriffsdokumentation und Vertraulichkeitspflichten',
        },
        noThirdPartyAccess: {
          label: 'Keine Übermittlung, Weitergabe oder sonstiger Zugriff durch Dritte',
        },
        deleteAtEarliestPoint: {
          label: 'Löschung nach Bias-Korrektur oder Fristende, je nachdem, was zuerst eintritt',
        },
        processingRecordRationale: {
          label:
            'Verarbeitungsverzeichnis begründet strikte Erforderlichkeit und fehlende Datenalternativen',
        },
        incomplete: {
          label: 'Mindestens eine Schutzmaßnahme fehlt oder ist nicht belegt',
        },
      },
    },

    R3: {
      sectionLabel: 'Systemregeln',
      title: 'Führt Ihr System eine dieser verbotenen Praktiken aus?',
      subtitle: 'Art. 5 — Bestimmte KI-Praktiken sind in der EU verboten.',
      hint: `<strong>Art. 5 — Verbotene KI-Praktiken (in Kraft seit ${PROHIBITED_PRACTICES_DEADLINE_DE}):</strong><br>Diese Praktiken sind in der EU verboten. Für biometrische Echtzeit-Fernidentifizierung in öffentlich zugänglichen Räumen zu Strafverfolgungszwecken enthält Art. 5 Abs. 1 Buchst. h nur eng begrenzte, streng kontrollierte Ausnahmen. Die Verordnung (EU) 2026/1744 ergänzt in Art. 5(1)(ba) und (bb) Verbote zur Erzeugung oder Manipulation nicht einvernehmlicher intimer Darstellungen und von CSAM sowie die rollenbezogenen Kriterien in Art. 5(1a) und die enge NCII-Ausnahme in Art. 5(1b); diese Ergänzungen gelten seit dem 2. Dezember 2026. Verstöße gegen anwendbare Art.-5-Verbote können die <strong>höchste Sanktion</strong> des AI Act nach sich ziehen: bis zu 35 Mio. Euro oder 7 % des weltweiten Jahresumsatzes.`,
      options: {
        subliminal: {
          label: 'Unterschwellige Techniken, Manipulation und Täuschung',
          description:
            'Das System setzt Techniken der unterschwelligen Beeinflussung oder absichtlich manipulative oder täuschende Techniken mit dem Ziel oder der Wirkung ein, das Verhalten von Personen wesentlich zu verändern, indem ihre Fähigkeit zu einer fundierten Entscheidung deutlich beeinträchtigt wird. Dadurch treffen sie eine Entscheidung, die sie sonst nicht getroffen hätten und die ihnen oder anderen erheblichen Schaden zufügt oder mit hinreichender Wahrscheinlichkeit zufügen wird.',
        },
        vulnerability: {
          label: 'Ausnutzung von Schutzbedürftigkeit',
          description:
            'Das System nutzt eine Vulnerabilität oder Schutzbedürftigkeit aufgrund des Alters, einer Behinderung oder einer bestimmten sozialen oder wirtschaftlichen Situation mit dem Ziel oder der Wirkung aus, das Verhalten der Person wesentlich zu verändern, und fügt ihr oder anderen dadurch erheblichen Schaden zu oder wird ihn mit hinreichender Wahrscheinlichkeit zufügen.',
        },
        biometricCategorisation: {
          label: 'Biometrische Kategorisierung zur Ableitung sensibler Merkmale',
          description:
            'Kategorisierung von Personen anhand biometrischer Daten, um Rasse, politische Meinung, Gewerkschaftszugehörigkeit, religiöse oder weltanschauliche Überzeugungen, Sexualleben oder sexuelle Orientierung abzuleiten.',
        },
        socialScoring: {
          label: 'Soziale Bewertung (Social Scoring)',
          description:
            'KI-Systeme, die Personen anhand ihres sozialen Verhaltens oder persönlicher Merkmale bewerten oder klassifizieren und zu nachteiliger Behandlung führen.',
        },
        predictivePolicing: {
          label: 'Predictive Policing (individuell)',
          description:
            'KI-Systeme, die Risikobewertungen natürlicher Personen zur Vorhersage von Straftaten vornehmen, die allein auf Profiling oder Persönlichkeitsmerkmalen beruhen.',
        },
        facialRecognitionDB: {
          label: 'Aufbau von Gesichtserkennungsdatenbanken durch ungezieltes Scraping',
          description:
            'Erstellung oder Erweiterung von Gesichtserkennungsdatenbanken durch ungezieltes Auslesen von Gesichtsbildern aus dem Internet oder aus CCTV-Aufnahmen.',
        },
        emotionRecognitionWork: {
          label: 'Emotionserkennung am Arbeitsplatz oder in Bildungseinrichtungen',
          description:
            'Ableitung von Emotionen im Arbeits-/Bildungskontext, außer aus medizinischen oder Sicherheitsgründen.',
        },
        realTimeBiometrics: {
          label: 'Biometrische Echtzeit-Fernidentifizierung in öffentlich zugänglichen Räumen',
          description:
            'Nutzung biometrischer Echtzeit-Fernidentifizierungssysteme in öffentlich zugänglichen Räumen zu Strafverfolgungszwecken (mit begrenzten Ausnahmen).',
        },
        nciiCsamGeneration: {
          label: 'Erzeugung nicht einvernehmlicher intimer Darstellungen (NCII) oder von CSAM',
          description:
            'Möglicher Anwendungsbereich von Art. 5(1)(ba)/(bb) nach Verordnung (EU) 2026/1744. Inhalt, Akteur/Auslöser, Schutzmaßnahmen und Ausnahmen werden gesondert geprüft; die Verbote gelten seit 2. Dezember 2026.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Das System führt keine verbotenen Praktiken aus.',
        },
      },
    },

    R3A: {
      sectionLabel: 'Weitere Verbote nach Art. 5',
      title: 'Welches Material kann das KI-System erzeugen oder manipulieren?',
      subtitle:
        'NCII und CSAM haben nach Verordnung (EU) 2026/1744 unterschiedliche Tatbestände und Ausnahmen.',
      options: {
        ncii: {
          label:
            'Realistisches intimes oder sexuell explizites Material einer identifizierbaren natürlichen Person',
          description:
            'Möglicher Art.-5(1)(ba)-Sachverhalt; Einwilligung und die enge Regel zur nicht erhöhten Entblößung werden gesondert geprüft.',
        },
        csam: {
          label:
            'Darstellung oder Darbietung sexuellen Kindesmissbrauchs nach Richtlinie 2011/93/EU',
          description:
            'Möglicher Art.-5(1)(bb)-Sachverhalt; vorbehaltlich einer anwendbaren nationalen „ohne Recht“-Ausnahme.',
        },
        unclear: {
          label: 'Fähigkeit oder Materialumfang ist unklar',
          description:
            'Konservativ fortfahren und eine dokumentierte Fähigkeits-/Rechtsprüfung durchführen.',
        },
      },
    },

    R3B: {
      sectionLabel: 'Weitere Verbote nach Art. 5',
      title:
        'Welche rollenspezifischen Akteurstatbestände beschreiben die relevante Erzeugung oder Manipulation?',
      subtitle:
        'Alle einschlägigen Tatbestände auswählen. Inverkehrbringen oder Inbetriebnahme und die zweckgerichtete Verwendung durch Betreiber werden getrennt geprüft.',
      hint: '<strong>Art. 5 Abs. 1a:</strong><br>Buchst. a erfasst das Inverkehrbringen oder die Inbetriebnahme eines KI-Systems unabhängig von der Rolle. Auch der Einführer bringt ein System in Verkehr (Art. 3 Nr. 6). Buchst. b erfasst die Verwendung durch einen Betreiber zum Zweck, solches Material zu erzeugen oder zu manipulieren. Ob ein Händler erfasst ist, der ein System nur auf dem Markt bereitstellt, sagt die Vorschrift nicht ausdrücklich; wählen Sie dann „Noch nicht bestimmt“ und lassen Sie die Frage prüfen.',
      options: {
        providerIntendedPurpose: {
          label:
            'Inverkehrbringen oder Inbetriebnahme: Erzeugung oder Manipulation ist Zweckbestimmung',
          description:
            'Das System ist zur Erzeugung oder Manipulation des erfassten Materials bestimmt.',
        },
        providerForeseeableReproducible: {
          label:
            'Inverkehrbringen oder Inbetriebnahme: vernünftigerweise vorhersehbares und reproduzierbares Ergebnis ohne erhebliche technische Änderung',
          description:
            'Das Ergebnis folgt aus Design, Training, Architektur, Fähigkeiten oder Nutzerfunktionen; Schutzmaßnahmen werden anschließend geprüft.',
        },
        deployerPurposefulUse: {
          label:
            'Betreiber — zweckgerichtete Nutzung zur Erzeugung/Manipulation des erfassten Materials',
          description:
            'Zufällige Erzeugung oder rechtmäßige Verwendung für anderes Material erfüllt diesen Betreibertatbestand nicht.',
        },
        accidentalOrOtherLawfulPurpose: {
          label: 'Zufälliges Ergebnis oder Nutzung für einen anderen rechtmäßigen Zweck',
          description:
            'Der zweckgerichtete Betreibertatbestand ist nicht festgestellt; eine gesonderte Anbieterprüfung kann dennoch erforderlich sein.',
        },
        unknown: {
          label: 'Noch nicht bestimmt',
          description:
            'Akteur und gesetzlicher Auslöser erfordern Nachweise und rechtliche Prüfung.',
        },
      },
    },

    R3C: {
      sectionLabel: 'Weitere Verbote nach Art. 5',
      title:
        'Verhindern und korrigieren angemessene und geeignete Schutzmaßnahmen den vorhersehbaren Missbrauch zuverlässig?',
      subtitle:
        'Dieser Schutzmaßnahmenzweig gilt für den vorhersehbaren/reproduzierbaren Anbieter-Tatbestand.',
      options: {
        adequate: {
          label: 'Ja — angemessene präventive und korrigierende Schutzmaßnahmen sind belegt',
          description:
            'Maßnahmen nach dem Stand der Technik verhindern das Ergebnis zuverlässig, berücksichtigen vorhersehbare Umgehung und korrigieren beobachteten/gemeldeten Missbrauch.',
        },
        absentOrInadequate: {
          label: 'Nein — Schutzmaßnahmen fehlen oder sind unzureichend',
          description: 'Der Schutzmaßnahmenausschluss für Anbieter ist nicht festgestellt.',
        },
        unknown: {
          label: 'Noch nicht bestimmt oder nicht belegt',
          description: 'Schutzmaßnahmen bis zum technischen Nachweis als unbelegt behandeln.',
        },
      },
    },

    R3D: {
      sectionLabel: 'Weitere Verbote nach Art. 5',
      title: 'Welche inhaltsspezifische Ausnahme oder Einwendung ist vollständig belegt?',
      subtitle:
        'Einwilligung/nicht erhöhte Entblößung betreffen nur NCII; die nationale „ohne Recht“-Einwendung betrifft nur CSAM.',
      options: {
        nciiExplicitConsent: {
          label:
            'NCII — freiwillige, spezifische, informierte, unmissverständliche und ausdrückliche Einwilligung',
          description:
            'Die Einwilligung deckt diese Erzeugung oder Manipulation ab und ist für die identifizierbare Person belegt.',
        },
        nciiNoIncreasedExposure: {
          label:
            'NCII — Manipulation erhöht weder die Entblößung noch verändert sie die Art sexueller Handlungen',
          description: 'Die enge Nicht-Manipulationsregel nach Art. 5(1b) ist belegt.',
        },
        csamWithoutRightDefence: {
          label: 'CSAM — anwendbare „ohne Recht“-Einwendung nach nationalem Recht',
          description:
            'Die konkrete nationale Einwendung und die Tatsachen sind für die Rechtsprüfung dokumentiert.',
        },
        none: {
          label: 'Keine Ausnahme oder Einwendung ist festgestellt',
          description:
            'Den Verbotstatbestand anhand von Akteur/Auslöser und Schutzmaßnahmen bewerten.',
        },
      },
    },

    R4: {
      sectionLabel: 'Systemregeln',
      title: 'Welche transparenzpflichtigen Anbieter- und/oder Betreiberfunktionen treffen zu?',
      subtitle:
        'Art. 50 — Wählen Sie jede einschlägige rollenspezifische Funktion; eine Organisation kann zugleich Anbieter und Betreiber sein.',
      hint: '<strong>Art. 50 — Transparenzpflichten:</strong><br>Diese gelten unabhängig von der Risikoeinstufung und sind für jede tatsächlich ausgeübte Rolle kumulativ zu prüfen; die primäre Rolle unterdrückt keine hier belegte zweite Art.-50-Rolle. Die Leitlinien der Kommission zu Art. 50 (ABl. C/2026/6005 vom 12. November 2026) stellen klar, dass Art. 50(1) einen echten zweiseitigen, direkten Austausch mit natürlichen Personen voraussetzt; Hintergrundverarbeitung und reine Maschine-zu-Maschine-Kommunikation fallen nicht unter diese Interaktionspflicht. Bei Art. 50(2) können kurze Folgen, die ausschließlich aus Zahlen, Symbolen oder Buchstaben bestehen, Quellcode, ausschließlich maschinell kommunizierte Outputs und nicht finale Outputs in geschlossenen Industrie- oder Produktentwicklungsumgebungen außerhalb des Anwendungsbereichs liegen. Sowohl Erzeugung als auch Manipulation sind zu prüfen. Standardbearbeitung sowie die engen B2B-/Industrie- und Echtzeitbehandlungen erfordern dokumentierte Voraussetzungen. <strong>Emotionserkennung und biometrische Kategorisierung (Art. 50(3)):</strong> Betreiber müssen exponierte natürliche Personen informieren; ausgenommen ist nur der enge Strafverfolgungsfall. <strong>Deepfakes und Texte von öffentlichem Interesse (Art. 50(4)):</strong> Inhalt, Publikum und Veröffentlichungskontext prüfen; oberflächliche Sprachprüfungen sind keine substanzielle menschliche Prüfung.',
      options: {
        deepfake: {
          label:
            'Als Betreiber — Erzeugung oder Manipulation von Bild-, Audio- oder Videoinhalten, die einen Deepfake darstellen',
          description:
            'Objektiv bewerteter Inhalt mit deutlicher Ähnlichkeit zu einem bestehenden, plausibel bestehenden oder plausibel ehemals bestehenden Menschen, Gegenstand, Ort, einer Einrichtung oder einem Ereignis, der für eine Person fälschlich authentisch oder wahr erscheint; eine Täuschungsabsicht ist nicht erforderlich.',
        },
        publicInterestText: {
          label:
            'Als Betreiber — Erzeugung oder Manipulation von Text, der zur Information der Öffentlichkeit über Fragen von öffentlichem Interesse veröffentlicht wird',
          description:
            'Text, der veröffentlicht wird, die Öffentlichkeit informiert und eine Frage von öffentlichem Interesse betrifft. Eine Kennzeichnungsausnahme setzt substanzielle menschliche Prüfung oder redaktionelle Kontrolle sowie redaktionelle Verantwortung voraus.',
        },
        emotionRecognition: {
          label:
            'Als Betreiber — Emotionserkennung oder Absichtserkennung anhand biometrischer Daten',
          description:
            'Systeme, die Emotionen oder Absichten natürlicher Personen anhand biometrischer Daten identifizieren oder ableiten. Diese Auswahl führt das System mit Anhang III Nr. 1(c) als hochriskant zusammen.',
        },
        biometricCategorisation: {
          label: 'Als Betreiber — biometrische Kategorisierung',
          description:
            'Systeme, die natürliche Personen anhand biometrischer Daten Kategorien zuordnen. Ausgenommen ist nur ein System, das zu einem anderen kommerziellen Dienst akzessorisch und aus objektiven technischen Gründen strikt erforderlich ist; der Anwendungsbereich von Anhang III Nr. 1 ist gesondert zu prüfen.',
        },
        emotionBiometric: {
          label:
            'Als Betreiber — Emotion-/Absichtserkennung oder biometrische Kategorisierung ist vorhanden, aber noch nicht getrennt erfasst',
          description:
            'Rückwärtskompatible kombinierte Antwort. Sie wird vorsorglich als Emotion-/Absichtserkennung behandelt und öffnet zusätzlich die Anwendungsbereichsprüfung für biometrische Kategorisierung.',
        },
        interactNaturalPersons: {
          label: 'Als Anbieter — direkte Interaktion mit natürlichen Personen',
          description:
            'KI-Systeme einschließlich Chatbots, Agenten und Avataren, die für einen echten zweiseitigen Austausch ausgelegt sind, bei dem die KI direkt mit natürlichen Personen kommuniziert; reine Hintergrund- und Maschine-zu-Maschine-Verarbeitung fällt nicht unter diese Funktion.',
        },
        syntheticContent: {
          label:
            'Als Anbieter — Erzeugung oder Manipulation synthetischer Audio-, Bild-, Video- oder Textinhalte',
          description:
            'KI-Systeme einschließlich GPAI-basierter Systeme, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen oder manipulieren. Kurze Folgen, die ausschließlich aus Zahlen, Symbolen oder Buchstaben bestehen, Quellcode, M2M- und nicht finale Closed-Loop-Outputs getrennt inventarisieren, bevor festgelegt wird, welche Outputfamilien maschinenlesbar zu kennzeichnen sind.',
        },
        none: {
          label: 'Keine der genannten',
          description: 'Es gelten keine spezifischen Transparenzpflichten.',
        },
      },
    },

    R4B: {
      sectionLabel: 'Systemregeln',
      title:
        'Ist für natürliche Personen aufgrund der Umstände und des Nutzungskontexts offensichtlich, dass sie mit einem KI-System interagieren?',
      subtitle:
        'Art. 50 Abs. 1 – Ausnahme von der Informationspflicht bei objektiv offensichtlicher KI-Interaktion.',
      hint: '<strong>Art. 50 Abs. 1 – Offensichtlichkeitsausnahme:</strong><br>Die Ausnahme greift nur, wenn eine angemessen informierte, aufmerksame und verständige natürliche Person die KI-Interaktion aus den Umständen und dem Nutzungskontext erkennen würde. Ein Produktname oder eine interne Annahme allein genügt nicht. Dokumentieren Sie konkrete UI-, Formulierungs- und Kontextbelege. Bei Unsicherheit gilt die Informationspflicht. Nach Art. 50 Abs. 5 müssen erforderliche Informationen klar und unterscheidbar spätestens bei der ersten Interaktion oder Exposition bereitgestellt werden. Für einen KI-Agenten, der für eine andere Person handelt, sind bei direkten Interaktionen mit natürlichen Personen die künstliche Natur des Agenten und die vertretene Person offenzulegen. Kann der Anbieter solche Interaktionen vor Inverkehrbringen oder Inbetriebnahme nicht zuverlässig bestimmen, ist ein Architekturauslöser für Situationen zu verwenden, an denen vernünftigerweise eine natürliche Person beteiligt sein kann. Gegenüber der anweisenden Person ist an wesentlichen Schritten und bei jeder neuen Interaktion offenzulegen.',
      options: {
        notObvious: {
          label: 'Nein – die KI-Interaktion ist nicht objektiv offensichtlich',
          description:
            'Die Informationspflicht gilt. Natürliche Personen spätestens bei der ersten Interaktion klar informieren.',
        },
        obvious: {
          label: 'Ja – aus Umständen und Kontext objektiv offensichtlich',
          description:
            'Die Ausnahme wird in Anspruch genommen. UI- und Kontextbelege für diese Schlussfolgerung dokumentieren.',
        },
        unknown: {
          label: 'Noch nicht ermittelt',
          description:
            'Die Informationspflicht vorsorglich anwenden, bis die Ausnahme geprüft und dokumentiert ist.',
        },
      },
    },

    R4C: {
      sectionLabel: 'Systemregeln',
      title:
        'Für welche konkreten Einsätze oder Verwendungen greift die enge Strafverfolgungsausnahme nach Art. 50 Abs. 1?',
      subtitle:
        'Die Ausnahme ist verwendungsspezifisch; gewöhnliche, gemischte, nicht autorisierte und öffentliche Straftatenmelde-Verwendungen bleiben informationspflichtig.',
      hint: '<strong>Art. 50 Abs. 1 – verwendungsspezifische Strafverfolgungsausnahme:</strong><br>Inventarisieren Sie jeden Einsatz und jede Verwendung. Die Informationspflicht entfällt nur für die konkrete Verwendung, die gesetzlich zur Aufdeckung, Verhütung, Ermittlung oder Verfolgung von Straftaten zugelassen ist und geeignete Garantien für Rechte und Freiheiten Dritter aufweist. Für gewöhnliche, gemischte oder anderweitig nicht autorisierte Verwendungen desselben Systems bleibt sie bestehen. Für Systeme, die der Öffentlichkeit zur Meldung einer Straftat zur Verfügung stehen, greift die Ausnahme nicht. Sind Voraussetzung, Verwendungsgrenze oder Nachweis unklar, gilt die Informationspflicht.',
      options: {
        exceptionApplies: {
          label:
            'Jede hier bewertete direkte Interaktion gehört zu dokumentierten konkreten Strafverfolgungsverwendungen',
          description:
            'Jede inventarisierte Verwendung ist für den bestimmten Straftatzweck gesetzlich zugelassen, Garantien sind dokumentiert und keine bewertete Verwendung dient der öffentlichen Straftatenmeldung. Jeden anderen Einsatz gesondert neu bewerten.',
        },
        particularUsesOnly: {
          label: 'Nur einige konkrete Einsätze oder Verwendungen erfüllen die Ausnahme',
          description:
            'Für jede gewöhnliche, gemischte, nicht autorisierte oder anderweitig nicht ausgenommene Interaktion bleibt die Informationspflicht bestehen; ein Einsatz-/Verwendungsinventar ist aufzubewahren.',
        },
        exceptionDoesNotApply: {
          label: 'Nein – die Ausnahme greift nicht',
          description:
            'Dies umfasst öffentlich zugängliche Systeme zur Meldung von Straftaten. Die Informationspflicht anwenden.',
        },
        unknown: {
          label: 'Noch nicht ermittelt oder nicht vollständig dokumentiert',
          description:
            'Die Informationspflicht vorsorglich anwenden, bis sämtliche gesetzlichen Voraussetzungen belegt sind.',
        },
      },
    },

    R4D: {
      sectionLabel: 'Systemregeln',
      title:
        'Ist die behauptete Offensichtlichkeit durch konkrete, dokumentierte UI- und Kontextbelege gestützt?',
      subtitle:
        'Die Offensichtlichkeitsausnahme entfällt ohne Belege; die separate Strafverfolgungsausnahme bleibt anschließend zu prüfen.',
      hint: '<strong>Art. 50 Abs. 1 – Beleg-Gate:</strong><br>Dokumentieren Sie konkrete Oberfläche, Formulierungen, Nutzerführung und Nutzungskontext, aus denen eine angemessen informierte, aufmerksame und verständige natürliche Person die KI-Interaktion erkennen würde. Ein Produktname oder eine unbelegte Behauptung genügt nicht. Bei fehlenden oder unklaren Belegen ist die separate Strafverfolgungsausnahme zu prüfen und andernfalls die Informationspflicht anzuwenden.',
      options: {
        documented: {
          label: 'Ja – konkrete UI- und Kontextbelege sind dokumentiert',
          description:
            'Die Offensichtlichkeitsausnahme wird unter Belegerhalt und vorbehaltlich juristischer Prüfung in Anspruch genommen.',
        },
        notDocumented: {
          label: 'Nein – unterstützende Belege sind nicht dokumentiert',
          description:
            'Die Offensichtlichkeitsausnahme ist nicht belegt; die separate Strafverfolgungsausnahme prüfen und andernfalls die Informationspflicht anwenden.',
        },
        unknown: {
          label: 'Belegstatus ist unklar',
          description:
            'Offensichtlichkeit als unbelegt behandeln; die separate Strafverfolgungsausnahme prüfen und andernfalls die Informationspflicht anwenden.',
        },
      },
    },

    R4A: {
      sectionLabel: 'Systemregeln',
      title: 'Wurde dieses KI-System vor dem 2. August 2026 in Verkehr gebracht?',
      subtitle:
        'Art. 111 Abs. 4, Art. 50 Abs. 2 — Nachfrist für die maschinenlesbare Kennzeichnungspflicht.',
      hint: '<strong>Verordnung (EU) 2026/1744 — Kennzeichnungs-Nachfrist nach Artikel 111 Absatz 4:</strong><br>Anbieter von KI-Systemen einschließlich KI-Systemen mit allgemeinem Verwendungszweck, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen und vor dem 2. August 2026 in Verkehr gebracht wurden, müssen die maschinenlesbare Kennzeichnungspflicht nach Artikel 50 Absatz 2 bis zum 2. Dezember 2026 erfüllen. Eine bloße Inbetriebnahme ohne vorheriges Inverkehrbringen genügt für diese Nachfrist nicht. Diese Frage zum Inverkehrbringen des Systems ist von der finalen Kommissionsleitlinie zu vor dem 2. August 2026 erzeugten oder manipulierten Outputs zu trennen. Dokumentieren Sie das Inverkehrbringungsdatum des Systems sowie gegebenenfalls Erzeugungs-, Manipulations- und Veröffentlichungsdatum der Outputs.',
      options: {
        yes: {
          label: 'Ja, vor dem 2. August 2026 in Verkehr gebracht',
          description:
            'Die Kennzeichnungspflicht nach Artikel 50 Absatz 2 ist bis zum 2. Dezember 2026 zu erfüllen.',
        },
        no: {
          label: 'Nein, nicht vor dem 2. August 2026 in Verkehr gebracht',
          description:
            'Die Standardfrist gilt: Die Kennzeichnungspflicht ist am 2. August 2026 fällig.',
        },
        unknown: {
          label: 'Noch nicht ermittelt',
          description:
            'Bis zur Bestätigung des Inverkehrbringungsdatums wird die Standardfrist 2. August 2026 angezeigt.',
        },
      },
    },

    R5: {
      sectionLabel: 'Systemregeln',
      title: 'Welcher Auslöser nach Art. 27 trifft auf Ihren Einsatz zu?',
      subtitle:
        'Art. 27 gilt nur für Betreiber von Anhang-III-Hochrisiko-Systemen, mit Ausnahme von Anhang III Nr. 2, sowie für die besonderen Fälle nach Anhang III Nr. 5(b) und 5(c).',
      hint: '<strong>Art. 27 — Grundrechte-Folgenabschätzung (FRIA):</strong><br>Vor der ersten Verwendung ist eine FRIA erforderlich für Betreiber von Hochrisiko-KI-Systemen nach Art. 6(2) / Anhang III, außer Anhang III Nr. 2 kritische Infrastruktur, wenn der Betreiber eine öffentlich-rechtliche Stelle ist oder als private Einrichtung öffentliche Dienstleistungen erbringt. Sie ist außerdem erforderlich für Betreiber von Anhang III Nr. 5(b) Kreditwürdigkeits-/Bonitätsbewertung und Nr. 5(c) Risiko-/Preisbewertung bei Lebens- oder Krankenversicherung. Die FRIA muss auch Maßnahmen für den Fall der Risikoverwirklichung und die interne Governance dieser Maßnahmen beschreiben.',
      options: {
        publicBodyOrService: {
          label:
            'Öffentlich-rechtliche Stelle oder private Einrichtung mit öffentlichen Dienstleistungen',
          description:
            'Sie sind eine öffentlich-rechtliche Stelle oder erbringen öffentliche Dienstleistungen und betreiben ein einschlägiges Anhang-III-Hochrisiko-KI-System.',
        },
        annexIII5bCredit: {
          label: 'Kreditwürdigkeits- oder Bonitätsbewertung (Anhang III Nr. 5(b))',
          description:
            'Sie betreiben ein Hochrisiko-KI-System zur Bewertung der Kreditwürdigkeit oder Erstellung eines Bonitätswerts natürlicher Personen.',
        },
        annexIII5cInsurance: {
          label:
            'Risiko-/Preisbewertung bei Lebens- oder Krankenversicherung (Anhang III Nr. 5(c))',
          description:
            'Sie betreiben ein Hochrisiko-KI-System zur Risikobewertung oder Preisbildung bei Lebens- oder Krankenversicherung für natürliche Personen.',
        },
        none: {
          label: 'Keine der genannten',
          description:
            'Für diesen Betreiberpfad wurde kein FRIA-Auslöser nach Art. 27 identifiziert.',
        },
      },
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // ARTICLE INFO POPOVERS
  // ─────────────────────────────────────────────────────────────────────
  articleInfo: {
    // German overlays for the EU AI Act article tooltips. True to the facts of
    // the English source (article-info.js), using the official German AI Act
    // terminology. Guarded by a DE parity test.
    'Art. 3(14)': {
      title: 'Art. 3(14) - Sicherheitsbauteil (Sicherheitskomponente)',
      text: 'Ein Bestandteil eines Produkts oder KI-Systems, der eine Sicherheitsfunktion für dieses Produkt oder KI-System erfüllt oder dessen Ausfall oder Störung die Gesundheit und Sicherheit von Personen oder Eigentum gefährdet. Ein Bauteil erfüllt eine Sicherheitsfunktion, wenn seine Zweckbestimmung darin besteht, Risiken für die Gesundheit und Sicherheit von Personen oder Eigentum abzuwenden oder zu mindern.',
    },
    'Art. 3(14a)': {
      title: 'Art. 3(14a) - KMU (in Kraft)',
      text: 'Die Verordnung (EU) 2026/1744 verweist für Kleinst-, kleine und mittlere Unternehmen auf Art. 2 des Anhangs der Empfehlung 2003/361/EG.',
    },
    'Art. 3(14b)': {
      title: 'Art. 3(14b) - Kleines Midcap-Unternehmen (in Kraft)',
      text: 'Die Verordnung (EU) 2026/1744 verweist für kleine Midcap-Unternehmen auf Nr. 2 des Anhangs der Empfehlung (EU) 2025/1099.',
    },
    'Art. 10(5)': {
      title: 'Art. 10(5) - Besondere Datenkategorien zur Bias-Erkennung und -Korrektur',
      text: 'Die Verordnung (EU) 2026/1744 hat Art. 10(5) gestrichen. Die Regelung zur Verarbeitung besonderer Kategorien personenbezogener Daten zur Bias-Erkennung und -Korrektur steht jetzt in Art. 4a.',
    },
    'Art. 4a': {
      title: 'Art. 4a - Besondere Datenkategorien zur Bias-Erkennung (in Kraft)',
      text: 'Die Verordnung (EU) 2026/1744 erlaubt ausnahmsweise die strikt erforderliche Verarbeitung besonderer Datenkategorien zur Bias-Erkennung und -Korrektur unter kumulativen Schutzmaßnahmen. Die Vorschrift begründet keine Verarbeitungspflicht.',
    },
    'Art. 4a(1)': {
      title: 'Art. 4a(1) - Bedingungen für Hochrisiko-Anbieter (in Kraft)',
      text: 'Erforderlich sind unter anderem strikte Erforderlichkeit, fehlende wirksame Datenalternativen, Wiederverwendungsgrenzen, moderne Sicherheits-/Datenschutzmaßnahmen, streng dokumentierter Zugriff, kein Drittzugriff, frühestmögliche Löschung und Begründung im Verarbeitungsverzeichnis.',
    },
    'Art. 4a(2)': {
      title: 'Art. 4a(2) - Erweiterter Anbieter-/Betreiberumfang (in Kraft)',
      text: 'Die Vorschrift erfasst bestimmte weitere Anbieter und Betreiber bei wahrscheinlichen Auswirkungen auf Gesundheit/Sicherheit, Grundrechte oder verbotene Diskriminierung. Sie schafft keine Pflicht zur Bias-Erkennung.',
    },
    'Art. 5(1)(ba)': {
      title: 'Art. 5(1)(ba) - Nicht einvernehmliches intimes Material (in Kraft)',
      text: 'Die Verordnung (EU) 2026/1744 verbietet nach Maßgabe von Art. 5(1a) und 5(1b) das Inverkehrbringen, die Inbetriebnahme oder die zweckgerichtete Verwendung von KI-Systemen, die realistische intime oder sexuell explizite Darstellungen einer bestimmbaren Person ohne deren aus freien Stücken erfolgende, spezifische, aufgeklärte, eindeutige und ausdrückliche Zustimmung erzeugen oder manipulieren. Die Vorschrift gilt seit dem 2. Dezember 2026.',
    },
    'Art. 5(1)(bb)': {
      title: 'Art. 5(1)(bb) - Darstellungen sexuellen Kindesmissbrauchs (in Kraft)',
      text: 'Die Verordnung (EU) 2026/1744 verbietet nach Maßgabe von Art. 5(1a) das Inverkehrbringen, die Inbetriebnahme oder die zweckgerichtete Verwendung von KI-Systemen, die Material oder Darbietungen im Sinne der Richtlinie 2011/93/EU erzeugen oder manipulieren, es sei denn, das Verhalten gilt nach nationalem Recht als gerechtfertigt. Die Vorschrift gilt seit dem 2. Dezember 2026.',
    },
    'Art. 5(1a)': {
      title: 'Art. 5(1a) - Voraussetzungen der Verbote (in Kraft)',
      text: 'Inverkehrbringen und Inbetriebnahme sind nur verboten, wenn die Erzeugung oder Manipulation Zweckbestimmung des Systems ist oder wenn sie ohne erhebliche technische Änderungen vernünftigerweise vorhersehbar und reproduzierbar ist und angemessene Schutzmaßnahmen fehlen, die sie zuverlässig verhindern und missbräuchliche Nutzung korrigieren. Die Verwendung ist nur verboten, wenn der Betreiber das System zu diesem Zweck verwendet.',
    },
    'Art. 5(1b)': {
      title: 'Art. 5(1b) - Enge NCII-Nicht-Manipulationsregel (in Kraft)',
      text: 'Eine Bearbeitung gilt für Buchstabe (ba) nicht als Manipulation, wenn sie weder die Entblößung intimer Körperteile erhöht noch die Art dargestellter sexuell expliziter Handlungen verändert.',
    },
    'Art. 6(1a)': {
      title: 'Art. 6(1a) - Nicht sicherheitsbezogene Funktionen (in Kraft)',
      text: 'Ausschließliche Assistenz, Leistungsoptimierung, Diensteffizienz, Automatisierung, Komfort oder nicht sicherheitsbezogene Qualitätskontrolle begründen nach der Verordnung (EU) 2026/1744 keine Sicherheitskomponente.',
    },
    'Art. 6(1b)': {
      title: 'Art. 6(1b) - Ausfall-/Fehlfunktionsregel (in Kraft)',
      text: 'Ungeachtet Art. 6(1a) ist ein KI-System Sicherheitskomponente, wenn sein Ausfall oder seine Fehlfunktion Gesundheit und Sicherheit gefährden würde.',
    },
    'Art. 6(1c)': {
      title: 'Art. 6(1c) - Drittprüfung aus anderen Gründen (in Kraft)',
      text: 'Eine ausschließlich wegen anderer als Gesundheits- oder Sicherheitsrisiken erforderliche Drittstellenbewertung erfüllt nach der Verordnung (EU) 2026/1744 Art. 6(1)(b) nicht.',
    },
    'Art. 42(3)': {
      title: 'Art. 42(3) - CRA-Cybersicherheitsvermutung (in Kraft)',
      text: 'Bei CRA-Anwendungsbereich und erfüllten Voraussetzungen des CRA Art. 12(1) gilt ein Hochrisiko-KI-System hinsichtlich überlappender Anforderungen als konform mit AI Act Art. 15.',
    },
    'Art. 70': {
      title: 'Art. 70 - Nationale zuständige Behörden',
      text: 'Die Mitgliedstaaten benennen nationale zuständige Behörden, darunter mindestens eine Marktüberwachungs- und eine notifizierende Behörde, und legen deren Zuständigkeiten fest.',
    },
    'Art. 74': {
      title: 'Art. 74 - Marktüberwachung und Kontrolle',
      text: 'Art. 74 ordnet die Marktüberwachungszuständigkeit zu, einschließlich sektorspezifischer Wege für Anhang-I-Produkte, Finanzinstitute, ausgewählte Anhang-III-Systeme und Unionsorgane, und verleiht den zuständigen Behörden Untersuchungs- und Zugangsrechte.',
    },
    'Art. 75': {
      title: 'Art. 75 - Aufsicht durch das KI-Büro (in Kraft)',
      text: 'Die Verordnung (EU) 2026/1744 präzisiert die ausschließliche Aufsicht des KI-Büros über bestimmte GPAI-basierte und in bestimmte sehr große Online-Plattformen oder Suchmaschinen integrierte Systeme.',
    },
    'Art. 77': {
      title: 'Art. 77 - Befugnisse der Grundrechtebehörden',
      text: 'Benannte nationale Grundrechtebehörden fordern AI-Act-Unterlagen bei Erforderlichkeit bei der Marktüberwachungsbehörde an. Diese beschafft fehlende Unterlagen beim Anbieter oder Betreiber und organisiert auf Ersuchen eine technische Prüfung, wenn die Unterlagen nicht ausreichen.',
    },
    'Art. 77 (Digital Omnibus)': {
      title: 'Art. 77 - Grundrechtebehörden (in Kraft)',
      text: 'Die Änderung regelt den Informationszugang über die Marktüberwachungsbehörde und die gegenseitige Zusammenarbeit mit für Grundrechte zuständigen Behörden, ohne sonstige Befugnisse einzuschränken.',
    },
    'Art. 111(2)': {
      title: 'Art. 111(2) - Bestandstyp/-modell und Designänderung (in Kraft)',
      text: 'Die durch Verordnung (EU) 2026/1744 geänderte Regel knüpft an die erste Einheit desselben Hochrisiko-Typs und -Modells vor dem einschlägigen Termin und ein unverändertes Design an. Eine erhebliche Designänderung löst die vollständige einschlägige Hochrisiko-Prüfung aus.',
    },
    'Art. 111(4)': {
      title: 'Art. 111(4) - Nachfrist für vorbestehendes Inverkehrbringen (in Kraft)',
      text: 'Anbieter von KI-Systemen einschließlich KI-Systemen mit allgemeinem Verwendungszweck, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen und vor dem 2. August 2026 in Verkehr gebracht wurden, müssen Artikel 50 Absatz 2 bis zum 2. Dezember 2026 erfüllen. Eine bloße Inbetriebnahme begründet diese Nachfrist nicht.',
    },
    'Recommendation 2003/361/EC': {
      title: 'Empfehlung 2003/361/EG - KMU-Definition',
      text: 'Die Empfehlung definiert Kleinst-, kleine und mittlere Unternehmen anhand von Beschäftigten- und Finanzschwellen sowie Regeln zu Unternehmensbeziehungen.',
    },
    'Recommendation (EU) 2025/1099': {
      title: 'Empfehlung (EU) 2025/1099 - Definition kleiner Midcap-Unternehmen',
      text: 'Die Empfehlung definiert kleine Midcap-Unternehmen. Die Verordnung (EU) 2026/1744 nutzt diese Definition für bestimmte Verhältnismäßigkeits-, Unterstützungs- und Sanktionsregeln.',
    },
    'Reg. (EU) 2024/2847': {
      title: 'Verordnung (EU) 2024/2847 - Cyber Resilience Act',
      text: 'Der Cyber Resilience Act enthält horizontale Cybersicherheitsanforderungen für Produkte mit digitalen Elementen. Art. 12(1) koordiniert unter seinen Bedingungen überlappende Hochrisiko-KI-Anforderungen.',
    },
    'Art. 2(1)(b)': {
      title: 'Art. 2(1)(b) - Betreiber in der Union',
      text: 'Die Verordnung gilt für Betreiber von KI-Systemen, die ihren Sitz in der Union haben oder sich in der Union befinden.',
    },
    'Art. 2(1)(d)': {
      title: 'Art. 2(1)(d) - Einführer und Händler',
      text: 'Die Verordnung gilt für Einführer und Händler von KI-Systemen.',
    },
    'Art. 2(1)(e)': {
      title: 'Art. 2(1)(e) - Produkthersteller',
      text: 'Die Verordnung gilt für Produkthersteller, die ein KI-System gemeinsam mit ihrem Produkt und unter ihrem eigenen Namen oder ihrer eigenen Handelsmarke in Verkehr bringen oder in Betrieb nehmen.',
    },
    'Art. 3(1)': {
      title: 'Art. 3(1) - KI-System',
      text: 'Ein KI-System ist ein maschinengestütztes System, das für einen in unterschiedlichem Grade autonomen Betrieb ausgelegt ist, nach seiner Einführung Anpassungsfähigkeit zeigen kann und aus den erhaltenen Eingaben ableitet, wie Ausgaben wie Vorhersagen, Inhalte, Empfehlungen oder Entscheidungen erzeugt werden, die physische oder virtuelle Umgebungen beeinflussen können.',
    },
    'Art. 3(52)': {
      title: 'Art. 3(52) - Profiling',
      text: 'Die KI-Verordnung übernimmt die Definition des Profilings aus der DSGVO. Profiling natürlicher Personen schließt die Berufung auf die Ausnahme für nicht hochriskante Anhang-III-Systeme nach Art. 6 Abs. 3 aus.',
    },
    'Art. 3(60)': {
      title: 'Art. 3(60) - Deepfake',
      text: 'Ein Deepfake ist ein durch KI erzeugter oder manipulierter Bild-, Ton- oder Videoinhalt, der wirklichen Personen, Gegenständen, Orten, Einrichtungen oder Ereignissen ähnelt und einer Person fälschlicherweise als echt oder wahrheitsgemäß erscheinen würde.',
    },
    'Art. 6(3)(a)': {
      title: 'Art. 6(3)(a) - Eng begrenzte verfahrenstechnische Aufgabe',
      text: 'Eine mögliche Grundlage für die Anhang-III-Ausnahme ist, dass das KI-System eine eng begrenzte verfahrenstechnische Aufgabe erfüllt und das geregelte Entscheidungsergebnis nicht wesentlich beeinflusst.',
    },
    'Art. 6(3)(b)': {
      title: 'Art. 6(3)(b) - Verbesserung eines Ergebnisses menschlicher Tätigkeit',
      text: 'Eine mögliche Grundlage für die Anhang-III-Ausnahme ist, dass das KI-System dazu bestimmt ist, das Ergebnis einer zuvor abgeschlossenen menschlichen Tätigkeit zu verbessern.',
    },
    'Art. 6(3)(c)': {
      title: 'Art. 6(3)(c) - Erkennung von Mustern oder Abweichungen',
      text: 'Eine mögliche Grundlage für die Anhang-III-Ausnahme ist, dass das KI-System Entscheidungsmuster oder Abweichungen von früheren Entscheidungsmustern erkennt und nicht dazu bestimmt ist, die zuvor abgeschlossene menschliche Bewertung ohne angemessene menschliche Überprüfung zu ersetzen oder zu beeinflussen.',
    },
    'Art. 6(3)(d)': {
      title: 'Art. 6(3)(d) - Vorbereitende Aufgabe',
      text: 'Eine mögliche Grundlage für die Anhang-III-Ausnahme ist, dass das KI-System eine vorbereitende Aufgabe für eine Bewertung erfüllt, die für die in Anhang III genannten Anwendungsfälle relevant ist.',
    },
    'Art. 6(4)': {
      title: 'Art. 6(4) - Dokumentierte Anbieterbewertung',
      text: 'Ein Anbieter, der sich auf die Ausnahme nach Art. 6 Abs. 3 stützt, muss die Bewertung vor dem Inverkehrbringen oder der Inbetriebnahme dokumentieren, das System nach Art. 49 Abs. 2 registrieren und die Bewertung den zuständigen nationalen Behörden auf Anfrage vorlegen.',
    },
    'Art. 27(1)': {
      title: 'Art. 27(1) - Auslöser und Inhalt der Grundrechte-Folgenabschätzung',
      text: 'Die Grundrechte-Folgenabschätzung (FRIA) ist vor der Inbetriebnahme durchzuführen von Einrichtungen des öffentlichen Rechts, privaten Stellen, die öffentliche Dienste erbringen, sowie Betreibern von Hochrisiko-KI-Systemen nach Anhang III Nummer 5 Buchstaben b und c, vorbehaltlich der Ausnahme nach Anhang III Nummer 2.',
    },
    'Art. 27(3)': {
      title: 'Art. 27(3) - Meldung der Grundrechte-Folgenabschätzung',
      text: 'Nach Durchführung der FRIA muss der Betreiber der Marktüberwachungsbehörde die Ergebnisse durch Übermittlung des ausgefüllten Musters melden, sofern keine Ausnahme nach Art. 46 Abs. 1 gilt.',
    },
    'Art. 49(2)': {
      title: 'Art. 49(2) - Registrierung bei Ausnahme nach Art. 6 Abs. 3',
      text: 'Anbieter, die ein Anhang-III-KI-System nach Art. 6 Abs. 3 als nicht hochriskant einstufen, unterliegen der Pflicht zur Registrierung in der EU-Datenbank nach Art. 49 Abs. 2.',
    },
    'Art. 50(5)': {
      title: 'Art. 50(5) - Zeitpunkt und Zugänglichkeit der Transparenz',
      text: 'Die Transparenzinformationen nach Art. 50 Abs. 1 bis 4 sind spätestens zum Zeitpunkt der ersten Interaktion oder Exposition klar, unterscheidbar und barrierefrei bereitzustellen.',
    },
    'Art. 53(2)': {
      title: 'Art. 53(2) - Grenzen der Open-Source-GPAI-Ausnahme',
      text: 'Bestimmte GPAI-Pflichten gelten nicht für Anbieter quelloffener GPAI-Modelle, es sei denn, das Modell wird mit systemischem Risiko in Verkehr gebracht oder die genannten Ausnahmebedingungen sind nicht erfüllt.',
    },
    'Art. 56': {
      title: 'Art. 56 - Verhaltenskodizes',
      text: 'Art. 56 sieht Verhaltenskodizes vor, die zur ordnungsgemäßen Anwendung der GPAI-Pflichten beitragen sollen, bis harmonisierte Normen oder gemeinsame Spezifikationen verfügbar sind.',
    },
    'Annex III, 5(a)': {
      title: 'Anhang III Nr. 5(a) - Wesentliche öffentliche Unterstützungsleistungen',
      text: 'Zu den Hochrisiko-Systemen zählt KI, die von oder im Auftrag von Behörden eingesetzt wird, um die Anspruchsberechtigung natürlicher Personen auf wesentliche öffentliche Unterstützungsleistungen und -dienste zu bewerten, einschließlich deren Gewährung, Kürzung, Widerruf oder Rückforderung.',
    },
    'Annex III, 5(b)': {
      title: 'Anhang III Nr. 5(b) - Kreditwürdigkeit und Kreditpunktebewertung',
      text: 'Zu den Hochrisiko-Systemen zählt KI, die zur Bewertung der Kreditwürdigkeit natürlicher Personen oder zur Festlegung ihrer Kreditpunktebewertung eingesetzt wird, mit der genannten Ausnahme für die Aufdeckung von Finanzbetrug.',
    },
    'Annex III, 5(c)': {
      title: 'Anhang III Nr. 5(c) - Lebens- und Krankenversicherung',
      text: 'Zu den Hochrisiko-Systemen zählt KI, die für die Risikobewertung und Preisbildung in Bezug auf natürliche Personen im Fall von Lebens- und Krankenversicherungen eingesetzt wird.',
    },
    'Annex III, 5(d)': {
      title: 'Anhang III Nr. 5(d) - Notfalldienste',
      text: 'Zu den Hochrisiko-Systemen zählt KI, die zur Bewertung und Klassifizierung von Notrufen natürlicher Personen oder für die Entsendung oder Priorisierung des Einsatzes von Not- und Rettungsdiensten wie Polizei, Feuerwehr und medizinischer Nothilfe eingesetzt wird, sowie Systeme für die Triage von Patienten bei der Notfallversorgung.',
    },
    'Reg. (EC) 300/2008': {
      title: 'Reg. (EC) 300/2008 - Luftsicherheit in der Zivilluftfahrt',
      text: 'Anhang I führt diese Verordnung über die Luftsicherheit in der Zivilluftfahrt als sektorale Rechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 168/2013': {
      title: 'Reg. (EU) 168/2013 - Zwei- und dreirädrige Fahrzeuge und Quadrikes',
      text: 'Anhang I führt diese Verordnung über die Genehmigung zwei- und dreirädriger Fahrzeuge und von Quadrikes als sektorale Rechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 167/2013': {
      title: 'Reg. (EU) 167/2013 - Land- und forstwirtschaftliche Fahrzeuge',
      text: 'Anhang I führt diese Verordnung über die Genehmigung land- und forstwirtschaftlicher Fahrzeuge als sektorale Rechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2014/90/EU': {
      title: 'Dir. 2014/90/EU - Schiffsausrüstung',
      text: 'Anhang I führt diese Richtlinie über Schiffsausrüstung als sektorale Rechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. (EU) 2016/797': {
      title: 'Dir. (EU) 2016/797 - Interoperabilität des Eisenbahnsystems',
      text: 'Anhang I führt diese Richtlinie über die Interoperabilität des Eisenbahnsystems als sektorale Rechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2018/858': {
      title: 'Reg. (EU) 2018/858 - Kraftfahrzeuge und Kraftfahrzeuganhänger',
      text: 'Anhang I führt diese Verordnung über die Genehmigung von Kraftfahrzeugen und Kraftfahrzeuganhängern als sektorale Rechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2018/1139': {
      title: 'Reg. (EU) 2018/1139 - Sicherheit in der Zivilluftfahrt',
      text: 'Anhang I Abschnitt B führt diese Verordnung nur auf, soweit unbemannte Luftfahrzeuge sowie deren Motoren, Propeller, Teile und Ausrüstung zur Fernsteuerung betroffen sind. In diesem Umfang ist sie für die Hochrisiko-Einstufung nach Art. 6 Abs. 1 relevant.',
    },
    'Reg. (EU) 2023/1230': {
      title: 'Reg. (EU) 2023/1230 - Maschinen',
      text: 'Anhang I führt die Maschinenverordnung als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2009/48/EC': {
      title: 'Dir. 2009/48/EC - Sicherheit von Spielzeug',
      text: 'Anhang I führt die Spielzeugrichtlinie als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2013/53/EU': {
      title: 'Dir. 2013/53/EU - Sportboote',
      text: 'Anhang I führt die Sportbooterichtlinie als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2014/33/EU': {
      title: 'Dir. 2014/33/EU - Aufzüge',
      text: 'Anhang I führt die Aufzugsrichtlinie als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2014/34/EU': {
      title: 'Dir. 2014/34/EU - Geräte für explosionsgefährdete Bereiche (ATEX)',
      text: 'Anhang I führt die ATEX-Richtlinie als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2014/53/EU': {
      title: 'Dir. 2014/53/EU - Funkanlagen',
      text: 'Anhang I führt die Funkanlagenrichtlinie als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Dir. 2014/68/EU': {
      title: 'Dir. 2014/68/EU - Druckgeräte',
      text: 'Anhang I führt die Druckgeräterichtlinie als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2016/424': {
      title: 'Reg. (EU) 2016/424 - Seilbahnen',
      text: 'Anhang I führt diese Verordnung über Seilbahnen als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2016/425': {
      title: 'Reg. (EU) 2016/425 - Persönliche Schutzausrüstung',
      text: 'Anhang I führt die PSA-Verordnung als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2016/426': {
      title: 'Reg. (EU) 2016/426 - Gasverbrauchseinrichtungen',
      text: 'Anhang I führt diese Verordnung über Gasverbrauchseinrichtungen als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2017/745': {
      title: 'Reg. (EU) 2017/745 - Medizinprodukte',
      text: 'Anhang I führt die Medizinprodukteverordnung als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Reg. (EU) 2017/746': {
      title: 'Reg. (EU) 2017/746 - In-vitro-Diagnostika',
      text: 'Anhang I führt die Verordnung über In-vitro-Diagnostika als Harmonisierungsrechtsvorschrift auf, die für die Hochrisiko-Einstufung als Produkt/Sicherheitsbauteil nach Art. 6 Abs. 1 relevant ist.',
    },
    'Art. 2': {
      title: 'Art. 2 - Anwendungsbereich',
      text: 'Die EU-KI-Verordnung gilt unter anderem für Anbieter, Betreiber, Einführer, Händler, Produkthersteller und Bevollmächtigte, soweit KI-Systeme in der Union in Verkehr gebracht, in Betrieb genommen oder verwendet werden. Der Artikel legt außerdem zentrale Ausnahmen fest.',
    },
    'Art. 2(1)(a)': {
      title: 'Art. 2(1)(a) - Räumlicher Anwendungsbereich',
      text: 'Die Verordnung gilt für Anbieter, die KI-Systeme oder GPAI-Modelle in der Union in Verkehr bringen oder in Betrieb nehmen, unabhängig davon, ob der Anbieter in der Union oder in einem Drittland niedergelassen ist.',
    },
    'Art. 2(1)(c)': {
      title: 'Art. 2(1)(c) - Ausgabe wird in der Union verwendet',
      text: 'Die Verordnung gilt auch für Anbieter und Betreiber außerhalb der EU, wenn die vom KI-System erzeugte Ausgabe in der Union verwendet wird.',
    },
    'Art. 2(3)': {
      title: 'Art. 2(3) - Militärische Zwecke und nationale Sicherheit',
      text: 'Die Verordnung gilt nicht für KI-Systeme, die ausschließlich für militärische Zwecke, Verteidigung, nationale Sicherheit oder nachrichtendienstliche Tätigkeiten entwickelt oder verwendet werden.',
    },
    'Art. 2(4)': {
      title: 'Art. 2(4) - Behörden von Drittländern',
      text: 'Behörden in Drittländern und internationale Organisationen fallen nicht in den Anwendungsbereich, soweit sie KI-Systeme im Rahmen der internationalen Zusammenarbeit oder internationaler Übereinkünfte im Bereich der Strafverfolgung und justiziellen Zusammenarbeit mit der Union oder Mitgliedstaaten verwenden. Das gilt nur, sofern das Drittland oder die internationale Organisation angemessene Garantien für den Schutz der Privatsphäre, der Grundrechte und der Grundfreiheiten bietet.',
    },
    'Art. 2(6)': {
      title: 'Art. 2(6) - Wissenschaftliche Forschung und Entwicklung',
      text: 'Die Verordnung gilt nicht für KI-Systeme oder KI-Modelle, einschließlich ihrer Ausgabe, die eigens für den alleinigen Zweck der wissenschaftlichen Forschung und Entwicklung entwickelt und in Betrieb genommen werden. Art. 2 Abs. 8 nimmt daneben Forschungs-, Test- und Entwicklungstätigkeiten aus, bevor ein System oder Modell in Verkehr gebracht oder in Betrieb genommen wird; Tests unter Realbedingungen fallen nicht darunter.',
    },
    'Art. 2(10)': {
      title: 'Art. 2(10) - Persönliche Nutzung',
      text: 'Natürliche Personen, die KI-Systeme im Rahmen einer rein persönlichen und nicht beruflichen Tätigkeit nutzen, fallen nicht in den Anwendungsbereich der Verordnung.',
    },
    'Art. 2(12)': {
      title: 'Art. 2(12) - Freie und quelloffene Komponenten',
      text: 'Freie und quelloffene KI-Komponenten sind grundsätzlich ausgenommen, es sei denn, sie werden als Hochrisiko-KI-System, verbotenes KI-System oder transparenzpflichtiges KI-System in Verkehr gebracht oder in Betrieb genommen.',
    },
    'Art. 3(3)': {
      title: 'Art. 3(3) - Anbieter',
      text: 'Eine natürliche oder juristische Person, Behörde, Einrichtung oder sonstige Stelle, die ein KI-System oder ein KI-Modell mit allgemeinem Verwendungszweck entwickelt oder entwickeln lässt und es unter eigenem Namen oder eigener Handelsmarke in Verkehr bringt oder in Betrieb nimmt.',
    },
    'Art. 3(4)': {
      title: 'Art. 3(4) - Betreiber',
      text: 'Eine natürliche oder juristische Person, Behörde, Einrichtung oder sonstige Stelle, die ein KI-System in eigener Verantwortung verwendet, ausgenommen eine persönliche und nicht berufliche Tätigkeit.',
    },
    'Art. 3(5)': {
      title: 'Art. 3(5) - Bevollmächtigter',
      text: 'Eine in der Union ansässige oder niedergelassene natürliche oder juristische Person, die von einem Anbieter schriftlich bevollmächtigt wurde und in dessen Namen Pflichten und Verfahren nach der Verordnung erfüllt.',
    },
    'Art. 3(6)': {
      title: 'Art. 3(6) - Einführer',
      text: 'Eine in der Union ansässige oder niedergelassene natürliche oder juristische Person, die ein KI-System in Verkehr bringt, das den Namen oder die Handelsmarke einer in einem Drittland niedergelassenen Person trägt.',
    },
    'Art. 3(7)': {
      title: 'Art. 3(7) - Händler',
      text: 'Eine natürliche oder juristische Person in der Lieferkette, die ein KI-System auf dem Unionsmarkt bereitstellt, mit Ausnahme des Anbieters oder des Einführers.',
    },
    'Art. 3(23)': {
      title: 'Art. 3(23) - Wesentliche Veränderung',
      text: 'Eine nach dem Inverkehrbringen oder der Inbetriebnahme vorgenommene Änderung, die in der ursprünglichen Konformitätsbewertung nicht vorgesehen war und die Konformität oder Zweckbestimmung des KI-Systems beeinflusst.',
    },
    'Art. 3(63)': {
      title: 'Art. 3(63) - KI-Modell mit allgemeinem Verwendungszweck (GPAI)',
      text: 'Ein KI-Modell mit erheblicher allgemeiner Verwendbarkeit, das ein breites Spektrum unterschiedlicher Aufgaben kompetent erfüllen und in verschiedene nachgelagerte Systeme oder Anwendungen integriert werden kann.',
    },
    'Art. 3(65)': {
      title: 'Art. 3(65) - Systemisches Risiko',
      text: 'Ein Risiko, das mit den Fähigkeiten von GPAI-Modellen mit großer Wirkung verbunden ist, erhebliche Auswirkungen auf den Unionsmarkt haben kann und sich entlang der Wertschöpfungskette in großem Umfang ausbreiten kann.',
    },
    'Art. 3(52) AI Act': {
      title: 'Art. 3(52) KI-VO - Profiling',
      text: 'Jede Art der automatisierten Verarbeitung personenbezogener Daten, mit der persönliche Aspekte einer natürlichen Person bewertet, analysiert oder vorhergesagt werden. Die KI-VO definiert Profiling durch Verweis auf Art. 4 Nr. 4 DSGVO.',
    },
    'Art. 5': {
      title: 'Art. 5 - Verbotene KI-Praktiken',
      text: 'Artikel 5 nennt verbotene KI-Praktiken, darunter schädliche Manipulation, Ausnutzung von Schutzbedürftigkeit, bestimmte Formen des Social Scoring, ausgewählte biometrische Praktiken und bestimmte Echtzeit-Fernidentifizierung.',
    },
    'Art. 5(1)(a)': {
      title: 'Art. 5(1)(a) - Subliminale oder manipulative Techniken',
      text: 'Verboten sind KI-Systeme, die Techniken der unterschwelligen Beeinflussung oder absichtlich manipulative oder täuschende Techniken mit dem Ziel oder der Wirkung einsetzen, Verhalten wesentlich zu verändern, und dadurch erheblichen Schaden zufügen oder mit hinreichender Wahrscheinlichkeit zufügen werden. Eine Schädigungsabsicht ist nicht erforderlich.',
    },
    'Art. 5(1)(b)': {
      title: 'Art. 5(1)(b) - Ausnutzung von Schutzbedürftigkeit',
      text: 'Verboten sind KI-Systeme, die eine Schutzbedürftigkeit aufgrund von Alter, Behinderung oder einer bestimmten sozialen oder wirtschaftlichen Situation mit dem Ziel oder der Wirkung ausnutzen, Verhalten wesentlich zu verändern, und dadurch erheblichen Schaden zufügen oder mit hinreichender Wahrscheinlichkeit zufügen werden. Eine Schädigungsabsicht ist nicht erforderlich.',
    },
    'Art. 5(1)(c)': {
      title: 'Art. 5(1)(c) - Social Scoring',
      text: 'Verboten sind KI-Systeme zur sozialen Bewertung oder Einstufung natürlicher Personen oder Gruppen, wenn daraus nachteilige Behandlung in sachfremden Kontexten oder ungerechtfertigte bzw. unverhältnismäßige Behandlung folgt.',
    },
    'Art. 5(1)(d)': {
      title: 'Art. 5(1)(d) - Vorhersage von Straftaten',
      text: 'Verboten sind Risikobewertungen natürlicher Personen zur Vorhersage von Straftaten, wenn sie allein auf Profiling oder Persönlichkeitsmerkmalen beruhen.',
    },
    'Art. 5(1)(e)': {
      title: 'Art. 5(1)(e) - Gesichtserkennungsdatenbanken durch Scraping',
      text: 'Verboten sind KI-Systeme, die Gesichtserkennungsdatenbanken durch ungezieltes Auslesen von Gesichtsbildern aus dem Internet oder aus CCTV-Aufnahmen erstellen oder erweitern.',
    },
    'Art. 5(1)(f)': {
      title: 'Art. 5(1)(f) - Emotionserkennung',
      text: 'Verboten sind Systeme zur Emotionserkennung am Arbeitsplatz und in Bildungseinrichtungen, außer wenn die Nutzung aus medizinischen Gründen oder Sicherheitsgründen vorgesehen ist.',
    },
    'Art. 5(1)(g)': {
      title: 'Art. 5(1)(g) - Sensible biometrische Kategorisierung',
      text: 'Verboten sind biometrische Kategorisierungssysteme, mit denen sensible Merkmale wie ethnische Herkunft, politische Meinung, Gewerkschaftszugehörigkeit, religiöse oder weltanschauliche Überzeugungen, Sexualleben oder sexuelle Orientierung abgeleitet werden.',
    },
    'Art. 5(1)(h)': {
      title: 'Art. 5(1)(h) - Biometrische Echtzeit-Fernidentifizierung',
      text: 'Verboten ist die biometrische Echtzeit-Fernidentifizierung in öffentlich zugänglichen Räumen zu Strafverfolgungszwecken, vorbehaltlich enger Ausnahmen und Schutzmaßnahmen.',
    },
    'Art. 6': {
      title: 'Art. 6 - Hochrisiko-KI-Systeme',
      text: 'Artikel 6 legt fest, wann KI-Systeme als hochriskant gelten, insbesondere bei Sicherheitskomponenten regulierter Produkte und bei in Anhang III genannten Einsatzbereichen, vorbehaltlich der Ausnahme nach Art. 6(3).',
    },
    'Art. 6(1)': {
      title: 'Art. 6(1) - Sicherheitskomponente regulierter Produkte',
      text: 'Ein KI-System ist hochriskant, wenn es als Sicherheitskomponente eines Produkts nach Anhang I eingesetzt werden soll und für dieses Produkt eine Konformitätsbewertung durch Dritte erforderlich ist.',
    },
    'Art. 6(3)': {
      title: 'Art. 6(3) - Ausnahme von der Anhang-III-Einstufung',
      text: 'Ein Anhang-III-System ist nicht hochriskant, wenn es kein erhebliches Risiko für Gesundheit, Sicherheit oder Grundrechte darstellt. Die Ausnahme gilt nicht, wenn Profiling natürlicher Personen durchgeführt wird.',
    },
    'Art. 25': {
      title: 'Art. 25 - Anbieterpflichten bei nachgelagerten Änderungen',
      text: 'Bei Hochrisiko-KI-Systemen können Händler, Einführer, Betreiber oder sonstige Dritte als Anbieter gelten, wenn sie das System unter eigenem Namen oder eigener Handelsmarke in Verkehr bringen, ein Hochrisiko-KI-System so wesentlich verändern, dass es hochriskant bleibt, oder die Zweckbestimmung eines nicht hochriskanten Systems so ändern, dass es hochriskant wird.',
    },
    'Art. 25(1)(a)': {
      title: 'Art. 25(1)(a) - Eigener Name oder eigene Handelsmarke',
      text: 'Eine andere Person als der ursprüngliche Anbieter wird Anbieter, wenn sie ein bereits in Verkehr gebrachtes oder in Betrieb genommenes Hochrisiko-KI-System unter eigenem Namen oder eigener Handelsmarke in Verkehr bringt oder in Betrieb nimmt.',
    },
    'Art. 25(1)(b)': {
      title: 'Art. 25(1)(b) - Wesentliche Veränderung',
      text: 'Eine Person wird Anbieter, wenn sie ein bereits in Verkehr gebrachtes oder in Betrieb genommenes Hochrisiko-KI-System so wesentlich verändert, dass es weiterhin ein Hochrisiko-KI-System bleibt.',
    },
    'Art. 25(1)(c)': {
      title: 'Art. 25(1)(c) - Änderung der Zweckbestimmung',
      text: 'Eine Person wird Anbieter, wenn sie die Zweckbestimmung eines zuvor nicht als hochriskant eingestuften KI-Systems so ändert, dass es hochriskant wird.',
    },
    'Art. 27': {
      title: 'Art. 27 - Grundrechte-Folgenabschätzung',
      text: 'Bestimmte Betreiber von Hochrisiko-KI-Systemen müssen vor der Inbetriebnahme eine Grundrechte-Folgenabschätzung durchführen und die zuständige Behörde informieren, soweit dies erforderlich ist.',
    },
    'Art. 40': {
      title: 'Art. 40 - Harmonisierte Normen und Konformitätsvermutung',
      text: 'Hochrisiko-KI-Systeme oder GPAI-Modelle, die mit im Amtsblatt veröffentlichten harmonisierten Normen übereinstimmen, gelten als konform mit den von diesen Normen abgedeckten Anforderungen bzw. Pflichten.',
    },
    'Art. 41': {
      title: 'Art. 41 - Gemeinsame Spezifikationen',
      text: 'Die Kommission kann gemeinsame Spezifikationen für die Anforderungen des Abschnitts 2 oder die GPAI-Pflichten erlassen, wenn harmonisierte Normen fehlen oder unzureichend sind; Systeme, die mit ihnen übereinstimmen, gelten als konform mit den abgedeckten Anforderungen.',
    },
    'Art. 43': {
      title: 'Art. 43 - Konformitätsbewertung',
      text: 'Hochrisiko-KI-Systeme müssen vor dem Inverkehrbringen oder der Inbetriebnahme eine Konformitätsbewertung durchlaufen. Je nach System kann diese intern erfolgen oder eine notifizierte Stelle erfordern.',
    },
    'Art. 43(1)': {
      title: 'Art. 43(1) - Konformitätsbewertung für Anhang III Nummer 1 (Biometrie)',
      text: 'Für Hochrisiko-KI-Systeme nach Anhang III Nummer 1 kann der Anbieter bei vollständiger Anwendung harmonisierter Normen oder gemeinsamer Spezifikationen zwischen interner Kontrolle (Anhang VI) und dem Verfahren mit notifizierter Stelle (Anhang VII) wählen; andernfalls ist das Verfahren nach Anhang VII mit notifizierter Stelle zwingend.',
    },
    'Art. 43(2)': {
      title: 'Art. 43(2) - Interne Kontrolle für Anhang III Nummern 2 bis 8',
      text: 'Für Hochrisiko-KI-Systeme nach Anhang III Nummern 2 bis 8 folgen Anbieter dem Konformitätsbewertungsverfahren auf Grundlage interner Kontrolle nach Anhang VI, das keine Beteiligung einer notifizierten Stelle vorsieht.',
    },
    'Art. 43(3)': {
      title:
        'Art. 43(3) - Integration in die sektorale Konformitätsbewertung (Anhang I Abschnitt A)',
      text: 'Für Hochrisiko-KI-Systeme, die unter die Harmonisierungsrechtsvorschriften in Anhang I Abschnitt A fallen, folgt der Anbieter dem dort vorgeschriebenen Konformitätsbewertungsverfahren; die AI-Act-Anforderungen sind Teil dieser Bewertung und können von der sektoralen notifizierten Stelle geprüft werden. Ein sektorrechtliches Opt-out von der Drittbewertung darf nur genutzt werden, wenn zusätzlich harmonisierte Normen oder gemeinsame Spezifikationen angewandt wurden, die auch die AI-Act-Anforderungen abdecken.',
    },
    'Art. 49': {
      title: 'Art. 49 - Registrierung in der EU-Datenbank',
      text: 'Anbieter und bestimmte Betreiber von Hochrisiko-KI-Systemen müssen relevante Systeme oder Verwendungen in der EU-Datenbank registrieren, bevor sie in Verkehr gebracht oder in Betrieb genommen werden.',
    },
    'Art. 50': {
      title: 'Art. 50 - Transparenzpflichten',
      text: 'Artikel 50 enthält Transparenzpflichten für direkte Interaktion mit KI, synthetische Inhalte, Emotionserkennung, biometrische Kategorisierung, Deepfakes und bestimmte Texte von öffentlichem Interesse.',
    },
    'Art. 50(1)': {
      title: 'Art. 50(1) - Offenlegung bei direkter Interaktion',
      text: 'Anbieter von KI-Systemen, die direkt mit natürlichen Personen interagieren, müssen sicherstellen, dass Nutzer über die Interaktion mit einem KI-System informiert werden, sofern dies nicht offensichtlich ist. Eine weitere enge Ausnahme gilt für gesetzlich zur Aufdeckung, Verhütung, Ermittlung oder Verfolgung von Straftaten zugelassene Systeme mit geeigneten Garantien; sie greift nicht bei öffentlich zugänglichen Systemen zur Meldung von Straftaten.',
    },
    'Art. 50(2)': {
      title: 'Art. 50(2) - Kennzeichnung synthetischer Inhalte',
      text: 'Anbieter von Systemen, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen, müssen sicherstellen, dass die Ausgaben maschinenlesbar gekennzeichnet und als künstlich erzeugt oder manipuliert erkennbar sind.',
    },
    'Art. 50(3)': {
      title: 'Art. 50(3) - Emotionserkennung und biometrische Kategorisierung',
      text: 'Betreiber von Systemen zur Emotionserkennung oder biometrischen Kategorisierung müssen betroffene natürliche Personen über den Betrieb des Systems informieren und personenbezogene Daten nach geltendem Recht verarbeiten.',
    },
    'Art. 50(4)': {
      title: 'Art. 50(4) - Deepfakes und Texte von öffentlichem Interesse',
      text: 'Betreiber, die Deepfake-Bild-, Audio- oder Videoinhalte oder bestimmte Texte von öffentlichem Interesse erzeugen oder manipulieren, müssen offenlegen, dass der Inhalt künstlich erzeugt oder manipuliert wurde.',
    },
    'Art. 51': {
      title: 'Art. 51 - GPAI-Modelle mit systemischem Risiko',
      text: 'Ein KI-Modell mit allgemeinem Verwendungszweck wird als Modell mit systemischem Risiko eingestuft, wenn es Fähigkeiten mit großer Wirkung aufweist oder die Kommission dies anhand der Kriterien in Anhang XIII feststellt.',
    },
    'Art. 51(1)': {
      title: 'Art. 51(1) - Beschluss der Kommission',
      text: 'Ein GPAI-Modell kann durch Beschluss der Kommission als Modell mit systemischem Risiko eingestuft werden, etwa aufgrund seiner Fähigkeiten, Reichweite und erwarteten Auswirkungen.',
    },
    'Art. 51(2)': {
      title: 'Art. 51(2) - Rechenschwellenwert',
      text: 'Bei Überschreiten des in Art. 51(2) genannten Rechenaufwands für das Training wird vermutet, dass ein GPAI-Modell ein systemisches Risiko aufweist.',
    },
    'Art. 53': {
      title: 'Art. 53 - Pflichten für GPAI-Modelle',
      text: 'Anbieter von KI-Modellen mit allgemeinem Verwendungszweck müssen technische Dokumentation führen, nachgelagerte Anbieter informieren, eine Urheberrechtsstrategie umsetzen und eine Zusammenfassung der Trainingsinhalte veröffentlichen.',
    },
    'Art. 55': {
      title: 'Art. 55 - Zusätzliche Pflichten bei systemischem Risiko',
      text: 'Anbieter von GPAI-Modellen mit systemischem Risiko müssen Bewertungen durchführen, systemische Risiken bewerten und mindern, schwerwiegende Vorfälle melden und angemessene Cybersicherheit sicherstellen.',
    },
    'Annex III, 1': {
      title: 'Anhang III, 1 - Biometrie',
      text: 'Hochriskant sind, soweit ihr Einsatz zugelassen ist, biometrische Fernidentifizierungssysteme, Systeme zur biometrischen Kategorisierung nach sensiblen oder geschützten Merkmalen und Systeme zur Emotionserkennung. Nicht dazu gehören Systeme zur biometrischen Verifizierung, deren einziger Zweck darin besteht zu bestätigen, dass eine Person die ist, für die sie sich ausgibt.',
    },
    'Annex III, 2': {
      title: 'Anhang III, 2 - Kritische Infrastruktur',
      text: 'Hochrisiko-Systeme umfassen KI, die als Sicherheitskomponente bei Verwaltung oder Betrieb kritischer digitaler Infrastruktur, Straßenverkehr, Wasser, Gas, Wärme oder Strom eingesetzt wird.',
    },
    'Annex III, 3': {
      title: 'Anhang III, 3 - Allgemeine und berufliche Bildung',
      text: 'Hochrisiko-Systeme umfassen KI für Zugang, Zulassung, Zuweisung, Bewertung, Lernergebnisse oder Überwachung unzulässigen Verhaltens in Bildung und beruflicher Ausbildung.',
    },
    'Annex III, 4': {
      title: 'Anhang III, 4 - Beschäftigung und Personalmanagement',
      text: 'Hochrisiko-Systeme umfassen KI für Einstellung und Auswahl einschließlich gezielter Stellenanzeigen, für Entscheidungen über Arbeitsbedingungen, Beförderung oder Kündigung, für die Zuweisung von Aufgaben aufgrund des individuellen Verhaltens oder persönlicher Merkmale oder Eigenschaften sowie für die Beobachtung und Bewertung von Leistung und Verhalten der Beschäftigten.',
    },
    'Annex III, 5': {
      title: 'Anhang III, 5 - Wesentliche Dienste',
      text: 'Hochrisiko-Systeme umfassen KI für Kreditwürdigkeitsprüfung, Risikobewertung und Preisbildung bei Lebens- und Krankenversicherungen, Notrufe und Disposition, die Triage von Patienten bei der Notfallversorgung sowie den Anspruch auf grundlegende öffentliche Unterstützungsleistungen und -dienste.',
    },
    'Annex III, 6': {
      title: 'Anhang III, 6 - Strafverfolgung',
      text: 'Hochriskant sind, soweit ihr Einsatz zugelassen ist, KI-Systeme, die von Strafverfolgungsbehörden oder in deren Namen oder von Stellen der Union zu deren Unterstützung verwendet werden: zur Bewertung des Risikos, Opfer von Straftaten zu werden, als Lügendetektoren oder ähnliche Instrumente, zur Bewertung der Verlässlichkeit von Beweismitteln, zur Bewertung des Risikos, dass eine Person eine Straftat begeht oder erneut begeht, oder persönlicher Merkmale oder vergangenen kriminellen Verhaltens sowie zur Profilerstellung bei Aufdeckung, Ermittlung oder Verfolgung von Straftaten.',
    },
    'Annex III, 7': {
      title: 'Anhang III, 7 - Migration, Asyl und Grenzkontrolle',
      text: 'Hochriskant, soweit der Einsatz zugelassen ist. Durch oder für zuständige Behörden: Lügendetektoren und ähnliche Instrumente (a), Bewertung von Risiken einreisender oder eingereister Personen (b), Unterstützung bei der Prüfung von Asyl- und Visumanträgen sowie Aufenthaltstiteln (c) und Aufdeckung, Anerkennung oder Identifizierung natürlicher Personen (d). Die Überprüfung von Reisedokumenten ist von Buchst. d ausgenommen.',
    },
    'Annex III, 8': {
      title: 'Anhang III, 8 - Rechtspflege und demokratische Prozesse',
      text: 'Hochrisiko-Systeme umfassen KI, die Justizbehörden oder die alternative Streitbeilegung bei der Ermittlung und Auslegung von Sachverhalten und Rechtsvorschriften und bei der Rechtsanwendung unterstützt, sowie KI, die das Ergebnis einer Wahl oder eines Referendums oder das Wahlverhalten beeinflussen soll. Nicht dazu gehören Systeme, deren Ausgaben Personen nicht direkt ausgesetzt sind, etwa Instrumente zur Organisation, Optimierung oder Strukturierung politischer Kampagnen in administrativer oder logistischer Hinsicht.',
    },
    'Annex XIII': {
      title: 'Anhang XIII - Kriterien für systemisches Risiko',
      text: 'Anhang XIII nennt Kriterien zur Einstufung von GPAI-Modellen mit systemischem Risiko, darunter Fähigkeiten, Reichweite, Autonomie, Nutzerzahl und weitere von der Kommission festgelegte Faktoren.',
    },
    'Recital 47': {
      title: 'Erwägungsgrund 47 - KI-Systeme als Sicherheitsbauteile von Produkten',
      text: 'Sicherheitsrisiken, die ein Produkt als Ganzes aufgrund seiner digitalen Komponenten einschließlich KI-Systemen verursachen kann, sollen angemessen vermieden und gemindert werden.',
    },
    'Recital 87': {
      title: 'Erwägungsgrund 87 - Produkthersteller',
      text: 'Ist ein Hochrisiko-KI-System Sicherheitsbauteil eines Produkts, das unter Harmonisierungsrechtsvorschriften der Union auf Grundlage des neuen Rechtsrahmens fällt, und wird es nicht unabhängig vom Produkt in Verkehr gebracht oder in Betrieb genommen, soll der Produkthersteller die Pflichten des Anbieters erfüllen und sicherstellen, dass das eingebettete KI-System den Anforderungen entspricht.',
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // OBLIGATIONS
  // ─────────────────────────────────────────────────────────────────────
  obligations: {
    prohibited: {
      title: 'Verbotene KI-Praxis - Nutzung stoppen / Redesign erforderlich',
      summary:
        'Das KI-System scheint unter eine verbotene Praxis zu fallen. Es darf in dieser Form in der EU nicht in Verkehr gebracht, in Betrieb genommen oder verwendet werden.',
      requirements: [
        'Inverkehrbringen, Inbetriebnahme oder Nutzung des Systems für den verbotenen Zweck stoppen',
        'Vor weiterer Entwicklung, Bereitstellung oder Kundennutzung an Legal/Compliance eskalieren',
        'Verbotene Funktionalität entfernen oder neu gestalten, bevor das System erneut bewertet wird',
        'Bewertung der verbotenen Praxis und den Entscheidungsweg zur Abhilfe dokumentieren',
      ],
    },

    aiLiteracy: {
      title: 'KI-Kompetenz',
      summary:
        'Artikel 4 in der Fassung der Verordnung (EU) 2026/1744 verlangt Maßnahmen zur Förderung der KI-Kompetenz von Beschäftigten und anderen Personen, die im Namen der Organisation KI-Systeme betreiben oder nutzen; ein bestimmtes individuelles Kompetenzniveau muss nicht garantiert werden.',
      requirements: [
        'Ermittlung des KI-Kompetenzbedarfs des Personals, das am Betrieb des KI-Systems beteiligt ist',
        'KI-Kompetenzmaßnahmen bereitstellen, die der Organisationsrolle, dem Systemrisiko, technischen Wissen, Erfahrung, Aus- und Weiterbildung der Zielgruppe, dem Nutzungskontext und den betroffenen Personen angemessen sind; Schulung und/oder Leitlinien sachgerecht auswählen, statt einen einheitlichen Pflichtkurs vorauszusetzen',
        'Berücksichtigung des technischen Wissens, der Erfahrung, Aus- und Weiterbildung des Personals',
        'Berücksichtigung des Kontexts, in dem die KI-Systeme verwendet werden sollen',
        'Maßnahmen ergreifen, um die Entwicklung eines ausreichenden Maßes an KI-Kompetenz des Personals und anderer im Auftrag mit Betrieb oder Nutzung von KI-Systemen befasster Personen zu unterstützen; dokumentieren, dass die geänderte Vorschrift kein bestimmtes Niveau für jede einzelne Person garantiert verlangt',
        'Die gewählten KI-Kompetenzmaßnahmen, Schulungen und/oder Leitlinien in angemessenen internen Aufzeichnungen dokumentieren; Art. 4 verlangt weder eine Messung des KI-Wissens von Beschäftigten noch ein bestimmtes Zertifikat',
      ],
    },

    handover: {
      title: 'Anbieterpflichten (durch Veränderung)',
      summary:
        'Bei Hochrisiko-KI-Systemen können Inverkehrbringen unter eigenem Namen/eigener Marke, wesentliche Veränderung oder Zweckänderung mit Hochrisikofolge dazu führen, dass Anbieterpflichten auf Sie übergehen. Artikel 25 in der Fassung der Verordnung (EU) 2026/1744 ergänzt präzisere Kooperations-, Dokumentations-, Zugangs- und Vertragskontrollen.',
      requirements: [
        'Prüfen, ob eine Übergangskonstellation nach Art. 25(1) für ein Hochrisiko-KI-System vorliegt',
        'Bei einschlägigem Übergang alle relevanten Anbieterpflichten für das Hochrisiko-KI-System erfüllen',
        'Bei Rollenwechsel enge Kooperation, erforderliche Informationen, vernünftigerweise erwartbaren technischen Zugang und sonstige Unterstützung des ursprünglichen Anbieters einholen',
        'Technische Dokumentation einholen, die zur Bewertung der Anbieterpflichten nach Art. 16 ausreicht',
        'Vom ursprünglichen Anbieter mitgeteilte bekannte Beschränkungen und Fehlermodi dokumentieren',
        'Soweit relevant gezielten technischen Zugang für Tests und Validierung absichern',
        'Dokumentieren, ob der ursprüngliche Anbieter eindeutig festgelegt hat, dass das System nicht zu einem Hochrisiko-KI-System verändert werden darf, bevor die Ausnahme von Kooperation und Dokumentationsübergabe nach Art. 25(2) angewendet wird',
        'Bei Produktherstellern prüfen, ob Art. 25(3) den Produkthersteller als Anbieter des Hochrisiko-KI-Systems verantwortlich macht',
        'Wenn ein Dritter ein KI-System, Werkzeuge, Dienste, Komponenten oder Prozesse liefert, die in einem Hochrisiko-KI-System verwendet oder integriert werden, eine schriftliche Vereinbarung über notwendige Informationen, Fähigkeiten, technischen Zugang und Unterstützung nach dem allgemein anerkannten Stand der Technik schließen',
        'Gelieferte KI-Modelle in die schriftliche Vereinbarung nach Art. 25(4) einbeziehen',
        'Dokumentieren, ob die Ausnahme für freie/Open-Source-Komponenten greift; sie gilt nicht für KI-Modelle mit allgemeinem Verwendungszweck',
      ],
    },

    providerHighRisk: {
      title: 'Anbieterpflichten — Hochrisiko-KI-System',
      summary:
        'Umfassende Pflichten für Anbieter von Hochrisiko-KI-Systemen über den gesamten Lebenszyklus.',
      sections: [
        {
          title: 'Risikomanagementsystem',
          requirements: [
            'Einrichtung und Aufrechterhaltung eines Risikomanagementsystems über den gesamten Lebenszyklus des KI-Systems',
            'Identifikation und Analyse bekannter und vernünftigerweise vorhersehbarer Risiken',
            'Abschätzung und Bewertung der Risiken aus der bestimmungsgemäßen Verwendung und vernünftigerweise vorhersehbaren Fehlanwendung',
            'Erlass von Risikomanagementmaßnahmen und Bewertung der Restrisiken',
            'Testen des Systems zur Ermittlung der geeignetsten Risikomanagementmaßnahmen',
            'Berücksichtigen, ob das System angesichts seiner Zweckbestimmung wahrscheinlich nachteilige Auswirkungen auf Personen unter 18 Jahren oder gegebenenfalls andere schutzbedürftige Gruppen hat',
          ],
        },
        {
          title: 'Daten und Daten-Governance',
          requirements: [
            'Verwendung von Trainings-, Validierungs- und Testdatensätzen unter angemessener Daten-Governance',
            'Sicherstellen, dass die Datensätze relevant, hinreichend repräsentativ und soweit bestmöglich fehlerfrei und vollständig sind',
            'Berücksichtigung der Merkmale des geografischen, kontextuellen, verhaltensbezogenen oder funktionalen Umfelds',
            'Einsatz geeigneter statistischer Verfahren zur Erkennung und Minderung von Verzerrungen (Bias)',
            'Dokumentation von Datenherkunft, Erhebungsmethoden und Aufbereitungsschritten',
          ],
        },
        {
          title: 'Technische Dokumentation',
          requirements: [
            'Erstellung der technischen Dokumentation vor dem Inverkehrbringen des Systems',
            'Allgemeine Beschreibung des KI-Systems (Zweckbestimmung, Anbieter, Version)',
            'Beschreibung der Elemente des Entwicklungsprozesses (Design, Architektur, Algorithmen)',
            'Informationen zur Überwachung, Funktionsweise und Kontrolle des Systems',
            'Fortlaufende Aktualisierung der Dokumentation über den gesamten Lebenszyklus',
          ],
        },
        {
          title: 'Aufzeichnungs- und Protokollierungspflichten',
          requirements: [
            'Auslegung des Systems mit automatischer Protokollierungsfähigkeit zur Nachvollziehbarkeit',
            'Sicherstellen, dass die Protokollierung der Zweckbestimmung und dem Risikoniveau angemessen ist',
            'Bei Anhang-III-Nr.-1(a)-Systemen zur biometrischen Fernidentifizierung: Protokollierung des Zeitraums jeder Verwendung, der Referenzdatenbank für Eingabedatenprüfungen und der Eingabedaten',
            'Ermöglichung von Marktbeobachtung und Vorfallmeldungen',
            'Aufbewahrung der automatisch erzeugten Protokolle, soweit sie unter Kontrolle des Anbieters stehen',
          ],
        },
        {
          title: 'Transparenz und Information gegenüber Betreibern',
          requirements: [
            'Auslegung des Systems so, dass es für Betreiber hinreichend transparent ist, um den Output zu verstehen',
            'Bereitstellung einer Betriebsanleitung mit prägnanten, vollständigen, korrekten und klaren Informationen',
            'Angabe von Zweckbestimmung, Genauigkeits-, Robustheits- und Cybersicherheitsniveau',
            'Beschreibung aller bekannten oder vorhersehbaren Umstände, die die Leistung beeinflussen können',
            'Angaben zu Maßnahmen der menschlichen Aufsicht und zur Interpretation des Outputs',
          ],
        },
        {
          title: 'Menschliche Aufsicht',
          requirements: [
            'Auslegung des Systems so, dass eine wirksame Aufsicht durch natürliche Personen während der Nutzung möglich ist',
            'Befähigung der Personen, die Fähigkeiten und Grenzen des Systems angemessen zu verstehen',
            'Ermöglichung der Überwachung des Systembetriebs und der Erkennung von Anomalien/Fehlfunktionen',
            'Ermöglichung der Entscheidung, das System nicht zu nutzen, dessen Output zu übergehen oder rückgängig zu machen',
            'Ermöglichung des Eingreifens oder Anhaltens des Systems (Not-Aus)',
          ],
        },
        {
          title: 'Genauigkeit, Robustheit und Cybersicherheit',
          requirements: [
            'Erreichen eines angemessenen Niveaus an Genauigkeit, Robustheit und Cybersicherheit',
            'Angabe der Genauigkeitskennzahlen in der Betriebsanleitung',
            'Umsetzung von Maßnahmen zur Behandlung von Fehlern, Störungen oder Unstimmigkeiten',
            'Widerstandsfähigkeit gegen Versuche, Nutzung oder Leistung durch Ausnutzen von Schwachstellen zu verändern',
            'Umsetzung von Cybersicherheitsmaßnahmen, die den Umständen und Risiken angemessen sind',
          ],
        },
        {
          title: 'Lebenszykluspflichten des Anbieters',
          requirements: [
            'Sicherstellen, dass das Hochrisiko-KI-System die Anforderungen der Artikel 8 bis 15 erfüllt',
            'Einrichtung eines Qualitätsmanagementsystems',
            'Aktualisierung und Aufbewahrung der technischen Dokumentation für den vorgeschriebenen Zeitraum',
            'Aufbewahrung automatisch erzeugter Protokolle, soweit sie unter Kontrolle des Anbieters stehen',
            'Korrekturmaßnahmen ergreifen und relevante Akteure bei Nichtkonformität informieren',
            'Konformität nachweisen und mit zuständigen Behörden auf Anfrage zusammenarbeiten',
          ],
        },
        {
          title: 'Konformität, Erklärung, CE-Kennzeichnung und Registrierung',
          requirements: [
            'Vor Inverkehrbringen oder Inbetriebnahme die einschlägige Konformitätsbewertung durchführen',
            'EU-Konformitätserklärung erstellen und bereithalten',
            'CE-Kennzeichnung anbringen, soweit erforderlich',
            'Hochrisiko-KI-System vor Inverkehrbringen oder Inbetriebnahme in der EU-Datenbank registrieren, soweit erforderlich',
            'Einhaltung der einschlägigen Barrierefreiheitsanforderungen sicherstellen',
          ],
        },
        {
          title: 'Marktbeobachtung und schwerwiegende Vorfälle',
          requirements: [
            'Ein der Art und den Risiken des Hochrisiko-KI-Systems angemessenes Marktbeobachtungssystem einrichten und dokumentieren',
            'Schwerwiegende Vorfälle innerhalb der einschlägigen Fristen an die zuständigen Marktüberwachungsbehörden melden',
          ],
        },
      ],
    },

    deployerHighRisk: {
      title: 'Betreiberpflichten — Hochrisiko-KI-System',
      summary:
        'Betreiber von Hochrisiko-KI-Systemen müssen ordnungsgemäße Nutzung, Überwachung und Compliance sicherstellen.',
      requirements: [
        'Das KI-System entsprechend der Betriebsanleitung verwenden',
        'Menschliche Aufsicht an natürliche Personen mit Kompetenz, Ausbildung und Befugnis übertragen',
        'Sicherstellen, dass die Eingabedaten relevant und hinreichend repräsentativ sind',
        'Betrieb überwachen und schwerwiegende Vorfälle dem Anbieter/den Behörden melden',
        'Vom System automatisch erzeugte Protokolle mindestens 6 Monate aufbewahren',
        'Arbeitnehmer/Vertreter informieren, wenn Hochrisiko-KI am Arbeitsplatz eingesetzt wird',
        'Bei öffentlichen Behörden und einschlägigen Betreibern die Registrierung in der EU-Datenbank vor Nutzung prüfen',
        'Datenschutz-Folgenabschätzung durchführen, sofern nach DSGVO erforderlich',
        'Bei nachträglicher biometrischer Fernidentifizierung im Strafverfolgungskontext eine vorherige oder unverzügliche richterliche/behördliche Genehmigung einholen, soweit erforderlich',
        'Natürliche Personen informieren, wenn ein Anhang-III-Hochrisiko-KI-System Entscheidungen über sie trifft oder unterstützt',
        'Mit den zuständigen Behörden auf Anfrage zusammenarbeiten',
      ],
    },

    distributorHighRisk: {
      title: 'Händlerpflichten — Hochrisiko-KI-System',
      summary:
        'Händler müssen vor der Bereitstellung von Hochrisiko-KI-Systemen Konformitätskennzeichnung und Dokumentation überprüfen.',
      requirements: [
        'Prüfung der CE-Kennzeichnung und der beigefügten erforderlichen Dokumentation',
        'Prüfung, ob Anbieter und Einführer ihre Pflichten erfüllt haben',
        'Kein System bereitstellen, bei dem Zweifel an der Konformität bestehen',
        'Anbieter/Einführer und Marktüberwachungsbehörden über Nichtkonformitäten informieren',
        'Mit den zuständigen Behörden auf Anfrage zusammenarbeiten',
      ],
    },

    importerHighRisk: {
      title: 'Einführerpflichten — Hochrisiko-KI-System',
      summary:
        'Einführer müssen sicherstellen, dass drittstaatliche Anbieter die Konformitätsbewertung und Dokumentation abgeschlossen haben.',
      requirements: [
        'Prüfung, ob die Konformitätsbewertung durch den Anbieter durchgeführt wurde',
        'Prüfung, ob der Anbieter die technische Dokumentation erstellt hat',
        'Prüfung, ob das System die erforderliche CE-Kennzeichnung trägt',
        'Prüfung, ob der Anbieter einen Bevollmächtigten benannt hat',
        'Angabe Ihres Namens, eingetragenen Handelsnamens oder Ihrer Marke sowie Kontaktanschrift auf dem System',
        'Sicherstellen, dass Lagerungs-/Transportbedingungen die Konformität nicht gefährden',
        'Zertifikat, Betriebsanleitung und EU-Konformitätserklärung für 10 Jahre als Kopie aufbewahren',
        'Sicherstellen, dass die technische Dokumentation zuständigen Behörden auf begründetes Verlangen verfügbar gemacht werden kann',
      ],
    },

    productManufacturer: {
      title: 'Produktherstellerpflichten',
      summary:
        'Produkthersteller, die KI-Systeme integrieren, müssen Konformität mit geltendem Produktsicherheitsrecht gewährleisten.',
      requirements: [
        'Sicherstellen, dass das in das Produkt integrierte KI-System dem AI Act entspricht',
        'Einhaltung des anwendbaren Produktsicherheitsrechts und des AI Act, wenn das produktintegrierte KI-System unter Art. 6 oder Art. 25(3) fällt',
        'Sicherstellen, dass das KI-System die Sicherheit des Gesamtprodukts nicht beeinträchtigt',
        'Mit Marktüberwachungsbehörden auf Anfrage zusammenarbeiten',
      ],
    },

    authorisedRepresentative: {
      title: 'Pflichten des Bevollmächtigten: KI-Systeme',
      summary:
        'Ist das vertretene KI-System hochriskant, nimmt der Bevollmächtigte die Aufgaben seines Auftrags nach Art. 22 wahr und hält die erforderlichen Unterlagen für die Behörden bereit.',
      requirements: [
        'Prüfung, ob der Anbieter die Konformitätsbewertung durchgeführt hat',
        'Bereithalten der technischen Dokumentation und der Konformitätserklärung',
        'Zusammenarbeit mit den zuständigen Behörden und Vorlage der Dokumentation auf Anfrage',
        'Information des Anbieters über Beschwerden und Fragen der Nichtkonformität',
        'Beendigung des Mandats, wenn der Anbieter gegen seine Pflichten verstößt',
      ],
    },

    authorisedRepresentativeGpai: {
      title: 'Pflichten des Bevollmächtigten: KI-Modelle mit allgemeinem Verwendungszweck',
      summary:
        'Bevollmächtigte von Anbietern von KI-Modellen mit allgemeinem Verwendungszweck nehmen die Aufgaben ihres Auftrags nach Art. 54 gegenüber dem Büro für Künstliche Intelligenz und den zuständigen Behörden wahr. Der Artikel gilt nicht für Open-Source-Modelle, die die Voraussetzungen des Art. 54 Abs. 6 erfüllen und kein systemisches Risiko bergen.',
    },

    initialProviderCooperation: {
      title: 'Zusammenarbeit des ursprünglichen Anbieters nach Veränderung durch einen Dritten',
      summary:
        'Versieht ein Dritter ein Hochrisiko-KI-System mit seinem Namen, verändert er es wesentlich oder ändert er die Zweckbestimmung so, dass ein System hochriskant wird, gilt er als Anbieter des veränderten Systems. Als ursprünglicher Anbieter arbeiten Sie eng mit ihm zusammen, sofern Sie nicht eindeutig festgelegt haben, dass Ihr System nicht in ein Hochrisiko-KI-System umgewandelt werden darf.',
    },

    gpaiProvider: {
      title: 'Pflichten des Anbieters von GPAI-Modellen',
      summary:
        'Anbieter von KI-Modellen mit allgemeinem Verwendungszweck müssen technische Dokumentation, Richtlinien und Trainingszusammenfassungen bereitstellen. Für freie/Open-Source-GPAI-Modelle ohne systemisches Risiko können die Pflichten aus Art. 53(1)(a)-(b) nur entfallen, wenn die Voraussetzungen des Art. 53(2) erfüllt sind. Für Modelle, die vor dem 2. August 2025 in Verkehr gebracht wurden, gilt eine Frist bis 2. August 2027 (Art. 111(3)).',
      requirements: [
        'Erstellung und fortlaufende Aktualisierung der technischen Dokumentation des Modells',
        'Erstellung und fortlaufende Aktualisierung der Dokumentation für nachgelagerte Anbieter',
        'Einrichtung einer Strategie zur Einhaltung des EU-Urheberrechts',
        'Erstellung und öffentliche Bereitstellung einer hinreichend detaillierten Zusammenfassung der Trainingsinhalte',
        'Das Kommissionstemplate zur Zusammenfassung der Trainingsinhalte mit Identität und Kontaktdaten des Anbieters sowie gegebenenfalls des Bevollmächtigten, Modell- und Versionskennungen, Abhängigkeiten, Daten des Inverkehrbringens in der Union sowie Modalitäten, breiten Größenbändern der Trainingsdaten, Inhaltsarten, letzten Erhebungsdaten, Sprachen und weiteren allgemeinen Merkmalen vollständig ausfüllen',
        'Das Trainingsdaten-Quelleninventar mit den wichtigsten Datensätzen, einschließlich öffentlicher, lizenzierter und sonstiger privater Datensätze, Identität, Zweck und Verhalten der Crawler, Erhebungszeitraum, umfassender Beschreibung des Web-Scrapings und der Online-Quellen samt relevanten gescrapten Domains sowie Nutzer-, synthetischen, Modelldestillations- und sonstigen Datenquellen vollständig ausfüllen',
        'Maßnahmen der Trainingsdatenverarbeitung zur Erkennung und Beachtung von Rechtevorbehalten beim Text- und Data-Mining (TDM) sowie zur Vermeidung oder Entfernung rechtswidriger Inhalte nach Unionsrecht dokumentieren',
        'Die richtige, umfassende und nach Treu und Glauben erstellte Zusammenfassung spätestens beim Inverkehrbringen in der Union auf der offiziellen Website des Anbieters und über alle öffentlichen Vertriebskanäle öffentlich bereitstellen; Versionen und Aktualisierungslinks erhalten; bei zusätzlichen Trainingsdaten alle sechs Monate oder bei einer vorher eintretenden wesentlichen Änderung früher aktualisieren; geänderte Modelle und Modellversionen abdecken; und bei vor dem 2. August 2025 in Verkehr gebrachten Modellen bis 2. August 2027 veröffentlichen sowie nicht verfügbare Informationen oder unverhältnismäßigen Beschaffungsaufwand klar begründen',
        'Zusammenarbeit mit dem KI-Büro und den zuständigen nationalen Behörden',
      ],
    },

    gpaiProviderOpenSourceNonSystemic: {
      title: 'Open-Source-GPAI ohne systemisches Risiko — Anbieterpflichten',
      summary:
        'Freie/Open-Source-GPAI-Modelle ohne systemisches Risiko sind nur dann von den Dokumentationspflichten nach Art. 53(1)(a)-(b) ausgenommen, wenn Lizenz- und Parametertransparenzbedingungen erfüllt sind; Urheberrechtsstrategie, Trainingsdaten-Zusammenfassung und Zusammenarbeitspflichten bleiben relevant. Für Modelle, die vor dem 2. August 2025 in Verkehr gebracht wurden, gilt eine Frist bis 2. August 2027 (Art. 111(3)).',
      requirements: [
        'Prüfen, ob das Modell unter einer freien/Open-Source-Lizenz mit Zugang, Nutzung, Änderung und Weitergabe veröffentlicht wird',
        'Prüfen, ob Parameter, Gewichte, Architektur und Nutzungsinformationen öffentlich verfügbar sind, bevor die Dokumentationsausnahme genutzt wird',
        'Einrichtung einer Strategie zur Einhaltung des EU-Urheberrechts',
        'Erstellung und öffentliche Bereitstellung einer hinreichend detaillierten Zusammenfassung der Trainingsinhalte',
        'Das Kommissionstemplate zur Zusammenfassung der Trainingsinhalte mit Identität und Kontaktdaten des Anbieters sowie gegebenenfalls des Bevollmächtigten, Modell- und Versionskennungen, Abhängigkeiten, Daten des Inverkehrbringens in der Union sowie Modalitäten, breiten Größenbändern der Trainingsdaten, Inhaltsarten, letzten Erhebungsdaten, Sprachen und weiteren allgemeinen Merkmalen vollständig ausfüllen',
        'Das Trainingsdaten-Quelleninventar mit den wichtigsten Datensätzen, einschließlich öffentlicher, lizenzierter und sonstiger privater Datensätze, Identität, Zweck und Verhalten der Crawler, Erhebungszeitraum, umfassender Beschreibung des Web-Scrapings und der Online-Quellen samt relevanten gescrapten Domains sowie Nutzer-, synthetischen, Modelldestillations- und sonstigen Datenquellen vollständig ausfüllen',
        'Maßnahmen der Trainingsdatenverarbeitung zur Erkennung und Beachtung von Rechtevorbehalten beim Text- und Data-Mining (TDM) sowie zur Vermeidung oder Entfernung rechtswidriger Inhalte nach Unionsrecht dokumentieren',
        'Die richtige, umfassende und nach Treu und Glauben erstellte Zusammenfassung spätestens beim Inverkehrbringen in der Union auf der offiziellen Website des Anbieters und über alle öffentlichen Vertriebskanäle öffentlich bereitstellen; Versionen und Aktualisierungslinks erhalten; bei zusätzlichen Trainingsdaten alle sechs Monate oder bei einer vorher eintretenden wesentlichen Änderung früher aktualisieren; geänderte Modelle und Modellversionen abdecken; und bei vor dem 2. August 2025 in Verkehr gebrachten Modellen bis 2. August 2027 veröffentlichen sowie nicht verfügbare Informationen oder unverhältnismäßigen Beschaffungsaufwand klar begründen',
        'Zusammenarbeit mit dem KI-Büro und den zuständigen nationalen Behörden',
        'Nutzung genehmigter Verhaltenskodizes oder anderer geeigneter Mittel zum Nachweis der Einhaltung, soweit verfügbar',
      ],
    },

    gpaiSystemicRisk: {
      title: 'GPAI-Modell mit systemischem Risiko — Zusätzliche Pflichten',
      summary:
        'Anbieter von GPAI-Modellen mit systemischem Risiko müssen die Kommission unterrichten, das Modell bewerten und testen und zusätzliche Schutzmaßnahmen vorsehen. Für Modelle, die vor dem 2. August 2025 in Verkehr gebracht wurden, gilt eine Frist bis 2. August 2027 (Art. 111(3)).',
      requirements: [
        'Die Kommission unverzüglich, spätestens innerhalb von zwei Wochen unterrichten, sobald das Modell Fähigkeiten mit hoher Wirkkraft nach Art. 51(1)(a) hat oder bekannt wird, dass es sie haben wird',
        'Durchführung einer Modellbewertung einschließlich adversarieller Tests',
        'Bewertung und Minderung möglicher systemischer Risiken',
        'Nachverfolgung, Dokumentation und Meldung schwerwiegender Vorfälle an das KI-Büro',
        'Sicherstellung eines angemessenen Niveaus an Cybersicherheit',
        'Nutzung genehmigter Verhaltenskodizes oder anderer geeigneter Mittel zum Nachweis der Einhaltung, soweit verfügbar',
      ],
    },

    specialCategoryBiasSafeguardsCurrent: {
      title: 'Hochrisiko-Anbieter — Schutzmaßnahmen für besondere Datenkategorien',
      summary:
        'Der frühere Art. 10(5)-Pfad für Anbieter von Hochrisiko-KI-Systemen wurde durch die Verordnung (EU) 2026/1744 in Art. 4a(1) verlagert. Die historischen Kontrollen bleiben ausschließlich als nachvollziehbare Altbestätigung erhalten.',
      requirements: [
        'Bestätigen, dass die Organisation Anbieter eines Hochrisiko-KI-Systems ist und die Verarbeitung auf Bias-Erkennung und -Korrektur nach Art. 10(2)(f) und (g) begrenzt ist',
        'Strikte Erforderlichkeit nachweisen und belegen, dass Bias-Erkennung und -Korrektur nicht wirksam mit anderen Daten einschließlich synthetischer oder anonymisierter Daten erreicht werden können',
        'Technische Wiederverwendungsbeschränkungen sowie modernste Sicherheits- und datenschutzwahrende Maßnahmen einschließlich Pseudonymisierung anwenden',
        'Strenge Zugriffskontrollen, Zugriffsdokumentation und Vertraulichkeitspflichten einrichten, sodass nur befugte Personen zugreifen können',
        'Übermittlung, Weitergabe oder sonstigen Zugriff durch Dritte verhindern',
        'Daten löschen, sobald der Bias korrigiert ist oder die einschlägige Aufbewahrungsfrist endet, je nachdem, was zuerst eintritt',
        'Im einschlägigen Verzeichnis der Verarbeitungstätigkeiten begründen, warum die Verarbeitung strikt erforderlich war und andere Daten das Ziel nicht erreichen konnten',
        'Die separate Rechtsgrundlagen- und Compliance-Prüfung nach DSGVO, EUDPR oder LED dokumentieren; Art. 10(5) verdrängt das anwendbare Datenschutzrecht der Union nicht',
      ],
    },

    specialCategoryBiasSafeguards: {
      title: 'Besondere Datenkategorien zur Bias-Erkennung und -Korrektur — Schutzmaßnahmen',
      summary:
        'Artikel 4a in der Fassung der Verordnung (EU) 2026/1744 schafft eine eng begrenzte Rechtsgrundlage für die ausnahmsweise Verarbeitung besonderer Kategorien personenbezogener Daten zur Bias-Erkennung und -Korrektur. Er begründet für die von Art. 4a(2) erfassten Anbieter oder Betreiber keine Pflicht zur Bias-Erkennung oder -Korrektur.',
      requirements: [
        'Feststellen, ob die Organisation als Anbieter eines Hochrisiko-KI-Systems nach Art. 4a(1) oder als Anbieter/Betreiber im optionalen Art.-4a(2)-Pfad handelt',
        'Nachweisen, dass die Verarbeitung besonderer Datenkategorien zur Bias-Erkennung und -Korrektur strikt erforderlich ist und nicht wirksam mit anderen Daten einschließlich synthetischer oder anonymisierter Daten erreicht werden kann',
        'Technische Wiederverwendungsbeschränkungen sowie modernste Sicherheits- und datenschutzwahrende Maßnahmen einschließlich Pseudonymisierung anwenden',
        'Strenge Zugriffskontrollen, Zugriffsdokumentation und Vertraulichkeitspflichten einrichten, sodass nur befugte Personen zugreifen können',
        'Übermittlung, Weitergabe oder sonstigen Zugriff durch Dritte verhindern',
        'Daten löschen, sobald der Bias korrigiert ist oder die einschlägige Aufbewahrungsfrist endet, je nachdem, was zuerst eintritt',
        'Im einschlägigen Verzeichnis der Verarbeitungstätigkeiten begründen, warum die Verarbeitung strikt erforderlich war und andere Daten das Ziel nicht erreichen konnten',
        'Für Art. 4a(2) wahrscheinliche Auswirkungen auf Gesundheit, Sicherheit, Grundrechte oder verbotene Diskriminierung dokumentieren und festhalten, dass die Vorschrift keine Pflicht zur Bias-Erkennung oder -Korrektur begründet',
      ],
    },

    nciiCsamFutureProhibitionReview: {
      title: 'NCII-/CSAM-Erzeugung — Prüfung der Verbote',
      summary:
        'Die Verordnung (EU) 2026/1744 ergänzt Verbote zu nicht einvernehmlichen intimen Darstellungen (NCII) und Darstellungen sexuellen Kindesmissbrauchs (CSAM), die seit 2. Dezember 2026 gelten. Dokumentieren Sie, welche Tatsachen beim Inverkehrbringen, bei der Inbetriebnahme oder bei der Verwendung diese Verbote auslösen oder ausschließen.',
      requirements: [
        'Tatsachen zum Inverkehrbringen oder zur Inbetriebnahme (Zweckbestimmung oder vernünftigerweise vorhersehbares und reproduzierbares Ergebnis) von Tatsachen zur Verwendung durch den Betreiber (gezielte Nutzung für die verbotene Erzeugung oder Manipulation) trennen',
        'Bei NCII dokumentieren, ob die identifizierbare Person frei, spezifisch, informiert, eindeutig und ausdrücklich in die Erzeugung oder Manipulation eingewilligt hat',
        'Bei CSAM die Einordnung als Material oder Darstellung nach Richtlinie 2011/93/EU sowie eine mögliche nationale „ohne Recht“-Ausnahme dokumentieren',
        'Für Anbieter Zweckbestimmung, Design, Training, Architektur, Fähigkeiten und nutzerseitige Funktionen mit Relevanz für vorhersehbaren und reproduzierbaren Missbrauch dokumentieren',
        'Für Anbieter angemessene technische Sicherheitsmaßnahmen und sonstige Schutzvorkehrungen nachweisen, die beobachteten oder gemeldeten Missbrauch zuverlässig verhindern und korrigieren',
        'Für Betreiber dokumentieren, ob das System gezielt zur Erzeugung oder Manipulation des einschlägigen Materials oder der einschlägigen Darstellung verwendet wird',
        'Bei NCII-Manipulation die enge Ausnahme nach Art. 5(1b) für Änderungen prüfen, die weder die Exposition erhöhen noch die Art der dargestellten sexuellen Handlung verändern',
        'Verbotsentscheidung anhand der zusätzlichen Verbote nach Art. 5 überprüfen, die seit dem 2. Dezember 2026 gelten',
      ],
    },

    sectoralEquivalenceReview: {
      title: 'Anhang I Abschnitt A — Prüfung sektorrechtlicher Gleichwertigkeit',
      summary:
        'Die Verordnung (EU) 2026/1744 ermöglicht delegierte Rechtsakte, die bestimmte AI-Act-Pflichten für benannte Systeme aus Anhang I Abschnitt A begrenzen, wenn das Sektorrecht gleichwertigen oder höheren Schutz bietet. Ohne einen konkretisierenden delegierten Rechtsakt darf keine Begrenzung oder Ausnahme angenommen werden.',
      requirements: [
        'Konkretes Produktrecht aus Anhang I Abschnitt A und das betroffene KI-System oder Produkt identifizieren',
        'Potenziell überlappende Pflichten aus den Art. 9 bis 15 und 17 bis 25 den sektorrechtlichen Anforderungen zuordnen',
        'Keine AI-Act-Pflicht begrenzen, solange ein delegierter Rechtsakt der Kommission System, Pflicht, Voraussetzungen und Umfang nicht ausdrücklich bestimmt',
        'Nachweisen, dass die sektorrechtliche Anforderung gleichwertigen oder höheren Schutz bietet und die Begrenzung das AI-Act-Schutzniveau insgesamt nicht verringert',
      ],
    },

    craArticle15Presumption: {
      title: 'Cyber Resilience Act — Konformitätsvermutung für Art. 15',
      summary:
        'Für Hochrisiko-KI-Systeme im Anwendungsbereich des Cyber Resilience Act bestimmt die Verordnung (EU) 2026/1744: Bei Erfüllung der Voraussetzungen des CRA Art. 12(1) gilt die Vermutung nur für jene Cybersicherheitsanforderungen des AI Act Art. 15, die von der CRA-EU-Konformitätserklärung erfasst sind.',
      requirements: [
        'Bestätigen, dass das bewertete Hochrisiko-KI-System in den Anwendungsbereich der Verordnung (EU) 2024/2847 fällt',
        'Nachweise zur Erfüllung sämtlicher Voraussetzungen des CRA Art. 12(1) prüfen und aufbewahren',
        'Die CRA-EU-Konformitätserklärung oder ihre einschlägigen Teile den konkreten Cybersicherheitsanforderungen des AI Act Art. 15 zuordnen',
        'Konformitätsvermutung auf die erfassten Anforderungen des Art. 15 begrenzen; CRA-Konformität nicht als Ausnahme von anderen AI-Act-Pflichten behandeln',
      ],
    },

    smeProportionality: {
      title: 'KMU-Verhältnismäßigkeit und Unterstützung',
      summary:
        'Der geltende AI Act sieht für KMU vereinfachte Dokumentation, Unterstützung, Reallaborzugang, Kommunikation und Schutzvorkehrungen bei Sanktionen vor. Der KMU-Status verringert keine materiellen Sicherheits-, Grundrechts- oder sonstigen Compliance-Anforderungen.',
      requirements: [
        'KMU-Status nach Empfehlung 2003/361/EG dokumentieren und die zugrunde liegenden Unternehmensdaten aufbewahren',
        'Das vereinfachte Formular der Kommission für die technische Dokumentation nach Anhang IV verwenden, sobald verfügbar und anwendbar',
        'Nutzung von KMU-spezifischer Orientierung, Kommunikationskanälen, Schulungen, Reallaborzugang oder ermäßigten Teilnahmegebühren dokumentieren',
        'Umsetzung des Qualitätsmanagementsystems verhältnismäßig zur Organisationsgröße skalieren, ohne das erforderliche Schutz- oder Compliance-Niveau zu senken',
        'Für Sanktionsrisiken die KMU-Obergrenzenregel anwenden und den Vergleich von Prozentsatz und Festbetrag dokumentieren',
      ],
    },

    smcProportionality: {
      title: 'Verhältnismäßigkeit und Unterstützung für kleine Midcap-Unternehmen (SMC)',
      summary:
        'Die Verordnung (EU) 2026/1744 erweitert ausgewählte Verhältnismäßigkeits-, vereinfachte Dokumentations-, Unterstützungs- und Sanktionsschutzmaßnahmen auf kleine Midcap-Unternehmen nach Empfehlung (EU) 2025/1099. Die Einstufung senkt nicht das erforderliche Schutzniveau.',
      requirements: [
        'SMC-Einstufung nach Empfehlung (EU) 2025/1099 anhand der einschlägigen Unternehmensdaten dokumentieren',
        'Das vereinfachte Formular der Kommission für die technische Dokumentation nach Anhang IV verwenden, sobald verfügbar und wenn die Organisation diesen Pfad wählt',
        'Umsetzung des Qualitätsmanagements verhältnismäßig zur Organisationsgröße skalieren, ohne die erforderliche Strenge oder das Schutzniveau zu senken',
        'Nutzung SMC-spezifischer Unterstützung dokumentieren, soweit einschlägig, etwa vereinfachte technische Dokumentation, vorrangiger Zugang zum KI-Reallabor auf Unionsebene und Orientierungshilfen',
        'Für Sanktionsrisiken dokumentieren, dass die seit 27. Juli 2026 geltende SMC-Regel für Geldbußen nach Art. 99(4) und (5) den niedrigeren Prozentsatz oder Festbetrag verwendet',
      ],
    },

    significantDesignChangeReview: {
      title: 'Bestands-Hochrisiko-System — Prüfung erheblicher Designänderungen',
      summary:
        'Die Verordnung (EU) 2026/1744 präzisiert die Übergangsregel für Bestandssysteme anhand des Typs und Modells, das erstmals vor dem einschlägigen Kapitel-III-Termin in Verkehr gebracht oder in Betrieb genommen wurde. Erhebliche Designänderungen ab diesem Termin lösen die vollständige Compliance aus; für Behörden-Systeme bleibt der 2. August 2030 als Auffangtermin bestehen.',
      requirements: [
        'Typ-/Modellkennung und Datum dokumentieren, an dem die erste Einheit in der Union in Verkehr gebracht oder in Betrieb genommen wurde',
        'Zum einschlägigen Kapitel-III-Termin einen Design-Basisstand festhalten und aufbewahren',
        'Jede Änderung nach dem Basisstand auf Erheblichkeit prüfen und die Designänderungsentscheidung dokumentieren',
        'Bei erheblicher Designänderung vollständige Hochrisiko-Compliance einschließlich des einschlägigen Konformitätsbewertungspfads auslösen',
        'Für zur Nutzung durch Behörden bestimmte Hochrisiko-Systeme den separaten Auffangtermin 2. August 2030 berücksichtigen',
      ],
    },

    nationalAuthorityRouting: {
      title: 'Routing zu den zuständigen nationalen Behörden',
      summary:
        'Nach dem geltenden AI Act benennen die Mitgliedstaaten zuständige Behörden; die Marktüberwachungszuständigkeit folgt Art. 74 einschließlich sektorspezifischer Produktrechtszuordnungen. Die in Art. 77 genannten Grundrechtebehörden erhalten AI-Act-Unterlagen über die Marktüberwachungsbehörde und können bei unzureichenden Unterlagen eine technische Prüfung über diese Behörde veranlassen.',
      requirements: [
        'Für jeden einschlägigen Mitgliedstaat die benannte notifizierende Behörde und Marktüberwachungsbehörde identifizieren',
        'Zuständige Marktüberwachungsbehörde einschließlich einschlägiger sektorspezifischer Zuordnung für Produktsicherheit, Finanzdienstleistungen oder Datenschutz bestimmen',
        'Einschlägige Grundrechtebehörde sowie einen kontrollierten Prozess dokumentieren, um Unterlagenanforderungen der Marktüberwachungsbehörde für diese Behörde zu beantworten und an technischen Prüfungen mitzuwirken, die die Marktüberwachungsbehörde organisiert',
        'Aktuelle Behördenkontakte, Eskalationsverantwortung und Kooperationsnachweise aufbewahren',
      ],
    },

    authorityRouting: {
      title: 'Zuständige Behörden und Routing zum KI-Büro',
      summary:
        'Die Verordnung (EU) 2026/1744 erweitert und präzisiert die ausschließliche Aufsicht des KI-Büros für bestimmte Systeme auf Basis eines GPAI-Modells desselben Anbieters sowie VLOP-/VLOSE-Systeme; ausdrücklich genannte Ausnahmen und nationale Behördenwege bleiben bestehen.',
      requirements: [
        'Dokumentieren, ob das KI-System auf einem GPAI-Modell desselben Anbieters oder eines Anbieters desselben Unternehmens beruht',
        'Dokumentieren, ob das System eine benannte sehr große Online-Plattform oder sehr große Online-Suchmaschine bildet oder darin integriert ist',
        'Ausnahmen für Anhang I, Anhang III Nr. 2 sowie bestimmte Strafverfolgungs-, Grenz-, Finanz- und Rechtspflegefälle vor dem Routing zum KI-Büro prüfen',
        'Bei Betreibern prüfen, ob der Betreiber zugleich Anbieter ist oder demselben Unternehmen angehört, bevor ausschließliche Zuständigkeit des KI-Büros angenommen wird',
        'Meldung schwerwiegender Vorfälle einschlägiger Hochrisiko-Anbieter an das KI-Büro routen und die Übergabe an nationale Marktüberwachung dokumentieren',
        'Zuständige nationale Marktüberwachungs- und Grundrechtebehörden für Fälle außerhalb der ausschließlichen KI-Büro-Zuständigkeit erfassen',
        'Verantwortliche Stelle für Untersuchungsantworten, Auskunftsersuchen, Inspektionen, Zusagen und Abhilfebeschlüsse im Durchsetzungsverfahren des KI-Büros benennen',
      ],
    },

    annexISectionBLimited: {
      title: 'Anhang I Abschnitt B — Begrenzter AI-Act-Anwendungsumfang',
      summary:
        'Für Hochrisiko-KI-Systeme nach Art. 6(1), die mit Produkten aus Anhang I Abschnitt B verbunden sind, gelten nach Art. 2(2) nur die dort genannten AI-Act-Bestimmungen; das sektorspezifische Produktrecht bleibt maßgeblich.',
      requirements: [
        'Einschlägiges Sektorrecht aus Anhang I Abschnitt B und die Drittstellen-Konformitätsbewertung bestätigen',
        'Chapter-III-Hochrisikopflichten nur als rechtsprüfungsabhängig behandeln, sofern kein weiterer Hochrisiko-Pfad greift',
        'Produktspezifische Rechtsgrundlage und verbleibende AI-Act-Bestimmungen dokumentieren',
      ],
    },

    transparencyNaturalPersons: {
      title: 'Transparenz — Interaktion mit natürlichen Personen',
      summary:
        'KI-Systeme, die mit natürlichen Personen interagieren, müssen offenlegen, dass es sich um ein KI-System handelt.',
      requirements: [
        'Sofern weder die Ausnahme wegen objektiver Offensichtlichkeit noch die Strafverfolgungsausnahme greift, natürliche Personen darüber informieren, dass sie mit einem KI-System interagieren; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Soweit die Informationspflicht nach Art. 50 Abs. 1 greift, die Information klar und unterscheidbar bereitstellen; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Soweit die Informationspflicht nach Art. 50 Abs. 1 greift, die Information spätestens bei der ersten Interaktion oder Exposition bereitstellen; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Vor Berufung auf die Strafverfolgungsausnahme jeden konkret erfassten Einsatz identifizieren und dessen spezifische gesetzliche Ermächtigung, Straftatzweck, Garantien sowie das Fehlen einer öffentlichen Straftatenmeldefunktion dokumentieren; für jeden anderen Einsatz oder Zweck bleibt die Informationspflicht bestehen',
        'Den Anwendungsbereichstest der finalen Kommissionsleitlinien dokumentieren: KI-Systemeigenschaft; vorgesehene Nutzung und Fähigkeit zu einem echten bidirektionalen Austausch, der auch aus einem einzelnen Prompt-und-Antwort-Wechsel bestehen kann; ob der KI-Output selbst die natürliche Person unmittelbar erreicht; und tatsächliche Interaktion mit natürlichen Personen; nur tatsächlich vermittelte Human-Agent-Unterstützung ausschließen, nicht bloß mögliche menschliche Intervention, und bei gemischten Diensten direkte KI-Outputs erfassen, sofern sie nicht sachgerecht menschlich geprüft und vom menschlichen Hauptinterlokutor versandt wurden; Ausschluss reiner Hintergrund- oder M2M-Verarbeitung begründen',
        'Soweit die Informationspflicht nach Art. 50 Abs. 1 greift, für einen KI-Agenten, der im Namen einer anderen Person handelt, seine künstliche Natur und die vertretene Person bei direkten Interaktionen mit natürlichen Personen offenlegen; kann der Anbieter solche Interaktionen vor Inverkehrbringen oder Inbetriebnahme nicht zuverlässig bestimmen, auf Architekturebene einen Offenlegungsauslöser für jede Situation vorsehen, in der eine natürliche Person vernünftigerweise beteiligt sein kann; gegenüber der anweisenden Person an wesentlichen Schritten und bei jeder neuen Interaktion offenlegen; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Soweit die Informationspflicht nach Art. 50 Abs. 1 greift, eine kontextbezogene Offenlegung entwerfen und validieren, die über den gesamten Systemlebenszyklus wirksam und konsistent bleibt; nicht allein auf AGB, URLs, Dokumentation, maschinenlesbare Metadaten, mehrdeutige oder allgemeine Hinweise oder technische Beschreibungen vertrauen; die Offenlegung für Kinder und andere vulnerable oder vorhersehbare Zielgruppen anpassen, in risikoreicheren oder länger andauernden Kontexten wiederholen und auslösen, wenn eine Person nach dem künstlichen Ursprung fragt oder darüber erkennbar verwirrt ist; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Vor Berufung auf objektive Offensichtlichkeit bewerten und nachweisen, dass ein durchschnittliches Mitglied der beabsichtigten und vernünftigerweise vorhersehbaren Zielgruppe nahezu keinen Zweifel an der künstlichen Natur der direkten Interaktion hätte; Zusammensetzung und KI-Kompetenz der Zielgruppe sowie vulnerable Gruppen gemeinsam mit Oberfläche, Stimme, Verkörperung, Formulierung, Umständen und Nutzungskontext berücksichtigen',
      ],
    },

    transparencySyntheticContent: {
      title: 'Transparenz — Synthetische Inhalte',
      summary:
        'Anbieter von KI-Systemen, einschließlich GPAI-basierter Systeme, die synthetische Audio-, Bild-, Video- oder Textinhalte erzeugen, müssen Outputs in maschinenlesbarem Format kennzeichnen, sofern keine gesetzliche Ausnahme greift. Der endgültige EU-Verhaltenskodex zur Kennzeichnung ist freiwillig und begründet auch nach einer Angemessenheitsbewertung der Kommission keine Konformitätsvermutung.',
      requirements: [
        'Soweit keine dokumentierte Bereichsausnahme, gesetzliche Ausnahme oder anwendbare Behandlung nach den finalen Leitlinien den Verzicht erlaubt, KI-erzeugten oder -manipulierten Output in maschinenlesbarem Format kennzeichnen; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Soweit die Kennzeichnungs- und Erkennungspflicht nach Art. 50 Abs. 2 greift, prüfen, dass Output als künstlich erzeugt oder manipuliert erkennbar ist; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Soweit die Kennzeichnungs- und Erkennungspflicht nach Art. 50 Abs. 2 greift, sicherstellen, dass technische Lösungen wirksam, interoperabel, robust und zuverlässig sind; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Soweit die Kennzeichnungs- und Erkennungspflicht nach Art. 50 Abs. 2 greift, Merkmale und Grenzen jeder erfassten Inhaltsart berücksichtigen; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Vor Verzicht auf Kennzeichnung oder Erkennung jeden Output einzeln prüfen: Standardbearbeitung darf nur die Vorbereitung bestehender Inhalte unterstützen, keinen neuen Inhalt erzeugen und Substanz, Bedeutung, Stil oder Absicht nicht wesentlich ändern; die Feststellung einer nicht wesentlichen Änderung erfordert eine einzelfallbezogene Prüfung von Format, Medium, Stil, Bedeutung und Absicht; ein System mit gemischten Verwendungen ist nur für die jeweils qualifizierenden Outputs ausgenommen; eine Strafverfolgungsausnahme erfordert ein konkretes Output-Inventar, eine spezifische unions- oder nationalrechtliche Ermächtigung zur Aufdeckung, Verhütung, Ermittlung oder Verfolgung von Straftaten, Zweckbindung und anwendbare Garantien, während jeder andere Output oder Zweck pflichtig bleibt',
        'Wurde das KI-System vor dem 2. August 2026 in Verkehr gebracht, die maschinenlesbare Kennzeichnungspflicht nach Artikel 50 Absatz 2 bis zum 2. Dezember 2026 erfüllen und das Datum des erstmaligen Inverkehrbringens dokumentieren',
        'Dokumentieren, ob der Anbieter Abschnitt 1 des EU-Transparenzkodex befolgt oder unterzeichnet hat, und die Fassung aufbewahren; der 27. Juli 2026 um 18:00 Uhr CEST ist nur der freiwillige Stichtag für die erste Signatärsliste, eine Unterzeichnung bleibt danach möglich',
        'Soweit für einen Output nach Art. 50 Abs. 2 Informationen gemäß Art. 50 Abs. 5 erforderlich sind, das menschenlesbare Erkennungsergebnis in dem Moment klar, unterscheidbar und barrierefrei bereitstellen, in dem eine exponierte Person den Ursprung des Outputs prüfen möchte; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Outputfamilien inventarisieren und die Anwendungsbereichsanalyse der finalen Kommissionsleitlinien dokumentieren, einschließlich gemischter menschlicher und KI-erzeugter oder -manipulierter Inhalte; multimodaler Inhalte; 3D-Audio, -Bilder und -Videos; VR, AR und MR; digitaler Zwillinge; sowie für Menschen wahrnehmbarer Inhaltsoutputs von KI-Agenten, wobei gegebenenfalls Audio- und Videokomponenten zu kennzeichnen sind; getrennt einfache Datenverarbeitung, bloße Reproduktion oder Anordnung, unveränderte Beobachtungen oder Übertragungen, nicht wahrnehmbare Inhalte, kurze Folgen von Zahlen, Symbolen oder Buchstaben, Quellcode, ausschließliche M2M-Outputs, nicht finale Closed-Loop-Outputs, Punktwolken oder 3D-Meshes und nicht wahrnehmbare Agentenaktionen prüfen',
        'Vor Berufung auf die enge B2B- oder Industriebehandlung der finalen Kommissionsleitlinien kumulativ belegen, dass der Output streng technisch ist, nur von einer begrenzten vorab bestimmten Zahl natürlicher Personen in beruflicher Funktion innerhalb der Organisationen des Anbieters und Betreibers wahrgenommen und verarbeitet werden soll, weder zum Teilen außerhalb des Unternehmens bestimmt noch für externe Personen nutzbar ist und durch geeignete Schutzmaßnahmen gegen vernünftigerweise vorhersehbaren Missbrauch geschützt wird',
        'Bei Echtzeit-Outputs dokumentieren, dass der Inhalt flüchtig ist, sofort konsumiert und weder aufgezeichnet, gespeichert noch weiterverbreitet wird; zusätzlich begründen, weshalb eine Kennzeichnung technisch nicht machbar ist und wie exponierte Personen durch einen In-Experience- oder Sitzungshinweis darüber informiert werden, dass der Inhalt KI-erzeugt oder -manipuliert ist, bevor die in den finalen Kommissionsleitlinien beschriebene Behandlung herangezogen wird',
        'Bei Berufung auf die fehlende rückwirkende Kennzeichnungspflicht für einen vor dem 2. August 2026 nach Art. 50 Abs. 2 erzeugten oder manipulierten Output verlässliche zeitnahe Nachweise zum Erzeugungs- oder Manipulationsdatum und das betroffene Output-Inventar getrennt vom Inverkehrbringungsdatum des Systems aufbewahren',
        'Soweit die Pflicht nach Art. 50 Abs. 2 oder 5 greift und der Anbieter Abschnitt 1 des Transparenzkodex nicht befolgt, eine Gap-Analyse zu den einschlägigen Kodexmaßnahmen und die alternativen angemessenen Mittel zum Konformitätsnachweis dokumentieren; andernfalls auf die dokumentierte Nichtanwendbarkeitsgrundlage verweisen',
        'Soweit die Kennzeichnungs- und Erkennungspflicht nach Art. 50 Abs. 2 greift, für jede Kennzeichnungslösung einen korrespondierenden Erkennungsweg bereitstellen, der potenziell exponierten Personen zugänglich ist und ein menschenlesbares Ergebnis zur KI-Erzeugung oder -Manipulation liefert; Abhängigkeiten von vorgeschalteten oder dritten Kennzeichnungs- und Erkennungslösungen validieren, wobei die Anbieter-Verantwortung bestehen bleibt; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Soweit die Kennzeichnungs- und Erkennungspflicht nach Art. 50 Abs. 2 greift, dokumentieren, dass die kombinierte Lösung für jede erfasste Modalität objektiv technisch machbar ist, unabhängig von Ressourcen oder Fähigkeiten des einzelnen Anbieters; inhaltsspezifische Grenzen und Implementierungskosten getrennt und verhältnismäßig bewerten, die Lösung am allgemein anerkannten Stand der Technik und einschlägigen Normen ausrichten sowie bei technischer Weiterentwicklung rechtzeitig und verhältnismäßig prüfen und anpassen; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Vor Einsatz einer weniger robusten Metadatenkennzeichnung für ein in ein kontrolliertes physisches Produkt eingebettetes generatives KI-System nachweisen, dass Outputs in einer technisch kontrollierten, geschlossenen und überwiegend instruktiven Umgebung mit inhärent geringerem Täuschungs- oder Manipulationsrisiko entstehen und wirksame Produktkontrollen Erfassung, Export und externe Verbreitung verhindern',
        'Soweit für einen Output nach Art. 50 Abs. 2 Informationen gemäß Art. 50 Abs. 5 erforderlich sind, sicherstellen, dass potenziell exponierte Personen für jeden Output auf die Erkennungslösung zugreifen und in dem Moment, in dem sie dessen Ursprung prüfen, ein klares, unterscheidbares und menschenlesbares Ergebnis zur KI-Erzeugung oder -Manipulation erhalten; andernfalls auf die dokumentierte Grundlage für den Verzicht verweisen',
        'Soweit Kennzeichnung oder Erkennung nach Art. 50 Abs. 2 personenbezogene Daten verarbeitet, das anwendbare EU-Datenschutzrecht einhalten und Datenschutz durch Technikgestaltung und datenschutzfreundliche Voreinstellungen, Datenminimierung, Sicherheit und Vertraulichkeit umsetzen; die Identität des Inhaltserstellers für Kennzeichnung oder Erkennung nicht verarbeiten und andere personenbezogene Daten nach Erfüllung des Erkennungszwecks löschen, sofern das anwendbare Recht keine gültige Grundlage für eine weitere Aufbewahrung vorsieht',
      ],
    },

    transparencyEmotionBiometric: {
      title: 'Transparenz — Emotionserkennung & biometrische Kategorisierung',
      summary:
        'Betreiber von Systemen zur Emotionserkennung oder biometrischen Kategorisierung müssen betroffene Personen informieren.',
      requirements: [
        'Sofern die Strafverfolgungsausnahme nach Art. 50 Abs. 3 nicht greift, natürliche Personen, die dem System ausgesetzt sind, über dessen Betrieb informieren; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Personenbezogene Daten je nach Anwendbarkeit gemäß DSGVO, Verordnung (EU) 2018/1725 (EU-DSVO) und Richtlinie (EU) 2016/680 für Strafverfolgung verarbeiten; dokumentieren, dass der Hinweis nach Art. 50 Abs. 3 weder die Nutzung rechtmäßig macht noch eine verbotene, invasive oder diskriminierende Nutzung rechtfertigt und zusätzliche datenschutzrechtliche Informationspflichten unberührt bleiben',
        'Soweit die Hinweispflicht nach Art. 50 Abs. 3 greift, die Information spätestens bei der ersten Exposition bereitstellen; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Soweit die Hinweispflicht nach Art. 50 Abs. 3 greift, sicherstellen, dass der Hinweis jede exponierte natürliche Person einschließlich Kindern erfasst, unabhängig davon, ob die Exposition in Echtzeit oder durch nachträglichen Betrieb erfolgt; andernfalls auf die dokumentierte Strafverfolgungsausnahme verweisen',
        'Vor Berufung auf die Strafverfolgungsausnahme jeden konkret erfassten Einsatz identifizieren und dokumentieren, dass unions- oder nationalrechtliche Regeln über Strafverfolgungsbefugnisse diesen Einsatz von Emotionserkennung oder biometrischer Kategorisierung zur Aufdeckung, Verhütung oder Ermittlung von Straftaten ohne Information exponierter Personen erlauben, geeignete Garantien Rechte und Freiheiten Dritter schützen und der Einsatz mit Unionsrecht vereinbar ist; für jeden anderen Einsatz oder Zweck bleibt die Hinweispflicht bestehen',
        'Soweit die Hinweispflicht nach Art. 50 Abs. 3 greift, den Hinweis klar, unterscheidbar und barrierefrei bereitstellen, an Einsatzort, exponierte Zielgruppe, Expositionsdauer und Kommunikationsbeziehung anpassen und so platzieren, dass jede exponierte natürliche Person ihn spätestens bei der ersten Exposition erkennen kann; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Den Anwendungsbereichstest nach Art. 50 Abs. 3 dokumentieren: Emotionserkennung umfasst das Identifizieren oder Ableiten von Emotionen oder Absichten aus biometrischen Daten; biometrische Kategorisierung umfasst die Zuordnung von Personen zu Kategorien anhand biometrischer Daten, sofern sie nicht zu einem anderen kommerziellen Dienst akzessorisch und aus objektiven technischen Gründen strikt erforderlich ist',
      ],
    },

    transparencyDeepfake: {
      title: 'Transparenz — Deepfakes',
      summary:
        'Betreiber müssen KI-generierte oder manipulierte Bild-, Audio- oder Videoinhalte offenlegen, die bestehenden Personen, Objekten, Orten, Einrichtungen oder Ereignissen ähneln und fälschlich authentisch oder wahr erscheinen können, vorbehaltlich der engen Ausnahmen nach Art. 50(4). Abschnitt 2 des endgültigen EU-Transparenzkodex bietet freiwillige, nicht abschließende Umsetzungshilfe.',
      requirements: [
        'Sofern die Strafverfolgungsausnahme nach Art. 50 Abs. 4 nicht greift, offenlegen, dass der Deepfake-Inhalt künstlich erzeugt oder manipuliert wurde; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Soweit die Deepfake-Offenlegungspflicht nach Art. 50 Abs. 4 greift, die Offenlegung klar und unterscheidbar, in barrierefreiem Format und spätestens bei der ersten Interaktion oder Exposition bereitstellen; andernfalls auf die dokumentierte Strafverfolgungsausnahme verweisen',
        'Soweit die Strafverfolgungsausnahme nicht greift, bei offensichtlich künstlerischen, kreativen, satirischen, fiktionalen oder vergleichbaren Werken oder Programmen eine angemessene Offenlegungsmethode dokumentieren, die Darstellung oder Genuss nicht beeinträchtigt; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Vor Berufung auf die Strafverfolgungsausnahme jeden konkret erfassten Deepfake-Output und Einsatz identifizieren und die spezifische unions- oder nationalrechtliche Ermächtigung zu seiner Nutzung für Aufdeckung, Verhütung, Ermittlung oder Verfolgung von Straftaten, Zweckbindung, anwendbare Garantien und Unionsrechtskonformität dokumentieren; für jeden anderen Output oder Zweck bleibt die Offenlegungspflicht bestehen',
        'Dokumentieren, ob der Betreiber Abschnitt 2 des EU-Transparenzkodex befolgt oder unterzeichnet hat, und die Fassung aufbewahren; der 27. Juli 2026 um 18:00 Uhr CEST ist nur der freiwillige Stichtag für die erste Signatärsliste, eine Unterzeichnung bleibt danach möglich',
        'Für die Betreiberzusagen in Kodex-Abschnitt 2 dokumentieren, ob die einschlägigen EU-Transparenzsymbole verwendet werden und welche klare alternative Offenlegung andernfalls umgesetzt ist',
        'Die vier kumulativen Deepfake-Kriterien dokumentieren: (i) durch objektiven Vergleich festgestellte deutliche Ähnlichkeit mit (ii) einem bestehenden, plausibel bestehenden oder plausibel ehemals bestehenden (iii) Menschen, Gegenstand, Ort, einer Einrichtung oder einem Ereignis und (iv) ein für eine Person falscher Anschein von Authentizität oder Wahrheit; den Inhalt ohne Erfordernis einer Täuschungsabsicht objektiv als Ganzes bewerten und beabsichtigten sowie vorhersehbaren Einsatz, Darstellungsumgebung, Publikum und dessen Erwartungen berücksichtigen',
        'Soweit die Deepfake-Offenlegungspflicht nach Art. 50 Abs. 4 greift, die Offenlegung für natürliche Personen unmittelbar wahrnehmbar machen, etwa sichtbar oder hörbar, und nicht allein auf die maschinenlesbare Kennzeichnung des Anbieters vertrauen; andernfalls auf die dokumentierte Strafverfolgungsausnahme verweisen',
        'Soweit die Deepfake-Pflicht nach Art. 50 Abs. 4 oder 5 greift und der Betreiber Abschnitt 2 des Transparenzkodex nicht befolgt, eine Gap-Analyse zu den einschlägigen Kodexmaßnahmen und die alternativen angemessenen Mittel zur Offenlegung dokumentieren; andernfalls auf die dokumentierte Nichtanwendbarkeitsgrundlage verweisen',
        'Bei Berufung auf die fehlende rückwirkende Kennzeichnungspflicht für einen vor dem 2. August 2026 erzeugten oder manipulierten Deepfake verlässliche zeitnahe Nachweise zum Erzeugungs- oder Manipulationsdatum und das betroffene Inhaltsinventar aufbewahren; das Inhaltsdatum nicht aus dem Inverkehrbringungsdatum des Systems ableiten',
        'Vor Nutzung des abgeschwächten Offenlegungspfads für ein offensichtlich künstlerisches, kreatives, satirisches, fiktionales oder vergleichbares Werk oder Programm die strenge Publikums- und Kontextprüfung dokumentieren, mehrdeutige oder überwiegend informative Inhalte ausschließen, bei gemischten Inhalten den informativen Charakter vorrangig behandeln und Rechte und Freiheiten Dritter schützen, während eine wirksame Offenlegung erhalten bleibt',
        'Soweit die Deepfake-Offenlegungspflicht nach Art. 50 Abs. 4 greift, die Offenlegung für jeden Output und jede natürliche Person bei deren erster vernünftigerweise wahrscheinlicher Exposition validieren; können Personen den Beginn des Inhalts verpassen, die Offenlegung soweit möglich zu späteren wahrnehmbaren Zeitpunkten erneut bereitstellen; andernfalls auf die dokumentierte Strafverfolgungsausnahme verweisen',
        'Für jeden Deepfake-Output unabhängig von der Offenlegungsmethode die anwendbaren rechtlichen Schutzmaßnahmen dokumentieren: datenschutzrechtliche Rechtsgrundlage und Information betroffener Personen, wenn identifizierbare lebende Personen dargestellt werden; Einhaltung von Immaterialgüter-, Marken-, Urheber- und Leistungsschutzrechten sowie Persönlichkeits-, Bild- und Stimmrechten; eine Kennzeichnung oder Art.-50-Konformität nicht als Legalisierung schädlicher oder anderweitig rechtswidriger Inhalte behandeln, einschließlich irreführender Werbung, Darstellungen sexuellen Kindesmissbrauchs oder nicht einvernehmlich verbreiteter intimer Bilder',
      ],
    },

    transparencyPublicInterestText: {
      title: 'Transparenz — KI-generierte Texte von öffentlichem Interesse',
      summary:
        'Betreiber, die KI-generierten oder manipulierten Text zur Information der Öffentlichkeit über Fragen von öffentlichem Interesse veröffentlichen, müssen die künstliche Erzeugung oder Manipulation offenlegen, sofern keine gesetzliche Ausnahme durch menschliche Prüfung oder redaktionelle Kontrolle greift. Abschnitt 2 des endgültigen EU-Transparenzkodex bietet freiwillige, nicht abschließende Umsetzungshilfe.',
      requirements: [
        'Sofern weder die redaktionelle Ausnahme noch die Strafverfolgungsausnahme nach Art. 50 Abs. 4 greift, KI-erzeugten oder -manipulierten Text kennzeichnen, der zur Information der Öffentlichkeit über Fragen von öffentlichem Interesse veröffentlicht wird; andernfalls auf die dokumentierte Ausnahmengrundlage verweisen',
        'Soweit die Offenlegungspflicht für Texte von öffentlichem Interesse nach Art. 50 Abs. 4 greift, die Offenlegung klar und unterscheidbar, in barrierefreiem Format und spätestens bei der ersten Interaktion oder Exposition bereitstellen; andernfalls auf die dokumentierte redaktionelle oder Strafverfolgungsausnahme verweisen',
        'Vor Berufung auf die Ausnahme menschliche Prüfung oder redaktionelle Kontrolle sowie die redaktionelle Verantwortung einer natürlichen oder juristischen Person für die Veröffentlichung nachweisen',
        'Dokumentieren, ob der Betreiber Abschnitt 2 des EU-Transparenzkodex befolgt oder unterzeichnet hat, und die Fassung aufbewahren; der 27. Juli 2026 um 18:00 Uhr CEST ist nur der freiwillige Stichtag für die erste Signatärsliste, eine Unterzeichnung bleibt danach möglich',
        'Für die Betreiberzusagen in Kodex-Abschnitt 2 dokumentieren, ob die einschlägigen EU-Transparenzsymbole verwendet werden und welche klare alternative Offenlegung andernfalls umgesetzt ist',
        'Vor Anwendung des Kennzeichnungspfads nach Art. 50 Abs. 4 dokumentieren, dass der Text einer unbestimmten, hinreichend großen Zahl nicht miteinander verbundener potenzieller Leser zugänglich ist, mit dem Zweck veröffentlicht wird, Wissen, Meinungen oder Tatsachen substanziell mitzuteilen, und eine Angelegenheit von öffentlichem Interesse betrifft; kurze Texte ohne solche substanzielle Mitteilung, organisationsinterne Texte und den auf bestimmte Personen einer geschlossenen privaten Gruppe beschränkten Zugang ausschließen',
        'Bei Berufung auf die redaktionelle Ausnahme für menschliche Prüfung eine bewusste substanzielle Prüfung durch eine natürliche Person mit einschlägigem Wissen und professionellem Urteil einschließlich einer Faktenprüfung der Richtigkeit nachweisen; für redaktionelle Kontrolle nachweisen, dass eine verantwortliche redaktionelle Stelle tatsächlich befugt war, den Inhalt aus sachlichen Gründen zu billigen, zu ändern oder abzulehnen, einschließlich Faktenprüfung und Prüfung der Quellenvertrauenswürdigkeit; oberflächliche, formale oder automatisierte Kontrollen ausschließen und bestätigen, dass vor Veröffentlichung keine substanzielle KI-Intervention folgte; andernfalls dokumentieren, dass die redaktionelle Ausnahme nicht beansprucht wird',
        'Soweit die Pflicht für Texte von öffentlichem Interesse nach Art. 50 Abs. 4 oder 5 greift und der Betreiber Abschnitt 2 des Transparenzkodex nicht befolgt, eine Gap-Analyse zu den einschlägigen Kodexmaßnahmen und die alternativen angemessenen Mittel zur Offenlegung dokumentieren; andernfalls auf die dokumentierte Nichtanwendbarkeitsgrundlage verweisen',
        'Bei Berufung auf die fehlende rückwirkende Kennzeichnungspflicht für Texte von öffentlichem Interesse verlässlich nachweisen, dass sowohl die KI-Erzeugung oder -Manipulation als auch die Veröffentlichung vor dem 2. August 2026 erfolgten; bei Veröffentlichung ab diesem Datum gilt die Offenlegungspflicht',
        'Soweit die Offenlegungspflicht für Texte von öffentlichem Interesse nach Art. 50 Abs. 4 greift, die Offenlegung klar und für natürliche Personen unmittelbar wahrnehmbar gestalten, etwa sichtbar oder hörbar, ohne dass ein spezielles technisches Werkzeug oder eine gesonderte Nutzerhandlung erforderlich ist; andernfalls auf die dokumentierte redaktionelle oder Strafverfolgungsausnahme verweisen',
        'Vor Berufung auf die Strafverfolgungsausnahme jeden konkret erfassten Text-Output und Einsatz identifizieren und die spezifische unions- oder nationalrechtliche Ermächtigung zur KI-Erzeugung oder -Manipulation für Aufdeckung, Verhütung, Ermittlung oder Verfolgung von Straftaten, Zweckbindung, anwendbare Garantien und Unionsrechtskonformität dokumentieren; für jeden anderen Output oder Zweck bleibt die Offenlegungspflicht bestehen',
        'Für die Bedingung redaktioneller Verantwortung die natürliche oder juristische Person mit der letztendlichen rechtlichen Verantwortung für die Veröffentlichung identifizieren und Identität sowie Kontaktdaten dieser Person oder der verantwortlichen Funktion öffentlich an einer leicht auffindbaren Stelle bereitstellen',
        'Soweit die Offenlegungspflicht für Texte von öffentlichem Interesse nach Art. 50 Abs. 4 greift, die Offenlegung für jeden Output und jede natürliche Person bei deren erster vernünftigerweise wahrscheinlicher Exposition validieren; können Personen den Beginn der Veröffentlichung oder Präsentation verpassen, die Offenlegung soweit möglich zu späteren wahrnehmbaren Zeitpunkten erneut bereitstellen; andernfalls auf die dokumentierte redaktionelle oder Strafverfolgungsausnahme verweisen',
        'Bei Erzeugung, Manipulation oder Veröffentlichung von Texten von öffentlichem Interesse Schutzmaßnahmen für Rechte und Freiheiten Dritter dokumentieren, einschließlich anwendbarer Datenschutz-, Immaterialgüter- und Persönlichkeitsrechte; weder Offenlegung noch eine Ausnahme nach Art. 50 Abs. 4 rechtfertigt eine Verletzung',
      ],
    },

    fundamentalRightsImpactAssessment: {
      title: 'Grundrechte-Folgenabschätzung (FRIA)',
      summary:
        'Öffentliche Stellen, private Einrichtungen, die öffentliche Dienste erbringen, sowie Betreiber von Hochrisiko-KI-Systemen nach Anhang III Nr. 5 Buchst. b und c müssen vor dem Einsatz Auswirkungen auf Grundrechte bewerten.',
      requirements: [
        'Beschreibung der Prozesse des Betreibers, in denen das System verwendet wird',
        'Beschreibung des Zeitraums und der Häufigkeit der vorgesehenen Verwendung',
        'Identifikation der Kategorien natürlicher Personen und Gruppen, die wahrscheinlich betroffen sind',
        'Beschreibung spezifischer Risiken einer Schädigung der identifizierten Gruppen',
        'Beschreibung der Maßnahmen der menschlichen Aufsicht und der Beschwerdemechanismen',
        'Beschreibung der Maßnahmen für den Fall der Risikoverwirklichung und der internen Governance dafür',
        'Unterrichtung der Marktüberwachungsbehörde über die Ergebnisse der FRIA',
      ],
    },

    annexIIIExceptionDueDiligence: {
      title: 'Anhang-III-Ausnahme — Due Diligence für Betreiber/Lieferkette',
      summary:
        'Wenn sich ein Nicht-Anbieter auf die Ausnahme nach Art. 6(3) stützt, sollte er Nachweise vorhalten und bestätigen, dass der Anbieter die formale Bewertung nach Art. 6(4) dokumentiert hat. Dokumentation und Registrierung treffen den Anbieter (Art. 6 Abs. 4, Art. 49 Abs. 2). Diese Punkte sind eine empfohlene Sorgfaltsprüfung.',
      requirements: [
        'Dokumentieren, warum das Anhang-III-System kein erhebliches Risiko verursacht und kein Profiling natürlicher Personen durchführt',
        'Anbieter-Nachweise zur Bewertung nach Art. 6(4) einholen oder referenzieren, soweit verfügbar',
        'Reklassifizierungsrisiken durch Behörden beobachten und die Bewertung bei Zweckänderungen aktualisieren',
      ],
    },

    notifyNCA: {
      title: 'Anhang-III-Ausnahme — Registrierung & Dokumentation',
      summary:
        `Dokumentation der Bewertung zur Ausnahme nach Art. 6(3), Registrierung in der EU-Datenbank nach Art. 49(2) und Bereitstellung an zuständige nationale Behörden auf Anfrage. ${ANNEX_III_EXCEPTION_START_NOTE_DE}`,
      requirements: [
        'Registrierung des KI-Systems in der EU-Datenbank vor dem Inverkehrbringen',
        'Dokumentation der Bewertung, dass die Ausnahme nach Art. 6(3) zutrifft',
        'Bereitstellung der Dokumentation an die zuständige nationale Behörde auf Anfrage',
      ],
    },
  },
};
