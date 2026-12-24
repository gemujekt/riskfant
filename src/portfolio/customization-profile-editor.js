/**
 * @file portfolio/customization-profile-editor.js
 * @module portfolio/customization-profile-editor
 *
 * Form-driven editor for offline application-individualisation profiles. The
 * editor is embedded into the existing manager instead of opening a nested
 * modal, so imported drafts, focus and validation state stay intact.
 */

import './customization-profile-editor.css';
import { rkfConfirmAsync } from '../components/confirm.js';
import { emptyWord, scaleRangesInWords } from '../utils/display-words.js';
import {
  CUSTOMIZATION_PROFILE_LIMITS,
  CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
  GUIDANCE_OVERRIDE_IDS,
  isValidCustomizationProfileId,
  validateCustomizationProfile,
} from '../controls/customization-profile.js';
import { getCatalog } from '../data/threats/index.js';
import {
  getBuildDefaultRiskModel,
  getBuildDefaultRiskModelId,
  getRiskModelPresetLabel,
  listRiskModelPresets,
  resolveRiskModelPreset,
} from '../data/risk-model/runtime-presets.js';
import { evaluateValues, scoreFormulaLabel, scoringAxes } from '../data/risk-model/evaluation.js';
import {
  customizationProfileDraftFilename,
  normaliseCustomizationProfileDraft,
  serializeCustomizationProfileDraft,
  toEditableCustomizationProfile,
} from './customization-profile-draft.js';

const DEFAULT_PROFILE_VALIDATION_TIMEOUT_MS = 15_000;

function tx(de, en) {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? en : de;
  } catch {
    return de;
  }
}

function language() {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function translated(key, fallback = '') {
  try {
    const value = window.__RKF_I18N__?.t?.(key);
    return value && value !== key ? value : fallback;
  } catch {
    return fallback;
  }
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

let fieldControlSequence = 0;

function nextFieldControlId(prefix = 'field') {
  fieldControlSequence += 1;
  return `rkf-customization-${prefix}-${fieldControlSequence}`;
}

function actionButton(label, className = 'secondary') {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `rkf-modal-btn ${className}`;
  element.textContent = label;
  return element;
}

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function emptyLocalizedText() {
  return { de: String(), en: String() };
}

function saveJson(text, filename) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

const HELP = Object.freeze({
  profile: {
    title: ['Profilstammdaten', 'Profile details'],
    description: [
      'Ein Individualisierungsprofil bündelt zusätzliche Maßnahmen, kundenspezifische Bewertungshinweise und optional ein geprüftes Risikomodell in einer lokal verarbeiteten Datei.',
      'A customisation profile combines additional controls, customer-specific assessment guidance and optionally a reviewed risk model in one locally processed file.',
    ],
    bullets: [
      [
        'Kundenbezogene Textfelder müssen vollständig auf Deutsch und Englisch gepflegt werden.',
        'Customer-facing text fields must be completed in both German and English.',
      ],
      [
        'Technische Kennungen und gemeinsame Metadaten werden nur einmal ohne Übersetzung erfasst.',
        'Technical identifiers and shared metadata are entered once without translation.',
      ],
    ],
  },
  profileId: {
    title: ['Technische Profil-ID', 'Technical profile ID'],
    description: [
      'Die technische Profil-ID ist nicht der sichtbare Anzeigename. Sie ist die dauerhafte technische Kennung im Namensraum des Herausgebers und bildet die verbindliche Basis für alle zusätzlichen Maßnahmen-IDs.',
      'The technical profile ID is not the visible display name. It is the permanent identifier in the publisher namespace and forms the mandatory basis for every additional control ID.',
    ],
    bullets: [
      [
        'Verwenden Sie mindestens zwei durch einen Punkt getrennte Segmente, zum Beispiel „example-consulting.ai-governance“.',
        'Use at least two segments separated by a dot, for example “example-consulting.ai-governance”.',
      ],
      [
        'Die ID beginnt mit einem Kleinbuchstaben; nach jedem Punkt folgt ein Kleinbuchstabe oder eine Ziffer. Sonst sind nur Kleinbuchstaben, Ziffern und Bindestriche zulässig.',
        'The ID starts with a lowercase letter; every dot is followed by a lowercase letter or digit. Otherwise only lowercase letters, digits and hyphens are allowed.',
      ],
      [
        'Ändern oder recyceln Sie die Kennung nach Veröffentlichung nicht für ein anderes Profil.',
        'Do not change or recycle the identifier for another profile after publication.',
      ],
    ],
  },
  profileVersion: {
    title: ['Profilversion', 'Profile version'],
    description: [
      'Die Profilversion kennzeichnet den fachlichen Stand und macht Änderungen in Exporten sowie stabil zugewiesenen Assessment-Ständen eindeutig nachvollziehbar.',
      'The profile version identifies the professional content state and makes changes traceable across exports and stable assessment states.',
    ],
    bullets: [
      [
        'Erhöhen Sie die Version vor Export oder Übernahme von fachlich geänderten Inhalten.',
        'Increase the version before exporting or accepting professionally changed content.',
      ],
      [
        'Zugewiesene Assessments behalten ihren bisherigen Stand bis zu einer erneuten Zuweisung.',
        'Assigned assessments retain their existing state until the profile is assigned again.',
      ],
    ],
  },
  displayName: {
    title: ['Anzeigename', 'Display name'],
    description: [
      'Der Anzeigename ist die kundenverständliche Bezeichnung des Profils und erscheint in der Portfolioübersicht, bei der Assessment-Zuweisung und in Exporten.',
      'The display name is the customer-facing profile name shown in the portfolio overview, assessment assignment and exported files.',
    ],
    bullets: [
      [
        'Wählen Sie einen eindeutigen Namen mit Kunde, Zweck oder fachlichem Geltungsbereich.',
        'Choose an unambiguous name indicating the customer, purpose or professional scope.',
      ],
      [
        'Verwenden Sie keine technische Profil-ID und möglichst keine personenbezogenen Daten.',
        'Do not use the technical profile ID and avoid personal data wherever possible.',
      ],
    ],
  },
  publisher: {
    title: ['Herausgeber', 'Publisher'],
    description: [
      'Der Herausgeber ist die Organisation oder Beratung, die Inhalt, Aktualität, Eignung und fachliche Richtigkeit des Individualisierungsprofils verantwortet.',
      'The publisher is the organisation or consultancy responsible for the content, currency, suitability and professional correctness of the customisation profile.',
    ],
    bullets: [
      [
        'Die technische Validierung durch die Anwendung ist keine fachliche Freigabe der importierten Inhalte.',
        'Technical validation by the application does not constitute professional approval of imported content.',
      ],
      [
        'Organisation, Referenz und Kontakt sollten spätere fachliche Rückfragen ermöglichen.',
        'Organisation, reference and contact should support later professional questions.',
      ],
    ],
  },
  publisherName: {
    title: ['Organisation des Herausgebers', 'Publisher organisation'],
    description: [
      'Dieses Feld benennt die rechtlich oder fachlich verantwortliche Organisation, die das Profil bereitstellt und seine Inhalte gegenüber dem Kunden vertritt.',
      'This field names the legally or professionally responsible organisation that supplies the profile and stands behind its content for the customer.',
    ],
    bullets: [
      [
        'Verwenden Sie den vollständigen Organisationsnamen statt einer Personenbezeichnung.',
        'Use the full organisation name rather than the name of an individual.',
      ],
      [
        'Die Angabe wird als Klartext gespeichert und gemeinsam mit dem Profil exportiert.',
        'The value is stored as plain text and exported together with the profile.',
      ],
    ],
  },
  publisherReference: {
    title: ['Referenz des Herausgebers', 'Publisher reference'],
    description: [
      'Die optionale Referenz verbindet das Profil mit einem Katalogstand, Vertrag, Ticket oder einer dokumentierten fachlichen Freigabe beim Herausgeber.',
      'The optional reference links the profile to a catalogue version, contract, ticket or documented professional approval held by the publisher.',
    ],
    bullets: [
      [
        'Verwenden Sie eine dauerhaft nachvollziehbare Kennung statt einer flüchtigen Beschreibung.',
        'Use a durable traceable identifier rather than a temporary description.',
      ],
      [
        'Die Anwendung prüft weder Existenz noch Gültigkeit der angegebenen externen Referenz.',
        'The application does not verify the existence or validity of the external reference.',
      ],
    ],
  },
  publisherContact: {
    title: ['Kontakt für Rückfragen', 'Contact for questions'],
    description: [
      'Die optionale Kontaktangabe ermöglicht fachliche Rückfragen zum Profil und wird von der Anwendung ausschließlich lokal als unverknüpfter Klartext verarbeitet.',
      'The optional contact enables professional questions about the profile and is processed by the application solely as unlinked plain text on this device.',
    ],
    bullets: [
      [
        'Bevorzugen Sie eine Funktionsadresse oder Rollenbezeichnung statt persönlicher Kontaktdaten.',
        'Prefer a functional mailbox or role description over personal contact details.',
      ],
      [
        'Die Anwendung versendet keine Nachricht und baut keine Verbindung zu diesem Kontakt auf.',
        'The application sends no message and establishes no connection to this contact.',
      ],
    ],
  },
  riskModel: {
    title: ['Risikomodell auswählen', 'Select a risk model'],
    description: [
      'Das Profil kann ausschließlich ein ausgeliefertes und technisch geprüftes Risikomodell auswählen; freie Formeln, Skalen oder ausführbarer Code werden nicht akzeptiert.',
      'The profile can select only a shipped and technically reviewed risk model; free formulas, scales or executable code are not accepted.',
    ],
    bullets: [
      [
        'Die Modellwahl wirkt erst nach ausdrücklicher Zuweisung des Profilstands an ein Assessment.',
        'The model applies only after the profile version is explicitly assigned to an assessment.',
      ],
      [
        'Ein Modellwechsel wird blockiert, sobald das Assessment bewertete Risikowerte enthält.',
        'A model change is blocked once the assessment contains evaluated risk values.',
      ],
    ],
  },
  riskModelBuildDefault: {
    title: ['Standard der Anwendung', 'Application default'],
    description: [
      'Das Profil speichert keine feste Risikomodell-ID und verwendet bei der Projektzuweisung den Standard der Anwendung; dadurch folgt die wirksame Methode diesem Standard.',
      'The profile stores no fixed risk-model ID and uses the application default when assigned to a project, so its effective assessment method follows that default.',
    ],
    bullets: [
      [
        'Diese Wahl erzeugt im normierten Profil bewusst keinen Eintrag riskConfiguration.',
        'This choice deliberately creates no riskConfiguration entry in the normalised profile.',
      ],
      [
        'Für Reproduzierbarkeit über verschiedene Fassungen hinweg sollten Sie ein konkretes Modell auswählen.',
        'Select an explicit model when assessments must be reproducible across different builds.',
      ],
    ],
  },
  riskModelStandard: {
    title: ['Additives Standardmodell', 'Additive standard model'],
    description: [
      'Das Standardmodell addiert Schutzbedarf 0 bis 3, Eintrittswahrscheinlichkeit 0 bis 4 und Ausnutzbarkeit 0 bis 4 zu einer Risikohöhe von 0 bis 11; alle drei Faktoren fließen ein.',
      'The standard model adds protection need 0 to 3, likelihood 0 to 4 and exploitability 0 to 4 to a risk score from 0 to 11, with all three factors contributing to the result.',
    ],
    bullets: [
      [
        'Die Berechnung lautet vollständig Eintrittswahrscheinlichkeit plus Ausnutzbarkeit plus Schutzbedarf.',
        'The complete calculation is likelihood plus exploitability plus protection need.',
      ],
      [
        'Inhärentes Risiko und Restrisiko nutzen dieselbe Formel, werden aber getrennt begründet.',
        'Inherent and residual risk use the same formula but require separate justification.',
      ],
    ],
  },
  riskModelMatrix: {
    title: ['3×3-Risikomatrix', '3×3 risk matrix'],
    description: [
      'Die Matrix multipliziert Eintrittswahrscheinlichkeit 1 bis 3 mit Auswirkung 1 bis 3 zu einem Risikowert von 1 bis 9; Schutzbedarf bleibt dokumentiert, zählt aber nicht zum Ergebnis.',
      'The matrix multiplies likelihood 1 to 3 by impact 1 to 3 to produce a risk value from 1 to 9; protection need remains documented but does not contribute to the result.',
    ],
    bullets: [
      [
        'Erreichbar sind die Werte 1, 2, 3, 4, 6 und 9, weil zwei Achsen multipliziert werden.',
        'Reachable values are 1, 2, 3, 4, 6 and 9 because two assessment axes are multiplied.',
      ],
      [
        'Eine Ausnutzbarkeitsachse gibt es nicht; Schutzbedarf bleibt reine Systemklassifikation.',
        'There is no exploitability axis; protection need remains a system classification only.',
      ],
    ],
  },
  riskModelCompact: {
    title: ['Kompaktes additives Modell', 'Compact additive model'],
    description: [
      'Das kompakte Modell addiert Schutzbedarf, Eintrittswahrscheinlichkeit und Ausnutzbarkeit auf einheitlichen Skalen von 0 bis 3 zu einer Risikohöhe von 0 bis 9.',
      'The compact model adds protection need, likelihood and exploitability on uniform scales from 0 to 3 to produce a risk score from 0 to 9.',
    ],
    bullets: [
      [
        'Alle drei Faktoren wirken gleich skaliert auf das Ergebnis; dies ist keine 3×3-Matrix.',
        'All three factors use the same scale and contribute; this is not a 3×3 matrix.',
      ],
      [
        'Die kleinere Skala reduziert Auswahlstufen, entfernt aber keinen Faktor aus der Formel.',
        'The smaller scale reduces choices but does not remove any factor from the formula.',
      ],
    ],
  },
  riskSimulator: {
    title: ['Interaktive Modellvorschau', 'Interactive model preview'],
    description: [
      'Die Vorschau verwendet die echten Achsen, Stufen und Berechnungsregeln des angezeigten Risikomodells, speichert die Beispielwerte jedoch weder im Profil noch in einem Assessment.',
      'The preview uses the real axes, levels and calculation rules of the displayed risk model, but it stores the example values neither in the profile nor in an assessment.',
    ],
    bullets: [
      [
        'Wählen Sie Stufen aus, um Berechnung, Risikohöhe und Risikoklasse direkt zu vergleichen.',
        'Select levels to compare the calculation, risk score and risk band directly.',
      ],
      [
        'Die Vorschau ist flüchtig und löst keine Modellwahl oder Änderung von Projektdaten aus.',
        'The preview is temporary and neither selects a model nor changes project data.',
      ],
    ],
  },
  guidance: {
    title: ['Bewertungshinweise', 'Assessment guidance'],
    description: [
      'Kundenspezifische Bewertungshinweise ergänzen die ausgelieferten Erläuterungen, ohne Begriffe, Skalen, Formeln oder gespeicherte Risikowerte zu verändern.',
      'Customer-specific assessment guidance extends the shipped explanations without changing concepts, scales, formulas or stored risk values.',
    ],
    bullets: [
      [
        'Der Standardhinweis bleibt erhalten und kundenspezifischer Inhalt wird separat ergänzt.',
        'The standard explanation remains and customer-specific content is added separately.',
      ],
      [
        'Ein Hinweis erscheint nur, wenn das wirksame Risikomodell den Begriff verwendet.',
        'Guidance appears only when the effective risk model uses the corresponding concept.',
      ],
    ],
  },
  guidanceLikelihood: {
    title: ['Hinweis zur Eintrittswahrscheinlichkeit', 'Guidance for likelihood'],
    description: [
      'Die Eintrittswahrscheinlichkeit beschreibt, wie wahrscheinlich eine Bedrohung in einem festgelegten Zeitraum eintritt, nicht wie leicht sie ausnutzbar oder wie schwer ihr Schaden ist.',
      'Likelihood describes how probable a threat is within a defined period, not how easily it can be exploited or how severe its consequences are.',
    ],
    bullets: [
      [
        'Definieren Sie Zeitraum, Exposition, Vergleichsvorfälle und Schwellenwerte der Stufen.',
        'Define the period, exposure, comparable incidents and thresholds for each level.',
      ],
      [
        'Trennen Sie Eintrittswahrscheinlichkeit konsequent von Ausnutzbarkeit und Schadenhöhe.',
        'Keep likelihood clearly separate from exploitability and potential damage.',
      ],
    ],
  },
  guidanceImpact: {
    title: ['Hinweis zur Auswirkung', 'Guidance for impact'],
    description: [
      'Die Auswirkung bewertet das mögliche Schadensausmaß bei Eintritt der Bedrohung und ist unabhängig von Eintrittswahrscheinlichkeit oder Angriffsaufwand zu betrachten.',
      'Impact assesses the potential severity of harm if the threat materialises and must be considered independently from likelihood or exploitation effort.',
    ],
    bullets: [
      [
        'Berücksichtigen Sie betriebliche, finanzielle, rechtliche und personenbezogene Folgen.',
        'Consider operational, financial, legal and person-related consequences.',
      ],
      [
        'Im 3×3-Modell zählt Auswirkung direkt; additive Modelle verwenden Schutzbedarf.',
        'Impact contributes in the 3×3 model; additive models use protection need.',
      ],
    ],
  },
  guidanceExploitability: {
    title: ['Hinweis zur Ausnutzbarkeit', 'Guidance for exploitability'],
    description: [
      'Die Ausnutzbarkeit beschreibt, wie leicht ein Angreifer oder Fehlerzustand die Bedrohung unter den bestehenden technischen und organisatorischen Bedingungen verwirklichen kann.',
      'Exploitability describes how easily an attacker or failure condition can realise the threat under the existing technical and organisational conditions.',
    ],
    bullets: [
      [
        'Bewerten Sie Zugänge, Fähigkeiten, Werkzeuge, Ressourcen und notwendige Vorbedingungen.',
        'Assess required access, skills, tools, resources and necessary preconditions.',
      ],
      [
        'Ausnutzbarkeit beschreibt Aufwand und nicht Eintrittshäufigkeit oder Schadenhöhe.',
        'Exploitability represents effort, not occurrence frequency or potential damage.',
      ],
    ],
  },
  guidanceProtectionNeed: {
    title: ['Hinweis zum Schutzbedarf', 'Guidance for protection need'],
    description: [
      'Der Schutzbedarf klassifiziert die höchste nachvollziehbare mögliche Schadenhöhe für Vertraulichkeit, Integrität, Verfügbarkeit und betroffene Personen.',
      'Protection need classifies the highest substantiated potential damage to confidentiality, integrity, availability and affected persons.',
    ],
    bullets: [
      [
        'Bewerten Sie ihn unabhängig von Eintrittswahrscheinlichkeit und Ausnutzbarkeit.',
        'Assess it independently from the likelihood and exploitability of the threat.',
      ],
      [
        'Additive Modelle rechnen ihn ein; in der 3×3-Matrix bleibt er Klassifikation.',
        'It contributes in additive models; in the 3×3 matrix it remains a classification.',
      ],
    ],
  },
  guidanceInherent: {
    title: ['Hinweis zum inhärenten Risiko', 'Guidance for inherent risk'],
    description: [
      'Das inhärente Risiko ist die Risikohöhe im Ausgangszustand, bevor neu geplante oder lediglich ausgewählte Maßnahmen mit erwarteter Wirkung berücksichtigt werden.',
      'Inherent risk is the risk level in the initial state before newly planned or merely selected controls are credited with any expected effect.',
    ],
    bullets: [
      [
        'Die bloße Auswahl oder Planung einer Maßnahme reduziert diesen Wert nicht automatisch.',
        'Merely selecting or planning a control does not reduce this value automatically.',
      ],
      [
        'Begründen Sie alle Faktoren, die das gewählte Risikomodell tatsächlich verwendet.',
        'Substantiate every factor that the selected risk model actually uses.',
      ],
    ],
  },
  guidanceResidual: {
    title: ['Hinweis zum Restrisiko', 'Guidance for residual risk'],
    description: [
      'Das Restrisiko beschreibt das verbleibende Risiko mit den tatsächlich umgesetzten Maßnahmen; geplante Maßnahmen zählen erst nach ihrer Umsetzung.',
      'Residual risk describes the remaining risk with the measures actually implemented; planned measures count only once they are implemented.',
    ],
    bullets: [
      [
        'Dokumentieren Sie veränderte Faktoren, Wirksamkeitsnachweise und verbleibende Lücken.',
        'Document changed factors, effectiveness evidence and remaining gaps.',
      ],
      [
        'Die Restrisikobewertung ersetzt keine gesonderte Entscheidung zur Risikoakzeptanz.',
        'The residual-risk assessment does not replace a separate risk-acceptance decision.',
      ],
    ],
  },
  guidanceDescription: {
    title: ['Beschreibung des Hinweises', 'Guidance description'],
    description: [
      'Die Beschreibung definiert den Begriff im Kundenkontext und erklärt die erwartete Bewertungslogik als Ergänzung zur ausgelieferten Standarderläuterung.',
      'The description defines the concept in the customer context and explains the expected logic as an addition to the shipped standard explanation.',
    ],
    bullets: [
      [
        'Formulieren Sie konkret, welche Sachverhalte in die Bewertung einbezogen werden.',
        'State specifically which circumstances must be included in the assessment.',
      ],
      [
        'Der Text darf Stufen und Berechnungsformel des gewählten Modells nicht widersprechen.',
        'The text must not contradict the levels or formula of the selected model.',
      ],
    ],
  },
  guidanceExamples: {
    title: ['Beispiele für die Bewertung', 'Assessment examples'],
    description: [
      'Beispiele veranschaulichen konkrete Kunden-, Grenz- oder Anwendungssituationen und unterstützen Beratende bei einer konsistenten Auswahl der Bewertungsstufe.',
      'Examples illustrate customer situations, boundary cases or use scenarios and help consultants select assessment levels consistently.',
    ],
    bullets: [
      [
        'Jede ausgefüllte Zeile wird als eigener Eintrag im Informationsdialog dargestellt.',
        'Each completed line is displayed as a separate item in the information dialog.',
      ],
      [
        'Deutsche und englische Beispiele müssen in gleicher Zeilenposition zusammengehören.',
        'Corresponding German and English examples must use the same line position.',
      ],
    ],
  },
  guidanceRules: {
    title: ['Bewertungsvorgaben', 'Assessment rules'],
    description: [
      'Bewertungsvorgaben dokumentieren verbindliche methodische Regeln, erforderliche Nachweise oder Begründungspflichten für die kundenspezifische Bewertung.',
      'Assessment rules document binding customer-method requirements, required evidence or justification duties for the customer-specific assessment.',
    ],
    bullets: [
      [
        'Eine Zeile bildet jeweils eine eigenständige und verständlich prüfbare Vorgabe.',
        'Each line represents one independent and clearly verifiable assessment rule.',
      ],
      [
        'Die Anwendung zeigt Regeln an, setzt ihre fachliche Einhaltung aber nicht durch.',
        'The application displays rules but does not enforce professional compliance.',
      ],
    ],
  },
  controls: {
    title: ['Zusätzliche Maßnahmen', 'Additional controls'],
    description: [
      'Zusätzliche Beratermaßnahmen ergänzen den Standardkatalog und erscheinen ausschließlich bei den fachlich zugeordneten bekannten Bedrohungen.',
      'Additional consultant controls extend the standard catalogue and appear only for the known threats to which they are professionally linked.',
    ],
    bullets: [
      [
        'Eine zusätzliche Maßnahme ersetzt oder verändert keine ausgelieferte Standardmaßnahme.',
        'An additional control never replaces or changes a shipped standard control.',
      ],
      [
        'Auswahl oder Planung reduziert ohne belegte Umsetzung keinen Risikowert automatisch.',
        'Selection or planning never reduces a risk value without evidenced implementation.',
      ],
    ],
  },
  controlId: {
    title: ['Maßnahmen-ID', 'Control ID'],
    description: [
      'Die Maßnahmen-ID ist eine dauerhafte eindeutige Kennung, beginnt mit der Profil-ID und darf weder mehrfach vorkommen noch mit dem Standardkatalog kollidieren.',
      'The control ID is a permanent unique identifier that begins with the profile ID and must neither be duplicated nor collide with the standard catalogue.',
    ],
    bullets: [
      [
        'Ein gültiges Beispiel ist consulting.example.ai-security.monitoring-hardening.',
        'A valid example is consulting.example.ai-security.monitoring-hardening.',
      ],
      [
        'Ändern oder recyceln Sie die Kennung nach Veröffentlichung der Maßnahme nicht.',
        'Do not change or recycle the identifier after the control is published.',
      ],
    ],
  },
  controlVersion: {
    title: ['Maßnahmenversion', 'Control version'],
    description: [
      'Die Maßnahmenversion kennzeichnet den fachlichen Stand dieser einzelnen Maßnahme unabhängig von der übergeordneten Version des gesamten Profils.',
      'The control version identifies the professional state of this individual control independently from the parent version of the complete profile.',
    ],
    bullets: [
      [
        'Erhöhen Sie sie bei Änderungen an Ziel, Anwendbarkeit, Umsetzung oder Prüfung.',
        'Increase it when the objective, applicability, implementation or testing changes.',
      ],
      [
        'Bei fachlichen Änderungen muss zusätzlich auch die Profilversion erhöht werden.',
        'Substantive changes also require the parent profile version to be increased.',
      ],
    ],
  },
  controlTitle: {
    title: ['Maßnahmenname', 'Control name'],
    description: [
      'Der Maßnahmenname ist die kurze, handlungsorientierte und zweisprachige Bezeichnung, die im Maßnahmenkatalog, Informationsdialog und in Exporten erscheint.',
      'The control name is the concise, action-oriented bilingual label displayed in the control catalogue, information dialog and exports.',
    ],
    bullets: [
      [
        'Benennen Sie Handlung oder Schutzwirkung klar und ohne interne Abkürzungen.',
        'Name the action or protective effect clearly and without internal abbreviations.',
      ],
      [
        'Produkt- und Angebotsnamen gehören in den separaten Angebotsbereich.',
        'Product and offering names belong in the separate offering section.',
      ],
    ],
  },
  controlObjective: {
    title: ['Kontrollziel', 'Control objective'],
    description: [
      'Das Kontrollziel beschreibt den angestrebten Sicherheits- oder Governance-Zustand und erklärt, welches konkrete Risiko oder welche Schwachstelle reduziert werden soll.',
      'The control objective describes the intended security or governance state and explains which concrete risk or weakness the control should reduce.',
    ],
    bullets: [
      [
        'Formulieren Sie das gewünschte Ergebnis statt einzelner Umsetzungsschritte.',
        'State the desired outcome rather than repeating individual implementation steps.',
      ],
      [
        'Das Ziel sollte fachlich prüfbar und klar auf die Bedrohung bezogen sein.',
        'The objective should be professionally testable and clearly linked to the threat.',
      ],
    ],
  },
  applicability: {
    title: ['Anwendbarkeit', 'Applicability'],
    description: [
      'Die Anwendbarkeit beschreibt Scope, Systemtypen, Voraussetzungen und Ausschlüsse, unter denen die Maßnahme technisch, organisatorisch oder vertraglich sinnvoll ist.',
      'Applicability describes the scope, system types, prerequisites and exclusions under which the control is technically, organisationally or contractually useful.',
    ],
    bullets: [
      [
        'Nennen Sie erforderliche Systemmerkmale, Betriebsmodelle und Bedingungen konkret.',
        'State required system characteristics, operating models and conditions specifically.',
      ],
      [
        'Die Anwendung zeigt den Text an, prüft seine Bedingungen aber nicht automatisch.',
        'The application displays the text but does not evaluate its conditions automatically.',
      ],
    ],
  },
  implementation: {
    title: ['Umsetzungsschritte', 'Implementation steps'],
    description: [
      'Die Umsetzungsschritte beschreiben konkrete, überprüfbare Tätigkeiten in fachlich sinnvoller Reihenfolge und werden später als zweisprachige Liste angezeigt.',
      'Implementation steps describe concrete, verifiable activities in a meaningful professional order and are later displayed as a bilingual list.',
    ],
    bullets: [
      [
        'Jede ausgefüllte Zeile wird als eigenständiger Arbeitsschritt übernommen.',
        'Each completed line is included as one independent implementation step.',
      ],
      [
        'Deutsche und englische Schritte müssen in gleicher Zeilenposition zusammengehören.',
        'Corresponding German and English steps must use the same line position.',
      ],
    ],
  },
  evidenceType: {
    title: ['Nachweistyp', 'Evidence type'],
    description: [
      'Der Nachweistyp ist eine kurze maschinenlesbare Kategorie für die erwartete Belegart, beispielsweise policy, configuration, test-report oder monitoring-record.',
      'The evidence type is a concise machine-readable category for the expected evidence, such as policy, configuration, test-report or monitoring-record.',
    ],
    bullets: [
      [
        'Verwenden Sie eine stabile technische Kategorie statt einer Dokumentbeschreibung.',
        'Use a stable technical category rather than a detailed document description.',
      ],
      [
        'Der konkrete Nachweis wird zusätzlich im Feld Nachweisbeispiel erläutert.',
        'Describe the specific evidence separately in the evidence-example field.',
      ],
    ],
  },
  evidenceExample: {
    title: ['Nachweisbeispiel', 'Evidence example'],
    description: [
      'Das Nachweisbeispiel nennt konkrete Dokumente, Einstellungen, Aufzeichnungen oder Testergebnisse, die Umsetzung und Wirksamkeit belegen können.',
      'The evidence example names concrete documents, settings, records or test results that may demonstrate implementation and effectiveness.',
    ],
    bullets: [
      [
        'Beschreiben Sie Inhalt und Aussagekraft statt ausschließlich einen Dateinamen.',
        'Describe the content and evidential value rather than only a filename.',
      ],
      [
        'Die Existenz eines Dokuments ist noch kein belastbarer Wirksamkeitsnachweis.',
        'The existence of a document is not reliable evidence of effectiveness.',
      ],
    ],
  },
  ownerRole: {
    title: ['Verantwortliche Rolle', 'Owner role'],
    description: [
      'Die verantwortliche Rolle ist für Umsetzung, Wirksamkeitsprüfung, Aktualisierung und nachvollziehbare Nachweisführung der zusätzlichen Maßnahme zuständig.',
      'The accountable role is responsible for implementation, effectiveness testing, maintenance and traceable evidence for the additional control.',
    ],
    bullets: [
      [
        'Tragen Sie eine Funktionsrolle wie AI Governance statt eines Personennamens ein.',
        'Enter a functional role such as AI Governance rather than a personal name.',
      ],
      [
        'Die Rollenangabe erzeugt keine automatische Aufgabe oder Benachrichtigung.',
        'The role entry creates no automatic task or notification.',
      ],
    ],
  },
  threatLinks: {
    title: ['Bedrohungszuordnung', 'Threat links'],
    description: [
      'Die Bedrohungszuordnung legt fest, bei welchen bekannten Katalogbedrohungen die zusätzliche Maßnahme als kundenspezifische Empfehlung erscheint.',
      'Threat links determine for which known catalogue threats the additional control appears as a customer-specific recommendation.',
    ],
    bullets: [
      [
        'Mindestens eine und höchstens 64 Bedrohungen müssen zugeordnet werden.',
        'Each control must be linked to at least one and no more than 64 threats.',
      ],
      [
        'Eine Zuordnung belegt weder Umsetzung noch Wirksamkeit der Maßnahme.',
        'A link proves neither implementation nor effectiveness of the control.',
      ],
    ],
  },
  testProcedure: {
    title: ['Prüfverfahren', 'Test procedure'],
    description: [
      'Das Prüfverfahren beschreibt nachvollziehbar, wer die tatsächliche Umsetzung und Wirksamkeit anhand welcher Methode, Kriterien und Stichprobe verifiziert.',
      'The test procedure describes who verifies actual implementation and effectiveness, using which method, criteria and sample.',
    ],
    bullets: [
      [
        'Nennen Sie Prüfschritte, erwartete Ergebnisse, Ausnahmen und Eskalationswege.',
        'State test steps, expected outcomes, exceptions and escalation paths.',
      ],
      [
        'Das Verfahren sollte wiederholbar sein und ein dokumentiertes Ergebnis erzeugen.',
        'The procedure should be repeatable and produce a documented result.',
      ],
    ],
  },
  residualCriterion: {
    title: ['Restrisiko-Kriterium', 'Residual-risk criterion'],
    description: [
      'Das Restrisiko-Kriterium beschreibt, wann verbleibende Lücken nach Umsetzung neu bewertet, eskaliert oder einer gesonderten Risikoakzeptanz vorgelegt werden.',
      'The residual-risk criterion describes when remaining gaps must be reassessed, escalated or submitted for a separate risk-acceptance decision.',
    ],
    bullets: [
      [
        'Formulieren Sie messbare oder nachvollziehbar prüfbare Schwellen und Bedingungen.',
        'Define measurable or otherwise verifiable thresholds and conditions.',
      ],
      [
        'Das Feld dokumentiert ein Kriterium und akzeptiert kein Risiko automatisch.',
        'The field documents a criterion and does not accept risk automatically.',
      ],
    ],
  },
  frequency: {
    title: ['Prüffrequenz', 'Review frequency'],
    description: [
      'Die Prüffrequenz definiert den zeit- oder ereignisbezogenen Rhythmus, in dem Umsetzung, Wirksamkeit und Aktualität erneut bewertet werden sollen.',
      'The review frequency defines the time- or event-based cadence for reassessing implementation, effectiveness and currency.',
    ],
    bullets: [
      [
        'Geeignet sind Angaben wie quartalsweise oder nach wesentlichen Modelländerungen.',
        'Suitable values include quarterly or after material model changes.',
      ],
      [
        'Die Anwendung erzeugt aus der Angabe keine automatische Erinnerung.',
        'The application does not create an automatic reminder from this value.',
      ],
    ],
  },
  strength: {
    title: ['Wirkungsart', 'Control effect'],
    description: [
      'Die Wirkungsart unterscheidet vorbeugende Maßnahmen, die ein Ereignis verhindern oder erschweren, von erkennenden Maßnahmen für Ereignisse und Abweichungen.',
      'The control effect distinguishes preventive controls that impede an event from detective controls that identify events and deviations.',
    ],
    bullets: [
      [
        'Wählen Sie präventiv, wenn Eintritt oder Ausnutzung unmittelbar erschwert wird.',
        'Select preventive when occurrence or exploitation is directly impeded.',
      ],
      [
        'Wählen Sie detektiv, wenn Auffälligkeiten erkannt und Reaktionen ermöglicht werden.',
        'Select detective when anomalies are identified and a response is enabled.',
      ],
    ],
  },
  maturity: {
    title: ['Reifegrad', 'Maturity level'],
    description: [
      'Der optionale Reifegrad beschreibt den Zielzustand für Institutionalisierung, Wiederholbarkeit, Verantwortlichkeit und Überwachung der Maßnahme.',
      'The optional maturity level describes the target state for institutionalisation, repeatability, accountability and monitoring of the control.',
    ],
    bullets: [
      [
        'Verwenden Sie ein Kundenmodell oder beschreiben Sie den Zielzustand eindeutig.',
        'Use a customer-defined model or describe the target state unambiguously.',
      ],
      [
        'Die Anwendung ermittelt den tatsächlichen Umsetzungsreifegrad nicht automatisch.',
        'The application does not determine actual implementation maturity automatically.',
      ],
    ],
  },
  mappings: {
    title: ['Norm- und Framework-Referenzen', 'Standard and framework references'],
    description: [
      'Norm- und Framework-Referenzen ordnen die Maßnahme fachlich ein, belegen jedoch weder vollständige Abdeckung noch Zertifizierung, Konformität oder Umsetzung.',
      'Standard and framework references classify the control professionally but do not demonstrate complete coverage, certification, conformity or implementation.',
    ],
    bullets: [
      [
        'Geben Sie eindeutige Kapitel, Artikel, Kontrollkennungen oder Maßnahmenreferenzen an.',
        'Enter unambiguous clauses, articles, control identifiers or measure references.',
      ],
      [
        'Die Anwendung prüft Ausgabe, Aktualität und externe Gültigkeit nicht.',
        'The application does not verify the edition, currency or external validity.',
      ],
    ],
  },
  mappingOwasp: {
    title: ['OWASP-Referenzen', 'OWASP references'],
    description: [
      'Hier werden passende OWASP-Kennungen für KI-, LLM- oder Anwendungssicherheitsrisiken dokumentiert, ohne eine vollständige OWASP-Abdeckung zu behaupten.',
      'Use this field to document relevant OWASP identifiers for AI, LLM or application-security risks without claiming complete OWASP coverage.',
    ],
    bullets: [
      [
        'Verwenden Sie veröffentlichte Kennungen einschließlich Ausgabe oder Projektbezug.',
        'Use published identifiers including the edition or project context.',
      ],
      [
        'Die Anwendung ruft OWASP-Inhalte nicht ab und prüft die Zuordnung nicht.',
        'The application does not retrieve OWASP content or verify the mapping.',
      ],
    ],
  },
  mappingNist: {
    title: ['NIST-Referenzen', 'NIST references'],
    description: [
      'Hier werden passende NIST-Kontrollen, Funktionen oder Publikationsabschnitte zur fachlichen Einordnung der zusätzlichen Maßnahme dokumentiert.',
      'Use this field to document relevant NIST controls, functions or publication sections for the professional classification of the control.',
    ],
    bullets: [
      [
        'Nennen Sie Publikation, Version und konkrete Kontroll- oder Abschnittskennung.',
        'State the publication, version and specific control or section identifier.',
      ],
      [
        'Eine Referenz belegt weder vollständige Umsetzung noch Framework-Konformität.',
        'A reference proves neither complete implementation nor framework conformity.',
      ],
    ],
  },
  mappingMitre: {
    title: ['MITRE-ATLAS-Referenzen', 'MITRE ATLAS references'],
    description: [
      'Hier werden passende MITRE-ATLAS-Techniken oder Maßnahmen verknüpft, damit der Bezug zu konkreten KI-Angriffsmustern nachvollziehbar bleibt.',
      'Use this field to link relevant MITRE ATLAS techniques or mitigations so that the relationship to AI attack patterns remains traceable.',
    ],
    bullets: [
      [
        'Verwenden Sie stabile Technik- oder Maßnahmenkennungen mit relevantem Kontext.',
        'Use stable technique or mitigation identifiers with the relevant context.',
      ],
      [
        'Die Anwendung validiert weder Kennung noch fachliche Passgenauigkeit.',
        'The application validates neither the identifier nor professional suitability.',
      ],
    ],
  },
  mappingEuAiAct: {
    title: ['EU-KI-Verordnungs-Referenzen', 'EU AI Act references'],
    description: [
      'Hier werden einschlägige Artikel oder Anhänge der EU-KI-Verordnung dokumentiert, ohne daraus automatisch eine rechtliche Konformitätsaussage abzuleiten.',
      'Use this field to document relevant articles or annexes of the EU AI Act without automatically deriving a legal conformity statement.',
    ],
    bullets: [
      [
        'Nennen Sie Artikel, Absatz und gegebenenfalls Buchstabe möglichst präzise.',
        'State the article, paragraph and letter as precisely as possible.',
      ],
      [
        'Lassen Sie rechtliche Anwendbarkeit und Aktualität unabhängig prüfen.',
        'Have legal applicability and currency reviewed independently.',
      ],
    ],
  },
  mappingGdpr: {
    title: ['DSGVO-Referenzen', 'GDPR references'],
    description: [
      'Hier werden einschlägige DSGVO-Artikel oder Erwägungsgründe dokumentiert, um den Datenschutzbezug der Maßnahme transparent einzuordnen.',
      'Use this field to document relevant GDPR articles or recitals and make the control’s data-protection context transparent.',
    ],
    bullets: [
      [
        'Nennen Sie Artikel, Absatz und gegebenenfalls den einschlägigen Buchstaben.',
        'State the article, paragraph and relevant letter where applicable.',
      ],
      [
        'Die Referenz ersetzt keine Prüfung von Rechtsgrundlage oder DSFA.',
        'The reference does not replace review of legal basis or a DPIA.',
      ],
    ],
  },
  mappingIso: {
    title: ['Weitere ISO-/IEC-Referenzen', 'Other ISO/IEC references'],
    description: [
      'Hier werden ISO- oder IEC-Referenzen ohne eigenes Feld erfasst, jeweils nachvollziehbar mit Normnummer, Ausgabejahr und einschlägigem Kontrollabschnitt.',
      'Use this field for ISO or IEC references without a dedicated field, including the standard number, publication year and relevant control clause.',
    ],
    bullets: [
      [
        'Geben Sie Normnummer, Ausgabejahr und Abschnitt gemeinsam nachvollziehbar an.',
        'Provide the standard number, publication year and relevant clause together.',
      ],
      [
        'Eine Zuordnung ist kein Nachweis für Zertifizierung oder Normerfüllung.',
        'A mapping is not evidence of certification or fulfilment of the standard.',
      ],
    ],
  },
  mappingIso27001: {
    title: ['ISO/IEC-27001-Referenzen', 'ISO/IEC 27001 references'],
    description: [
      'Hier werden Anforderungen oder Annex-A-Kontrollen aus ISO/IEC 27001 mit Ausgabe und konkreter Kennung der zusätzlichen Maßnahme zugeordnet.',
      'Use this field to map ISO/IEC 27001 requirements or Annex A controls to the additional control, including edition and specific identifier.',
    ],
    bullets: [
      [
        'Berücksichtigen Sie Normausgabe und das zugehörige Statement of Applicability.',
        'Use the applicable edition and consider the corresponding Statement of Applicability.',
      ],
      [
        'Die Referenz bestätigt weder Zertifizierung noch Wirksamkeit der Kontrolle.',
        'The reference confirms neither certification nor effectiveness of the control.',
      ],
    ],
  },
  mappingIso42001: {
    title: ['ISO/IEC-42001-Referenzen', 'ISO/IEC 42001 references'],
    description: [
      'Hier werden Anforderungen oder Kontrollen aus ISO/IEC 42001 mit Ausgabe und Abschnitt dem KI-Managementbezug der zusätzlichen Maßnahme zugeordnet.',
      'Use this field to map ISO/IEC 42001 requirements or controls to the AI-management context of the control, including edition and clause.',
    ],
    bullets: [
      [
        'Nennen Sie die konkrete Anforderung oder Annex-Kontrolle statt nur die Norm.',
        'State the specific requirement or annex control rather than only the standard.',
      ],
      [
        'Die Zuordnung belegt weder Zertifizierung noch vollständige AIMS-Umsetzung.',
        'The mapping proves neither certification nor complete AIMS implementation.',
      ],
    ],
  },
  mappingBsi: {
    title: ['BSI-Referenzen', 'BSI references'],
    description: [
      'Hier werden passende BSI-Bausteine, Maßnahmen oder Veröffentlichungsabschnitte dokumentiert, um den nationalen Sicherheitsbezug nachvollziehbar zu machen.',
      'Use this field to document relevant BSI modules, measures or publication sections and make the national security context traceable.',
    ],
    bullets: [
      [
        'Nennen Sie Werk, Ausgabe und konkrete Baustein- oder Maßnahmenkennung.',
        'State the publication, edition and specific module or measure identifier.',
      ],
      [
        'Die Anwendung gleicht Referenzen nicht mit aktuellen BSI-Inhalten ab.',
        'The application does not compare references with current BSI content.',
      ],
    ],
  },
  offering: {
    title: ['Produkt- und Angebotsbezug', 'Product and offering reference'],
    description: [
      'Der optionale Produkt- und Angebotsbezug schafft eine transparente Verbindung zu einer Beratungsleistung, bleibt aber vom Maßnahmenziel und Risikowert getrennt.',
      'The optional product and offering reference creates a transparent link to a consulting service while remaining separate from the control objective and risk value.',
    ],
    bullets: [
      [
        'Produktangaben beeinflussen Empfehlung, Maßnahmenstatus und Risikowert nicht automatisch.',
        'Product details do not automatically affect recommendations, control status or risk values.',
      ],
      [
        'Alle Angaben bleiben als extern bereitgestellt und fachlich ungeprüft gekennzeichnet.',
        'All details remain marked as externally supplied and professionally unreviewed.',
      ],
    ],
  },
  offeringProvider: {
    title: ['Anbieter des Angebots', 'Offering provider'],
    description: [
      'Der Anbieter benennt die Organisation, die das optionale Produkt oder die Beratungsleistung zur Umsetzung der Maßnahme bereitstellt.',
      'The provider identifies the organisation that supplies the optional product or consulting service for implementing the control.',
    ],
    bullets: [
      [
        'Verwenden Sie den Organisationsnamen statt personenbezogener Vertriebsangaben.',
        'Use the organisation name rather than personal sales contact details.',
      ],
      [
        'Der Anbietername wird als Klartext gespeichert und nicht extern aufgelöst.',
        'The provider name is stored as plain text and is not resolved externally.',
      ],
    ],
  },
  offeringReference: {
    title: ['Angebotsreferenz', 'Offering reference'],
    description: [
      'Die Angebotsreferenz verbindet die Maßnahme optional mit einer nachvollziehbaren Angebots-, Vertrags-, Katalog- oder Leistungskennung des Anbieters.',
      'The offering reference optionally links the control to a traceable proposal, contract, catalogue or service identifier from the provider.',
    ],
    bullets: [
      [
        'Nutzen Sie eine stabile Referenz, die der Kunde eindeutig zuordnen kann.',
        'Use a stable reference that the customer can identify unambiguously.',
      ],
      [
        'Die Anwendung prüft weder Verfügbarkeit noch Gültigkeit des Angebots.',
        'The application verifies neither availability nor validity of the offering.',
      ],
    ],
  },
  offeringProduct: {
    title: ['Produktname', 'Product name'],
    description: [
      'Der optionale Produktname bezeichnet die konkrete Leistung oder Lösung in kundenverständlicher Form und wird zweisprachig im Maßnahmenhinweis dargestellt.',
      'The optional product name identifies the concrete service or solution in customer-facing language and is displayed bilingually in the control information.',
    ],
    bullets: [
      [
        'Trennen Sie Produktbezeichnung und fachliches Maßnahmenziel eindeutig voneinander.',
        'Keep the product name clearly separate from the professional control objective.',
      ],
      [
        'Pflegen Sie deutsche und englische Bezeichnung inhaltlich gleichwertig.',
        'Maintain equivalent German and English product names.',
      ],
    ],
  },
  offeringNote: {
    title: ['Angebotshinweis', 'Offering note'],
    description: [
      'Der Angebotshinweis erläutert optional Leistungsumfang, Grenzen, Voraussetzungen oder kundenspezifische Rahmenbedingungen des genannten Angebots.',
      'The offering note optionally explains the scope, limitations, prerequisites or customer-specific conditions of the referenced offering.',
    ],
    bullets: [
      [
        'Kennzeichnen Sie Abhängigkeiten, Ausschlüsse und Zusatzleistungen transparent.',
        'Describe dependencies, exclusions and additional services transparently.',
      ],
      [
        'Der Hinweis darf keine automatische Risikoreduktion oder Freigabe versprechen.',
        'The note must not imply automatic risk reduction or professional approval.',
      ],
    ],
  },
  provenance: {
    title: ['Herkunft und SHA-256-Fingerprint', 'Provenance and SHA-256 fingerprint'],
    description: [
      'Herkunftskennzeichnung, Importzeitpunkt und SHA-256-Fingerprint werden beim Übernehmen automatisch erzeugt, lokal gespeichert und können hier nicht verändert werden.',
      'The source marker, import time and SHA-256 fingerprint are generated automatically when accepted, stored locally and cannot be edited here.',
    ],
    bullets: [
      [
        'Der Fingerprint erkennt Änderungen, ist aber keine Signatur oder Urheberschaftsbestätigung.',
        'The fingerprint detects changes but is not a signature or proof of authorship.',
      ],
      [
        'Technische Gültigkeit bestätigt weder Qualität, Zertifizierung noch Compliance.',
        'Technical validity confirms neither quality, certification nor compliance.',
      ],
    ],
  },
  export: {
    title: ['Prüfen, speichern und übernehmen', 'Validate, save and accept'],
    description: [
      'Das normierte JSON enthält ausschließlich deklarative Profildaten in reproduzierbarer Reihenfolge; vor Download und Übernahme wird derselbe strenge Validator ausgeführt.',
      'The normalised JSON contains declarative profile data only in reproducible order; the same strict validator runs before download and acceptance.',
    ],
    bullets: [
      [
        'Das Speichern einer JSON-Datei aktiviert das Profil nicht und ändert kein Assessment.',
        'Saving a JSON file does not activate the profile or change any assessment.',
      ],
      [
        'Erst die Übernahme speichert das Portfolio-Profil; Projektwirkung braucht eine Zuweisung.',
        'Only acceptance stores the portfolio profile; project impact requires assignment.',
      ],
    ],
  },
});

const GUIDANCE_LABELS = Object.freeze({
  'risk.likelihood': ['Eintrittswahrscheinlichkeit (EW)', 'Likelihood (LTO)'],
  'risk.impact': ['Auswirkung', 'Impact'],
  'risk.exploitability': ['Ausnutzbarkeit (AN)', 'Exploitability (VF)'],
  'risk.protectionNeed': ['Schutzbedarf (SB)', 'Protection need (S)'],
  'risk.inherent': ['Inhärentes Risiko', 'Inherent risk'],
  'risk.residual': ['Restrisiko', 'Residual risk'],
});

const GUIDANCE_HELP_IDS = Object.freeze({
  'risk.likelihood': 'guidanceLikelihood',
  'risk.impact': 'guidanceImpact',
  'risk.exploitability': 'guidanceExploitability',
  'risk.protectionNeed': 'guidanceProtectionNeed',
  'risk.inherent': 'guidanceInherent',
  'risk.residual': 'guidanceResidual',
});

const MAPPING_FIELD_LABELS = Object.freeze({
  owasp: ['OWASP', 'OWASP'],
  nist: ['NIST', 'NIST'],
  mitre: ['MITRE ATLAS', 'MITRE ATLAS'],
  euAiAct: ['EU AI Act', 'EU AI Act'],
  gdpr: ['DSGVO', 'GDPR'],
  iso: ['ISO', 'ISO'],
  iso27001: ['ISO/IEC 27001', 'ISO/IEC 27001'],
  iso42001: ['ISO/IEC 42001', 'ISO/IEC 42001'],
  bsi: ['BSI', 'BSI'],
});

const MAPPING_HELP_IDS = Object.freeze({
  owasp: 'mappingOwasp',
  nist: 'mappingNist',
  mitre: 'mappingMitre',
  euAiAct: 'mappingEuAiAct',
  gdpr: 'mappingGdpr',
  iso: 'mappingIso',
  iso27001: 'mappingIso27001',
  iso42001: 'mappingIso42001',
  bsi: 'mappingBsi',
});

const RISK_MODEL_HELP_IDS = Object.freeze({
  'riskfant-default': 'riskModelStandard',
  'iso-3x3': 'riskModelMatrix',
  'riskfant-additive-0-3': 'riskModelCompact',
});

const RISK_MODEL_DETAILS = Object.freeze({
  'riskfant-default': [
    'Addiert Schutzbedarf (0 bis 3), Eintrittswahrscheinlichkeit (0 bis 4) und Ausnutzbarkeit (0 bis 4) zu einer Risikohöhe von 0 bis 11.',
    'Adds protection need (0 to 3), likelihood (0 to 4) and exploitability (0 to 4) to a risk score from 0 to 11.',
  ],
  'iso-3x3': [
    'Multipliziert Eintrittswahrscheinlichkeit (1 bis 3) und Auswirkung (1 bis 3). Der Schutzbedarf wird dokumentiert, aber nicht mitberechnet.',
    'Multiplies likelihood (1 to 3) by impact (1 to 3). Protection need is documented but is not included in the calculation.',
  ],
  'riskfant-additive-0-3': [
    'Addiert Schutzbedarf, Eintrittswahrscheinlichkeit und Ausnutzbarkeit auf einheitlichen Skalen von 0 bis 3; Ergebnis 0 bis 9.',
    'Adds protection need, likelihood and exploitability on uniform scales from 0 to 3; result 0 to 9.',
  ],
});

function localizedDescriptorText(value, { keyField = 'labelKey', mapField = 'label' } = {}) {
  if (!value) return '';
  const key = value[keyField];
  if (key) {
    const resolved = translated(key);
    if (resolved) return resolved;
  }
  const map = value[mapField];
  if (map && typeof map === 'object') {
    return map[language()] || map.de || map.en || '';
  }
  return String(value.fallback || '');
}

function riskModelDisplayLabel(model) {
  try {
    return scaleRangesInWords(getRiskModelPresetLabel(model.id, language()));
  } catch {
    return `${model.id} (${scoreFormulaLabel(model, language(), { long: true })})`;
  }
}

function simulatorLevelLabel(level) {
  const raw = localizedDescriptorText(level) || String(level?.value ?? '');
  return raw
    .replace(/^\s*(?:[A-Za-z]{1,3}\s*)?\d+\s*[-–:]\s*/u, '')
    .replace(/^\s*\d+\s*[-–:]\s*/u, '')
    .trim();
}

const ERROR_TEXT = Object.freeze({
  'invalid-type': ['Ungültiger Datentyp.', 'Invalid data type.'],
  'empty-text': ['Pflichttext fehlt.', 'Required text is missing.'],
  'text-too-long': ['Der Text überschreitet das zulässige Limit.', 'The text exceeds its limit.'],
  'plain-text-only': [
    'Nur Klartext ohne HTML oder Steuerzeichen ist zulässig.',
    'Plain text without HTML or control characters is required.',
  ],
  'missing-property': ['Ein Pflichtfeld fehlt.', 'A required field is missing.'],
  'missing-language': [
    'Deutsch und Englisch sind erforderlich.',
    'German and English are required.',
  ],
  'invalid-profile-id': [
    'Diese Meldung betrifft nicht den Anzeigenamen. Die technische Profil-ID muss mit einem Kleinbuchstaben beginnen und mindestens einen Punkt enthalten; nach jedem Punkt folgt ein Kleinbuchstabe oder eine Ziffer. Sonst sind nur Kleinbuchstaben, Ziffern und Bindestriche zulässig, zum Beispiel „example-consulting.ai-governance“.',
    'This message does not concern the display name. The technical profile ID must start with a lowercase letter and contain at least one dot; every dot is followed by a lowercase letter or digit. Otherwise only lowercase letters, digits and hyphens are allowed, for example “example-consulting.ai-governance”.',
  ],
  'invalid-profile-version': [
    'Verwenden Sie eine eindeutige Version ohne Leerzeichen oder unsichtbare Zeichen, zum Beispiel „1.0.0“. Zulässig sind ASCII-Buchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.',
    'Use an unambiguous version without spaces or invisible characters, for example “1.0.0”. ASCII letters, digits, dots, hyphens and underscores are allowed.',
  ],
  'invalid-control-id': [
    'Die Maßnahmen-ID muss mit der Profil-ID und einem Punkt beginnen.',
    'The control ID must start with the profile ID followed by a dot.',
  ],
  'invalid-item-count': [
    'Mindestens eine und höchstens 64 Bedrohungen müssen zugeordnet sein.',
    'Between one and 64 threats must be linked.',
  ],
  'invalid-threat-id': [
    'Die Bedrohungs-ID besitzt kein gültiges Format.',
    'The threat ID has an invalid format.',
  ],
  'unknown-threat-id': [
    'Die verknüpfte Bedrohung ist nicht im aktiven Katalog enthalten.',
    'The linked threat is not present in the active catalogue.',
  ],
  'built-in-collision': [
    'Die Maßnahmen-ID kollidiert mit einer Standardmaßnahme.',
    'The control ID collides with a standard control.',
  ],
  'duplicate-control-id': [
    'Die Maßnahmen-ID wird mehrfach verwendet.',
    'The control ID is duplicated.',
  ],
  'duplicate-value': ['Ein Wert wurde mehrfach angegeben.', 'A value is duplicated.'],
  'invalid-enum': [
    'Der ausgewählte Wert ist nicht zulässig.',
    'The selected value is not allowed.',
  ],
  'unsupported-version': [
    'Die Schema- oder Datenversion wird nicht unterstützt.',
    'The schema or data version is not supported.',
  ],
  'profile-version-not-incremented': [
    'Der Profilinhalt wurde geändert. Erhöhen Sie vor Export oder Aktivierung die Profilversion.',
    'The profile content changed. Increase the profile version before export or activation.',
  ],
  'unknown-property': [
    'Das Profil enthält ein unbekanntes Feld.',
    'The profile contains an unknown field.',
  ],
  'too-many-items': [
    'Die zulässige Anzahl von Einträgen wurde überschritten.',
    'The permitted number of entries was exceeded.',
  ],
  'too-many-controls': [
    'Ein Profil darf höchstens 500 zusätzliche Maßnahmen enthalten.',
    'A profile may contain at most 500 additional controls.',
  ],
  'size-limit': [
    'Das Profil überschreitet das Größenlimit von 2 MB.',
    'The profile exceeds the 2 MB size limit.',
  ],
  'fingerprint-failed': [
    'Die lokale SHA-256-Prüfsumme konnte nicht berechnet werden. Das Profil wurde nicht übernommen; prüfen Sie die Browserumgebung und versuchen Sie es erneut.',
    'The local SHA-256 fingerprint could not be calculated. The profile was not accepted; check the browser environment and try again.',
  ],
});

function helpText(helpId) {
  const entry = HELP[helpId] || HELP.profile;
  const localeIndex = language() === 'en' ? 1 : 0;
  return {
    title: entry.title[localeIndex],
    description: entry.description[localeIndex],
    bullets: (entry.bullets || []).map((item) => item[localeIndex]),
  };
}

function infoButton(helpId) {
  const button = node('button', 'rkf-customization-info-trigger', 'i');
  button.type = 'button';
  button.dataset.customizationHelp = helpId;
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute(
    'aria-label',
    tx(`Information zu ${helpText(helpId).title}`, `Information about ${helpText(helpId).title}`),
  );
  return button;
}

function labelledText(label, helpId, controlId, required = false) {
  const line = node('span', 'rkf-customization-editor-label-line');
  const textLabel = node('label', '', required ? `${label} *` : label);
  textLabel.htmlFor = controlId;
  line.append(textLabel, infoButton(helpId));
  return line;
}

function createInputField({
  label,
  helpId,
  value = '',
  onInput,
  type = 'text',
  placeholder = '',
  required = false,
  wide = false,
  rows = 0,
  fieldAnchor = '',
  hint = '',
  error = '',
  liveError = null,
  technical = false,
  maxLength = 0,
}) {
  const wrapper = node(
    'div',
    `rkf-customization-editor-field${wide ? ' is-wide' : ''}${error ? ' is-invalid' : ''}`,
  );
  if (fieldAnchor) wrapper.dataset.customizationField = fieldAnchor;
  const input = rows > 0 ? document.createElement('textarea') : document.createElement('input');
  input.id = nextFieldControlId('field');
  if (rows > 0) input.rows = rows;
  else input.type = type;
  input.value = String(value ?? '');
  input.placeholder = placeholder;
  if (required) input.required = true;
  if (maxLength > 0) input.maxLength = maxLength;
  if (technical && rows === 0) {
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.spellcheck = false;
  }

  const describedBy = [];
  const hintNode = hint ? node('p', 'rkf-customization-editor-field-hint', hint) : null;
  if (hintNode) {
    hintNode.id = `${input.id}-hint`;
    describedBy.push(hintNode.id);
  }
  let errorNode = error ? node('p', 'rkf-customization-editor-field-error', error) : null;
  if (errorNode) {
    errorNode.id = `${input.id}-error`;
    describedBy.push(errorNode.id);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-errormessage', errorNode.id);
  }
  if (describedBy.length) input.setAttribute('aria-describedby', describedBy.join(' '));

  input.addEventListener('input', () => {
    if (errorNode?.isConnected) {
      const currentError = typeof liveError === 'function' ? liveError(input.value) : '';
      if (currentError) {
        errorNode.textContent = currentError;
      } else {
        wrapper.classList.remove('is-invalid');
        errorNode.remove();
        errorNode = null;
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-errormessage');
        if (hintNode) input.setAttribute('aria-describedby', hintNode.id);
        else input.removeAttribute('aria-describedby');
      }
    }
    onInput(input.value);
  });
  wrapper.append(labelledText(label, helpId, input.id, required), input);
  if (hintNode) wrapper.appendChild(hintNode);
  if (errorNode) wrapper.appendChild(errorNode);
  return wrapper;
}

function createSelectField({
  label,
  helpId,
  value = '',
  options = [],
  onChange,
  wide = false,
  fieldAnchor = '',
}) {
  const wrapper = node('div', `rkf-customization-editor-field${wide ? ' is-wide' : ''}`);
  if (fieldAnchor) wrapper.dataset.customizationField = fieldAnchor;
  const select = document.createElement('select');
  select.id = nextFieldControlId('field');
  for (const optionData of options) {
    const option = document.createElement('option');
    option.value = optionData.value;
    option.textContent = optionData.label;
    select.appendChild(option);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  wrapper.append(labelledText(label, helpId, select.id), select);
  return wrapper;
}

function splitList(value) {
  return String(value || '')
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function localizedListLines(value, locale) {
  return (Array.isArray(value) ? value : [])
    .map((entry) => String(entry?.[locale] || ''))
    .join('\n');
}

function updateLocalizedList(value, locale, rawText) {
  const other = locale === 'de' ? 'en' : 'de';
  const own = String(rawText || '').split('\n');
  const existing = Array.isArray(value) ? value : [];
  const length = Math.max(own.length, existing.length);
  const result = [];
  for (let index = 0; index < length; index += 1) {
    const entry = {
      de: locale === 'de' ? String(own[index] || '') : String(existing[index]?.de || ''),
      en: locale === 'en' ? String(own[index] || '') : String(existing[index]?.en || ''),
    };
    if (entry[locale] || entry[other]) result.push(entry);
  }
  return result;
}

function errorMessage(issue) {
  const localeIndex = language() === 'en' ? 1 : 0;
  const translatedError = ERROR_TEXT[issue?.code]?.[localeIndex];
  return translatedError || issue?.message || issue?.code || tx('Ungültiger Wert', 'Invalid value');
}

function profileIdInlineError(value) {
  const normalised = String(value ?? '').trim();
  if (!normalised) return errorMessage({ code: 'empty-text' });
  if (normalised.length > CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength) {
    return tx(
      `Die technische Profil-ID darf höchstens ${CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength} Zeichen enthalten.`,
      `The technical profile ID may contain at most ${CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength} characters.`,
    );
  }
  return isValidCustomizationProfileId(normalised)
    ? ''
    : errorMessage({ code: 'invalid-profile-id' });
}

function guidanceAnchor(id) {
  return `guidance-${String(id || '')
    .replace(/[^a-z0-9]+/gi, '-')
    .toLowerCase()}`;
}

function languageName(locale) {
  if (!locale) return '';
  return locale === 'en' ? tx('Englisch', 'English') : tx('Deutsch', 'German');
}

function validationTarget(issue) {
  const path = String(issue?.path || '$');
  const message = errorMessage(issue);
  const controlMatch = path.match(/^\$\.controls\[(\d+)\](?:\.(.*))?$/);
  if (controlMatch) {
    const controlIndex = Number(controlMatch[1]);
    const property = controlMatch[2] || '';
    const locale = property.match(/\.(de|en)(?:\.|$)/)?.[1] || '';
    const mappingMatch = property.match(/^mappings\.([^.[]+)/);
    if (mappingMatch) {
      const mappingKey = mappingMatch[1];
      const mappingLabel = MAPPING_FIELD_LABELS[mappingKey]
        ? tx(...MAPPING_FIELD_LABELS[mappingKey])
        : tx('Framework-Referenz', 'Framework reference');
      return {
        step: 'controls',
        field: `mapping-${mappingKey}`,
        controlIndex,
        label: tx(
          `Maßnahme ${controlIndex + 1} → Norm- und Framework-Referenzen → ${mappingLabel}: ${message}`,
          `Control ${controlIndex + 1} → Standard and framework references → ${mappingLabel}: ${message}`,
        ),
      };
    }

    const offeringMatch = property.match(
      /^offering\.(providerName|offerReference|productName|note)(?:\.(de|en))?/,
    );
    if (offeringMatch) {
      const [, offeringKey, offeringLocale = ''] = offeringMatch;
      const offeringFields = {
        providerName: ['offering-provider', tx('Anbieter', 'Provider')],
        offerReference: ['offering-reference', tx('Angebotsreferenz', 'Offering reference')],
        productName: ['offering-product', tx('Produktname', 'Product name')],
        note: ['offering-note', tx('Angebotshinweis', 'Offering note')],
      };
      const [offeringField, offeringLabel] = offeringFields[offeringKey];
      const localizedField = offeringLocale ? `${offeringField}-${offeringLocale}` : offeringField;
      const localizedLabel = offeringLocale
        ? `${offeringLabel} (${languageName(offeringLocale)})`
        : offeringLabel;
      return {
        step: 'controls',
        field: localizedField,
        controlIndex,
        label: tx(
          `Maßnahme ${controlIndex + 1} → Produkt- und Angebotsbezug → ${localizedLabel}: ${message}`,
          `Control ${controlIndex + 1} → Product and offering reference → ${localizedLabel}: ${message}`,
        ),
      };
    }

    const controlFields = [
      ['title', 'control-title', tx('Maßnahmenname', 'Control name')],
      ['controlObjective', 'control-objective', tx('Kontrollziel', 'Control objective')],
      ['ownerRole', 'owner-role', tx('Verantwortliche Rolle', 'Owner role')],
      ['sourceThreatIds', 'threat-links', tx('Bedrohungszuordnung', 'Threat links')],
      ['evidenceType', 'evidence-type', tx('Nachweistyp', 'Evidence type')],
      ['id', 'control-id', tx('Maßnahmen-ID', 'Control ID')],
      ['applicabilityCondition', 'applicability', tx('Anwendbarkeit', 'Applicability')],
      ['implementationSteps', 'implementation', tx('Umsetzungsschritte', 'Implementation steps')],
      ['testProcedure', 'test-procedure', tx('Prüfverfahren', 'Test procedure')],
      ['evidenceExample', 'evidence-example', tx('Nachweisbeispiel', 'Evidence example')],
      [
        'residualRiskCriterion',
        'residual-criterion',
        tx('Restrisiko-Kriterium', 'Residual-risk criterion'),
      ],
      ['frequency', 'frequency', tx('Prüffrequenz', 'Review frequency')],
      ['controlStrength', 'strength', tx('Wirkungsrichtung', 'Direction of effect')],
      ['maturityLevel', 'maturity', tx('Reifegrad', 'Maturity level')],
      ['version', 'control-version', tx('Maßnahmenversion', 'Control version')],
      [
        'mappings',
        'mappings',
        tx('Norm- und Framework-Referenzen', 'Standard and framework references'),
      ],
      ['offering', 'offering', tx('Produkt- und Angebotsbezug', 'Product and offering reference')],
    ];
    const match = controlFields.find(([prefix]) => property.startsWith(prefix));
    const field = match?.[1] || 'control-editor';
    const localizedAnchors = new Set([
      'control-title',
      'control-objective',
      'applicability',
      'implementation',
      'test-procedure',
      'evidence-example',
      'residual-criterion',
    ]);
    const fieldWithLocale = locale && localizedAnchors.has(field) ? `${field}-${locale}` : field;
    const fieldLabel = match?.[2] || tx('Angaben zur Maßnahme', 'Control details');
    const localizedFieldLabel = locale ? `${fieldLabel} (${languageName(locale)})` : fieldLabel;
    return {
      step: 'controls',
      field: fieldWithLocale,
      controlIndex,
      label: tx(
        `Maßnahme ${controlIndex + 1} → ${localizedFieldLabel}: ${message}`,
        `Control ${controlIndex + 1} → ${localizedFieldLabel}: ${message}`,
      ),
    };
  }

  if (path.startsWith('$.guidanceOverrides.')) {
    const guidanceId = GUIDANCE_OVERRIDE_IDS.find((id) => path.includes(id)) || '';
    const locale = path.match(/\.(de|en)(?:\.|$)/)?.[1] || '';
    const concept = GUIDANCE_LABELS[guidanceId]
      ? tx(...GUIDANCE_LABELS[guidanceId])
      : tx('Hinweis', 'Guidance');
    const propertyLabel = path.includes('.description')
      ? tx('Beschreibung', 'Description')
      : path.includes('.examples')
        ? tx('Beispiele', 'Examples')
        : tx('Bewertungsvorgaben', 'Assessment rules');
    const suffix = locale ? ` (${languageName(locale)})` : '';
    const propertyField = path.includes('.description')
      ? 'description'
      : path.includes('.examples')
        ? 'examples'
        : 'assessmentRules';
    return {
      step: 'guidance',
      field: `${guidanceAnchor(guidanceId)}-${propertyField}${locale ? `-${locale}` : ''}`,
      label: `${concept} → ${propertyLabel}${suffix}: ${message}`,
    };
  }

  const profileTargets = [
    ['$.profileId', 'profile-id', tx('Technische Profil-ID', 'Technical profile ID')],
    ['$.profileVersion', 'profile-version', tx('Profilversion', 'Profile version')],
    [
      '$.displayName.de',
      'display-name-de',
      `${tx('Anzeigename', 'Display name')} (${languageName('de')})`,
    ],
    [
      '$.displayName.en',
      'display-name-en',
      `${tx('Anzeigename', 'Display name')} (${languageName('en')})`,
    ],
    ['$.publisher.name', 'publisher-name', tx('Herausgeber', 'Publisher')],
    ['$.publisher', 'publisher-name', tx('Herausgeber', 'Publisher')],
  ];
  const profileTarget = profileTargets.find(([prefix]) => path.startsWith(prefix));
  if (profileTarget) {
    return {
      step: 'details',
      field: profileTarget[1],
      label: `${profileTarget[2]}: ${message}`,
    };
  }
  if (path.startsWith('$.riskConfiguration')) {
    return {
      step: 'risk',
      field: 'risk-model',
      label: `${tx('Risikomodell', 'Risk model')}: ${message}`,
    };
  }
  return {
    step: 'review',
    field: 'review',
    label: `${tx('Profil', 'Profile')}: ${message}`,
  };
}

function uniqueValidationIssues(errors = []) {
  const seen = new Set();
  return errors.filter((issue) => {
    const target = validationTarget(issue);
    const key = `${target.step}:${target.controlIndex ?? ''}:${target.field}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function editorSectionTitle(title, helpId, description = '') {
  const header = node('header', 'rkf-customization-editor-section-header');
  const copy = node('div', '');
  copy.append(node('h3', '', title));
  if (description) copy.append(node('p', '', description));
  header.append(copy, infoButton(helpId));
  return header;
}

function guidanceDraft() {
  return {
    description: emptyLocalizedText(),
    examples: [],
    assessmentRules: [],
  };
}

function hasMeaningfulValue(value) {
  if (typeof value === 'string') return Boolean(value.trim());
  if (Array.isArray(value)) return value.some((entry) => hasMeaningfulValue(entry));
  if (value && typeof value === 'object') {
    return Object.values(value).some((entry) => hasMeaningfulValue(entry));
  }
  return value != null && value !== false;
}

function generatedControlIdPrefix(profileId) {
  return `${String(profileId ?? '').trim() || 'consultant.profile'}.control-`;
}

function hasPopulatedControl(control, profileId) {
  const generatedIdPrefix = generatedControlIdPrefix(profileId);
  const controlId = String(control?.id || '');
  if (
    !controlId.startsWith(generatedIdPrefix) ||
    !/^\d+$/.test(controlId.slice(generatedIdPrefix.length))
  )
    return true;
  if (String(control?.evidenceType || '') !== 'control-evidence') return true;
  if (String(control?.version || '') !== '1.0.0') return true;
  return hasMeaningfulValue({
    title: control?.title,
    controlObjective: control?.controlObjective,
    applicabilityCondition: control?.applicabilityCondition,
    implementationSteps: control?.implementationSteps,
    testProcedure: control?.testProcedure,
    evidenceExample: control?.evidenceExample,
    ownerRole: control?.ownerRole,
    frequency: control?.frequency,
    residualRiskCriterion: control?.residualRiskCriterion,
    controlStrength: control?.controlStrength,
    maturityLevel: control?.maturityLevel,
    reviewStatus: control?.reviewStatus,
    sourceThreatIds: control?.sourceThreatIds,
    mappings: control?.mappings,
    offering: control?.offering,
  });
}

function controlDraft(profileId, index) {
  return {
    schemaVersion: 'control.v1',
    id: `${generatedControlIdPrefix(profileId)}${index + 1}`,
    title: emptyLocalizedText(),
    controlObjective: emptyLocalizedText(),
    applicabilityCondition: emptyLocalizedText(),
    implementationSteps: [],
    testProcedure: emptyLocalizedText(),
    evidenceType: 'control-evidence',
    evidenceExample: emptyLocalizedText(),
    ownerRole: '',
    frequency: '',
    residualRiskCriterion: emptyLocalizedText(),
    controlStrength: '',
    maturityLevel: '',
    sourceThreatIds: [],
    mappings: {},
    version: '1.0.0',
    offering: {
      providerName: '',
      productName: emptyLocalizedText(),
      offerReference: '',
      note: emptyLocalizedText(),
    },
  };
}

function updateGeneratedControlIds(controls, previousProfileId, nextProfileId) {
  const previousPrefix = generatedControlIdPrefix(previousProfileId);
  const nextPrefix = generatedControlIdPrefix(nextProfileId);
  for (const control of Array.isArray(controls) ? controls : []) {
    const currentId = String(control?.id || '');
    if (!currentId.startsWith(previousPrefix)) continue;
    const suffix = currentId.slice(previousPrefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    control.id = `${nextPrefix}${suffix}`;
  }
}

function listThreats() {
  const threats = getCatalog()?.threats;
  return (Array.isArray(threats) ? threats : []).map((threat) => ({
    id: threat.id,
    label: translated(threat.nameKey || threat.summaryKey, threat.id),
  }));
}

/**
 * Build the editor workspace.
 * @returns {{element:HTMLElement,getDraft:()=>object,isDirty:()=>boolean,validate:()=>Promise<object>}}
 */
export function createCustomizationProfileEditor(options = {}) {
  const confirmAsync = typeof options.confirm === 'function' ? options.confirm : rkfConfirmAsync;
  const sourceFingerprint = options.profile?.provenance?.fingerprint || '';
  const sourceProfileVersion = options.profile?.profileVersion || '';
  let draft = toEditableCustomizationProfile(options.profile || {});
  const suppliedBaseline = options.versionBaseline || null;
  let sourceRequiresMigration = suppliedBaseline
    ? Boolean(suppliedBaseline.sourceRequiresMigration)
    : Boolean(
        sourceFingerprint &&
        options.profile?.schemaVersion !== CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
      );
  let committedDraftJson =
    typeof suppliedBaseline?.committedDraftJson === 'string'
      ? suppliedBaseline.committedDraftJson
      : serializeCustomizationProfileDraft(draft);
  let committedProfileVersion = suppliedBaseline
    ? String(suppliedBaseline.committedProfileVersion || '')
    : sourceProfileVersion;
  let committedFingerprint = suppliedBaseline
    ? String(suppliedBaseline.committedFingerprint || sourceFingerprint)
    : sourceFingerprint;
  let hasCommittedProfileVersion = suppliedBaseline
    ? Boolean(suppliedBaseline.hasCommittedProfileVersion)
    : Boolean(sourceFingerprint);
  let activeStep = 'details';
  let selectedControlIndex = draft.controls.length ? 0 : -1;
  let validationResult = null;
  let dirty = Boolean(options.initialDirty);
  let draftRevision = 0;
  let validationSequence = 0;
  const simulatorValuesByModel = new Map();
  let infoPanel = null;
  let infoAnchor = null;
  let outsideInfoHandler = null;
  let escapeInfoHandler = null;

  const root = node('div', 'rkf-customization-editor');
  const topbar = node('header', 'rkf-customization-editor-topbar');
  const backButton = actionButton(tx('Zurück zur Übersicht', 'Back to overview'));
  backButton.classList.add('rkf-customization-editor-back');
  const titleCopy = node('div', 'rkf-customization-editor-title');
  titleCopy.append(
    node('span', 'rkf-customization-eyebrow', tx('Individualisierungsdialog', 'Profile editor')),
    node(
      'h2',
      '',
      options.mode === 'new'
        ? tx('Neues Individualisierungsprofil', 'New individualisation profile')
        : tx('Individualisierungsprofil prüfen und bearbeiten', 'Review and edit profile'),
    ),
  );
  const validationBadge = node(
    'span',
    'rkf-customization-editor-validation is-neutral',
    dirty
      ? tx('Änderungen nicht geprüft', 'Changes not validated')
      : tx('Noch nicht geprüft', 'Not validated'),
  );
  validationBadge.dataset.validationState = dirty ? 'pending' : 'idle';
  topbar.append(backButton, titleCopy, validationBadge);

  const layout = node('div', 'rkf-customization-editor-layout');
  const navigation = node('nav', 'rkf-customization-editor-nav');
  navigation.setAttribute('aria-label', tx('Profilschritte', 'Profile steps'));
  const content = node('section', 'rkf-customization-editor-content');
  content.setAttribute('aria-live', 'polite');

  const steps = [
    ['details', '1', tx('Stammdaten', 'Details')],
    ['risk', '2', tx('Risikomodell', 'Risk model')],
    ['guidance', '3', tx('Hinweise', 'Guidance')],
    ['controls', '4', tx('Maßnahmen', 'Controls')],
    ['review', '5', tx('Prüfen & speichern', 'Review & save')],
  ];
  const navButtons = new Map();
  const navIssueBadges = new Map();
  for (const [id, number, label] of steps) {
    const navButton = node('button', 'rkf-customization-editor-nav-item');
    navButton.type = 'button';
    navButton.dataset.editorStep = id;
    const issueBadge = node('span', 'rkf-customization-editor-nav-issues');
    issueBadge.hidden = true;
    navButton.append(
      node('span', 'rkf-customization-editor-nav-number', number),
      node('span', '', label),
      issueBadge,
    );
    navButton.addEventListener('click', () => selectStep(id));
    navigation.appendChild(navButton);
    navButtons.set(id, navButton);
    navIssueBadges.set(id, issueBadge);
  }
  layout.append(navigation, content);

  const footer = node('footer', 'rkf-customization-editor-footer');
  const footerStatus = node('p', 'rkf-customization-status is-neutral');
  footerStatus.setAttribute('role', 'status');
  footerStatus.setAttribute('aria-live', 'polite');
  const footerActions = node('div', 'rkf-customization-actions');
  const validateButton = actionButton(tx('Profil prüfen', 'Validate profile'));
  const exportButton = actionButton(tx('Normiertes JSON speichern', 'Save normalised JSON'));
  const activateButton = actionButton(
    tx('Als Portfolio-Profil übernehmen', 'Set as portfolio profile'),
    'primary',
  );
  footerActions.append(validateButton, exportButton, activateButton);
  footer.append(footerStatus, footerActions);
  root.append(topbar, layout, footer);

  function setFooterStatus(message, tone = 'neutral') {
    footerStatus.textContent = message;
    footerStatus.classList.remove('is-neutral', 'is-pending', 'is-success', 'is-error');
    footerStatus.classList.add(`is-${tone}`);
  }

  function setValidationBadge(message, tone = 'neutral') {
    validationBadge.textContent = message;
    validationBadge.classList.remove('is-neutral', 'is-pending', 'is-success', 'is-error');
    validationBadge.classList.add(`is-${tone}`);
    validationBadge.dataset.validationState =
      tone === 'success'
        ? 'success'
        : tone === 'error'
          ? 'error'
          : tone === 'pending'
            ? 'pending'
            : 'idle';
  }

  function setValidationBusy(busy) {
    root.setAttribute('aria-busy', busy ? 'true' : 'false');
    validateButton.disabled = busy;
    exportButton.disabled = busy;
    activateButton.disabled = busy;
  }

  function versionBaselineState() {
    return {
      committedDraftJson,
      committedProfileVersion,
      committedFingerprint,
      hasCommittedProfileVersion,
      sourceRequiresMigration,
    };
  }

  function editorState() {
    return {
      dirty,
      revision: draftRevision,
      versionBaseline: versionBaselineState(),
    };
  }

  function publishDraft() {
    options.onDraftChange?.(clone(draft), editorState());
  }

  let focusAfterRenderToken = 0;

  function focusAfterRender(resolveTarget) {
    const token = ++focusAfterRenderToken;
    const activeAtSchedule = document.activeElement;
    requestAnimationFrame(() => {
      if (token !== focusAfterRenderToken) return;
      const current = document.activeElement;
      const focusStillAvailable =
        !current ||
        current === activeAtSchedule ||
        current === document.body ||
        current === document.documentElement;
      // A fast keyboard or pointer user may already have moved into another
      // field before the render callback runs. Never steal that newer intent:
      // doing so could route the remaining keystrokes into a technical ID.
      if (!focusStillAvailable) return;
      const target = resolveTarget();
      if (target?.isConnected) target.focus();
    });
  }

  function commitVersionBaseline(result) {
    committedDraftJson = result.json;
    committedProfileVersion = result.profile?.profileVersion || draft.profileVersion;
    committedFingerprint = result.profile?.provenance?.fingerprint || committedFingerprint;
    hasCommittedProfileVersion = true;
    sourceRequiresMigration = false;
  }

  function changed() {
    dirty = true;
    draftRevision += 1;
    validationResult = null;
    updateNavigationIssues();
    setValidationBadge(tx('Änderungen nicht geprüft', 'Changes not validated'), 'pending');
    setFooterStatus(
      tx(
        'Die Änderungen sind noch nicht übernommen. Prüfen Sie den Entwurf; erst „Als Portfolio-Profil übernehmen“ speichert ihn als aktuelle Vorlage. Bestehende Assessments bleiben unverändert.',
        'The changes have not been accepted. Validate the draft; only “Set as portfolio profile” stores it as the current template. Existing assessments remain unchanged.',
      ),
    );
    publishDraft();
  }

  function updateNavigationIssues() {
    const counts = new Map();
    for (const issue of uniqueValidationIssues(validationResult?.errors || [])) {
      const target = validationTarget(issue);
      counts.set(target.step, (counts.get(target.step) || 0) + 1);
    }
    navIssueBadges.forEach((badge, step) => {
      const count = counts.get(step) || 0;
      badge.hidden = count === 0;
      badge.textContent = count ? String(count) : '';
      badge.setAttribute(
        'aria-label',
        tx(`${count} offene Angaben`, `${count} required values missing`),
      );
    });
  }

  function jumpToValidationIssue(issue) {
    const target = validationTarget(issue);
    if (Number.isInteger(target.controlIndex)) selectedControlIndex = target.controlIndex;
    activeStep = target.step;
    renderCurrentStep();
    requestAnimationFrame(() => {
      const field = [...content.querySelectorAll('[data-customization-field]')].find(
        (candidate) => candidate.dataset.customizationField === target.field,
      );
      if (!field) return;
      const details = field.closest('details');
      if (details) details.open = true;
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = field.matches('button, input, textarea, select')
        ? field
        : field.querySelector('input:not([type="hidden"]), textarea, select') ||
          field.querySelector('button');
      focusable?.focus();
    });
  }

  function closeInfoPanel({ restoreFocus = true } = {}) {
    if (!infoPanel) return;
    infoPanel.remove();
    infoPanel = null;
    document.removeEventListener('pointerdown', outsideInfoHandler, true);
    document.removeEventListener('keydown', escapeInfoHandler, true);
    outsideInfoHandler = null;
    escapeInfoHandler = null;
    infoAnchor?.setAttribute('aria-expanded', 'false');
    infoAnchor?.removeAttribute('aria-controls');
    if (restoreFocus && infoAnchor?.isConnected) infoAnchor.focus();
    infoAnchor = null;
  }

  function openInfoPanel(anchor, helpId) {
    closeInfoPanel({ restoreFocus: false });
    const copy = helpText(helpId);
    infoAnchor = anchor;
    infoPanel = node('aside', 'rkf-customization-info-panel');
    const panelId = nextFieldControlId('info-panel');
    const titleId = `${panelId}-title`;
    infoPanel.id = panelId;
    infoPanel.setAttribute('role', 'dialog');
    infoPanel.setAttribute('aria-labelledby', titleId);
    infoPanel.setAttribute('tabindex', '-1');
    anchor.setAttribute('aria-expanded', 'true');
    anchor.setAttribute('aria-controls', panelId);
    const header = node('header', 'rkf-customization-info-panel-header');
    const close = node('button', 'rkf-customization-info-close');
    close.type = 'button';
    close.setAttribute('aria-label', tx('Hinweis schließen', 'Close information'));
    const title = node('h3', '', copy.title);
    title.id = titleId;
    header.append(title, close);
    const body = node('div', 'rkf-customization-info-panel-body');
    body.appendChild(node('p', '', copy.description));
    if (copy.bullets.length) {
      const list = node('ul', '');
      copy.bullets.forEach((bullet) => list.appendChild(node('li', '', bullet)));
      body.appendChild(list);
    }
    infoPanel.append(header, body);
    root.appendChild(infoPanel);
    close.addEventListener('click', () => closeInfoPanel());
    outsideInfoHandler = (event) => {
      if (!infoPanel?.contains(event.target) && event.target !== infoAnchor) closeInfoPanel();
    };
    escapeInfoHandler = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeInfoPanel();
    };
    setTimeout(() => document.addEventListener('pointerdown', outsideInfoHandler, true), 0);
    document.addEventListener('keydown', escapeInfoHandler, true);
    infoPanel.focus();
  }

  root.addEventListener('click', (event) => {
    const trigger = event.target.closest?.('[data-customization-help]');
    if (!trigger || !root.contains(trigger)) return;
    event.preventDefault();
    event.stopPropagation();
    if (infoPanel && trigger === infoAnchor) {
      closeInfoPanel();
      return;
    }
    openInfoPanel(trigger, trigger.dataset.customizationHelp);
  });

  function localizedFields({
    target,
    key,
    label,
    helpId,
    rows = 0,
    required = false,
    wide = false,
    fieldAnchor = '',
  }) {
    const fields = node('div', 'rkf-customization-editor-localized');
    for (const locale of ['de', 'en']) {
      fields.appendChild(
        createInputField({
          label: `${label} (${locale.toUpperCase()})`,
          helpId,
          value: target[key]?.[locale] || '',
          rows,
          required,
          wide,
          fieldAnchor: fieldAnchor ? `${fieldAnchor}-${locale}` : '',
          onInput: (value) => {
            target[key] ||= emptyLocalizedText();
            target[key][locale] = value;
            changed();
          },
        }),
      );
    }
    return fields;
  }

  function renderDetails() {
    content.appendChild(
      editorSectionTitle(
        tx('Profilstammdaten', 'Profile details'),
        'profile',
        tx(
          'Eindeutige Kennung, zweisprachiger Name und verantwortlicher Herausgeber.',
          'Define a traceable identifier, bilingual customer-facing name and responsible publisher.',
        ),
      ),
    );
    const grid = node('div', 'rkf-customization-editor-form-grid');
    const profileIdIssue = uniqueValidationIssues(validationResult?.errors || []).find((issue) =>
      String(issue?.path || '').startsWith('$.profileId'),
    );
    grid.append(
      createInputField({
        label: tx('Technische Profil-ID', 'Technical profile ID'),
        helpId: 'profileId',
        value: draft.profileId,
        required: true,
        placeholder: 'example-consulting.ai-governance',
        fieldAnchor: 'profile-id',
        hint: tx(
          `Nicht der Anzeigename. Format: herausgeber.profilname, zum Beispiel example-consulting.ai-governance. Die ID beginnt mit einem Kleinbuchstaben, enthält mindestens einen Punkt und umfasst höchstens ${CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength} Zeichen.`,
          `Not the display name. Format: publisher.profile-name, for example example-consulting.ai-governance. The ID starts with a lowercase letter, contains at least one dot and may contain at most ${CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength} characters.`,
        ),
        error: profileIdIssue ? errorMessage(profileIdIssue) : '',
        liveError: profileIdInlineError,
        technical: true,
        maxLength: CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength,
        onInput: (value) => {
          updateGeneratedControlIds(draft.controls, draft.profileId, value);
          draft.profileId = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Version', 'Version'),
        helpId: 'profileVersion',
        value: draft.profileVersion,
        required: true,
        placeholder: '1.0.0',
        fieldAnchor: 'profile-version',
        onInput: (value) => {
          draft.profileVersion = value;
          changed();
        },
      }),
    );
    grid.appendChild(
      localizedFields({
        target: draft,
        key: 'displayName',
        label: tx('Anzeigename', 'Display name'),
        helpId: 'displayName',
        required: true,
        fieldAnchor: 'display-name',
      }),
    );
    const publisherTitle = node('div', 'rkf-customization-editor-subheading');
    publisherTitle.append(node('h4', '', tx('Herausgeber', 'Publisher')), infoButton('publisher'));
    grid.append(
      publisherTitle,
      createInputField({
        label: tx('Organisation', 'Organisation'),
        helpId: 'publisherName',
        value: draft.publisher?.name || '',
        required: true,
        fieldAnchor: 'publisher-name',
        onInput: (value) => {
          draft.publisher ||= {};
          draft.publisher.name = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Referenz', 'Reference'),
        helpId: 'publisherReference',
        value: draft.publisher?.reference || '',
        fieldAnchor: 'publisher-reference',
        onInput: (value) => {
          draft.publisher ||= {};
          draft.publisher.reference = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Kontakt', 'Contact'),
        helpId: 'publisherContact',
        value: draft.publisher?.contact || '',
        fieldAnchor: 'publisher-contact',
        onInput: (value) => {
          draft.publisher ||= {};
          draft.publisher.contact = value;
          changed();
        },
      }),
    );
    const provenance = node('div', 'rkf-customization-editor-system-note');
    provenance.append(
      infoButton('provenance'),
      node(
        'p',
        '',
        tx(
          'Schema, Herkunftsangaben, Vertrauensstatus, Importzeitpunkt und SHA-256-Prüfsumme erzeugt die Anwendung automatisch. Die technische Prüfung ist keine fachliche Freigabe.',
          'The application creates the schema, provenance, trust status, import time and SHA-256 fingerprint automatically. Technical validation is not professional approval.',
        ),
      ),
    );
    content.append(grid, provenance);
  }

  function simulatorStateFor(model) {
    if (simulatorValuesByModel.has(model.id)) return simulatorValuesByModel.get(model.id);
    const state = { shared: {}, inherent: {}, residual: {} };
    for (const axis of model.axes || []) {
      const levels = Array.isArray(axis.levels) ? axis.levels : [];
      const initial = Number(levels[Math.floor(levels.length / 2)]?.value || 0);
      if (axis.shared) state.shared[axis.key] = initial;
      else {
        state.inherent[axis.key] = initial;
        state.residual[axis.key] = initial;
      }
    }
    simulatorValuesByModel.set(model.id, state);
    return state;
  }

  function renderRiskModelSimulator(model) {
    const state = simulatorStateFor(model);
    const simulator = node('article', 'rkf-customization-risk-simulator');
    const header = node('header', 'rkf-customization-risk-simulator-header');
    const heading = node('div', '');
    heading.append(
      node('span', 'rkf-customization-eyebrow', tx('Interaktive Vorschau', 'Interactive preview')),
      node(
        'h4',
        '',
        tx('So wirkt das Risikomodell in der Bewertung', 'See how the risk model works'),
      ),
    );
    const previewTag = node(
      'span',
      'rkf-customization-risk-simulator-tag',
      tx('Keine Projektdaten', 'No project data'),
    );
    header.append(heading, previewTag, infoButton('riskSimulator'));
    simulator.append(
      header,
      node(
        'p',
        'rkf-customization-risk-simulator-intro',
        tx(
          'Wählen Sie Beispielwerte aus. Die Vorschau verwendet dieselben Skalen und Berechnungsregeln wie die spätere Bedrohungsbewertung. Ihre Auswahl wird nicht gespeichert.',
          'Select example values. The preview uses the same scales and calculation rules as the later threat assessment. Your choices are not saved.',
        ),
      ),
    );

    const stage = node('div', 'rkf-customization-risk-simulator-stage');
    const selections = [];
    const outputs = [];

    function appendAxis(target, axis, bucket, bucketName) {
      const axisBlock = node('section', 'rkf-customization-risk-simulator-axis');
      const axisHeading = node('header', 'rkf-customization-risk-simulator-axis-header');
      const axisLabel = localizedDescriptorText(axis) || String(axis.key).toUpperCase();
      axisHeading.appendChild(node('h6', '', axisLabel));
      if (axis.scoring === false) {
        axisHeading.appendChild(
          node(
            'span',
            'rkf-customization-risk-simulator-axis-note',
            tx('Dokumentation, nicht berechnet', 'Documented, not scored'),
          ),
        );
      }
      const scale = node('div', 'rkf-customization-risk-simulator-scale');
      const contextLabel =
        bucketName === 'shared'
          ? tx('Schutzbedarf', 'Protection need')
          : bucketName === 'inherent'
            ? tx('Inhärentes Risiko', 'Inherent risk')
            : tx('Restrisiko', 'Residual risk');
      scale.setAttribute('role', 'radiogroup');
      scale.setAttribute('aria-label', `${contextLabel}: ${axisLabel}`);
      for (const level of axis.levels || []) {
        const value = Number(level.value);
        const button = node('button', 'rkf-customization-risk-simulator-value');
        button.type = 'button';
        button.setAttribute('role', 'radio');
        button.tabIndex = -1;
        button.dataset.axisKey = axis.key;
        button.dataset.value = String(value);
        button.append(
          node('span', 'rkf-customization-risk-simulator-number', String(value)),
          node('span', 'rkf-customization-risk-simulator-caption', simulatorLevelLabel(level)),
        );
        button.setAttribute('aria-label', `${value} ${simulatorLevelLabel(level)}`);
        button.addEventListener('click', () => {
          bucket[axis.key] = value;
          updateSimulator();
        });
        button.addEventListener('keydown', (event) => {
          const buttons = [...scale.querySelectorAll('[role="radio"]')];
          const currentIndex = buttons.indexOf(button);
          let nextIndex = currentIndex;
          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            nextIndex = (currentIndex + 1) % buttons.length;
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
          } else if (event.key === 'Home') {
            nextIndex = 0;
          } else if (event.key === 'End') {
            nextIndex = buttons.length - 1;
          } else {
            return;
          }
          event.preventDefault();
          buttons[nextIndex]?.click();
          buttons[nextIndex]?.focus();
        });
        selections.push({ axisKey: axis.key, bucketName, button, value });
        scale.appendChild(button);
      }
      axisBlock.append(axisHeading, scale);
      target.appendChild(axisBlock);
    }

    const sharedPanel = node(
      'section',
      'rkf-customization-risk-simulator-panel rkf-customization-risk-simulator-panel--shared',
    );
    sharedPanel.appendChild(node('h5', '', tx('Schutzbedarf', 'Protection need')));
    const sharedAxes = (model.axes || []).filter((axis) => axis.shared);
    if (sharedAxes.length) {
      sharedAxes.forEach((axis) => appendAxis(sharedPanel, axis, state.shared, 'shared'));
    } else {
      sharedPanel.appendChild(
        node(
          'p',
          'rkf-customization-risk-simulator-empty',
          tx(
            'Dieses Modell verwendet keine gemeinsame Systemklassifikation.',
            'This model has no shared system classification.',
          ),
        ),
      );
    }
    stage.appendChild(sharedPanel);

    for (const panel of [
      ['inherent', tx('Inhärentes Risiko (vor Maßnahmen)', 'Inherent risk (before controls)')],
      ['residual', tx('Restrisiko (mit umgesetzten Maßnahmen)', 'Residual risk (with implemented measures)')],
    ]) {
      const [panelName, panelLabel] = panel;
      const panelNode = node('section', 'rkf-customization-risk-simulator-panel');
      panelNode.appendChild(node('h5', '', panelLabel));
      for (const axis of (model.axes || []).filter((candidate) => !candidate.shared)) {
        appendAxis(panelNode, axis, state[panelName], panelName);
      }
      const result = node('div', 'rkf-customization-risk-simulator-result');
      const score = node('strong', 'rkf-customization-risk-simulator-score');
      const band = node('span', 'rkf-customization-risk-simulator-band');
      const calculation = node('p', 'rkf-customization-risk-simulator-calculation');
      result.append(node('span', '', tx('Risikohöhe', 'Risk score')), score, band, calculation);
      panelNode.appendChild(result);
      outputs.push({ panelName, score, band, calculation });
      stage.appendChild(panelNode);
    }
    simulator.appendChild(stage);

    if ((model.axes || []).some((axis) => axis.shared && axis.scoring === false)) {
      simulator.appendChild(
        node(
          'p',
          'rkf-customization-risk-simulator-footnote',
          tx(
            'Der Schutzbedarf bleibt als mögliche Schadenhöhe dokumentiert, fließt in diesem Modell jedoch nicht zusätzlich in die Risikohöhe ein.',
            'Protection need remains documented as potential damage, but this model does not add it separately to the risk score.',
          ),
        ),
      );
    }

    function updateSimulator() {
      for (const selection of selections) {
        const selectedValue = state[selection.bucketName]?.[selection.axisKey];
        const selected = Number(selectedValue) === selection.value;
        selection.button.classList.toggle('is-selected', selected);
        selection.button.setAttribute('aria-checked', String(selected));
        selection.button.tabIndex = selected ? 0 : -1;
      }
      for (const output of outputs) {
        const values = { ...state.shared, ...state[output.panelName] };
        const result = evaluateValues(model, values);
        const bandLabel =
          localizedDescriptorText(result.band) || result.band?.id || emptyWord('notRated');
        output.score.textContent =
          result.score == null ? emptyWord('notRated') : String(result.score);
        output.band.textContent = bandLabel;
        output.band.className = `rkf-customization-risk-simulator-band ${result.cssClass || ''}`;
        const axisTerms = scoringAxes(model).map((axis) => {
          const axisLabel = localizedDescriptorText(axis) || axis.key;
          return `${axisLabel} ${values[axis.key]}`;
        });
        const operator = model.aggregation?.type === 'product' ? ' × ' : ' + ';
        output.calculation.textContent = tx(
          `Berechnung: ${axisTerms.join(operator)} = ${result.score ?? emptyWord('notRated')}`,
          `Calculation: ${axisTerms.join(operator)} = ${result.score ?? emptyWord('notRated')}`,
        );
      }
    }

    updateSimulator();
    return simulator;
  }

  function renderRiskModel() {
    content.appendChild(
      editorSectionTitle(
        tx('Risikomodell auswählen', 'Select risk model'),
        'riskModel',
        tx(
          'Vergleichen Sie die geprüften Modelle direkt in der Vorschau. Eine feste Auswahl wird erst bei ausdrücklicher Zuweisung für ein Assessment wirksam.',
          'Compare the reviewed models directly in the preview. An explicit selection applies to an assessment only after assignment.',
        ),
      ),
    );
    const cards = node('div', 'rkf-customization-risk-options');
    cards.dataset.customizationField = 'risk-model';
    cards.setAttribute('role', 'radiogroup');
    cards.setAttribute('aria-label', tx('Risikomodell auswählen', 'Select risk model'));
    const selected = draft.riskConfiguration?.presetId || '';
    const defaultId = getBuildDefaultRiskModelId();
    const defaultModel = getBuildDefaultRiskModel();
    cards.dataset.buildDefaultModel = defaultId;
    const optionsData = [
      {
        id: '',
        label: tx('Standard der Anwendung', 'Application default'),
        detail: tx(
          `Keine feste Modellvorgabe im Profil. Aktuell ausgeliefert: ${riskModelDisplayLabel(defaultModel)}.`,
          `No fixed model selection in the profile. Currently shipped: ${riskModelDisplayLabel(defaultModel)}.`,
        ),
        helpId: 'riskModelBuildDefault',
        model: defaultModel,
      },
      ...listRiskModelPresets().map((preset) => ({
        id: preset.id,
        label: scaleRangesInWords(getRiskModelPresetLabel(preset.id, language())),
        detail: tx(...RISK_MODEL_DETAILS[preset.id]),
        helpId: RISK_MODEL_HELP_IDS[preset.id],
        model: resolveRiskModelPreset(preset.id),
      })),
    ];
    for (const optionData of optionsData) {
      const option = node('div', 'rkf-customization-risk-option');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'rkf-customization-risk-model';
      radio.value = optionData.id;
      radio.id = nextFieldControlId('risk-model');
      radio.checked = selected === optionData.id;
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        const selectedModelId = optionData.id;
        if (!optionData.id) delete draft.riskConfiguration;
        else {
          draft.riskConfiguration = {
            schemaVersion: 'riskfant.project-risk-model.v1',
            mode: 'preset',
            presetId: optionData.id,
          };
        }
        changed();
        renderCurrentStep();
        focusAfterRender(() =>
          [...content.querySelectorAll('input[name="rkf-customization-risk-model"]')].find(
            (candidate) => candidate.value === selectedModelId,
          ),
        );
      });
      const copy = node('label', 'rkf-customization-risk-option-copy');
      copy.htmlFor = radio.id;
      copy.append(node('strong', '', optionData.label), node('span', '', optionData.detail));
      option.append(radio, copy, infoButton(optionData.helpId));
      cards.appendChild(option);
    }
    const selectedOption = optionsData.find((optionData) => optionData.id === selected);
    content.append(cards, renderRiskModelSimulator(selectedOption?.model || defaultModel));
  }

  function renderGuidance() {
    content.appendChild(
      editorSectionTitle(
        tx('Kundenspezifische Bewertungshinweise', 'Customer-specific assessment guidance'),
        'guidance',
        tx(
          'Ergänzen Sie die Standarderläuterungen um kundenspezifische Definitionen, Beispiele und Vorgaben. Skalen und Berechnung bleiben unverändert.',
          'Extend the standard explanations with customer-specific definitions, examples and rules. Scales and calculations remain unchanged.',
        ),
      ),
    );
    const list = node('div', 'rkf-customization-guidance-list');
    for (const id of GUIDANCE_OVERRIDE_IDS) {
      const enabled = Boolean(draft.guidanceOverrides?.[id]);
      const card = node(
        'article',
        `rkf-customization-guidance-card${enabled ? ' is-enabled' : ''}`,
      );
      card.dataset.customizationField = `${guidanceAnchor(id)}-card`;
      const header = node('header', 'rkf-customization-guidance-card-header');
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = enabled;
      toggle.dataset.customizationGuidanceToggle = id;
      toggle.setAttribute(
        'aria-label',
        tx(`${GUIDANCE_LABELS[id][0]} individualisieren`, `Customise ${GUIDANCE_LABELS[id][1]}`),
      );
      toggle.addEventListener('change', async () => {
        draft.guidanceOverrides ||= {};
        if (toggle.checked) draft.guidanceOverrides[id] ||= guidanceDraft();
        else {
          const existingGuidance = draft.guidanceOverrides[id];
          if (
            hasMeaningfulValue(existingGuidance) &&
            !(await confirmAsync({
              title: tx('Ausgefüllte Hinweise entfernen?', 'Remove completed guidance?'),
              body: tx(
                `Beschreibungen, Beispiele und Bewertungsvorgaben zu „${GUIDANCE_LABELS[id][0]}“ werden unwiderruflich aus diesem Profil gelöscht.`,
                `Descriptions, examples and assessment rules for “${GUIDANCE_LABELS[id][1]}” will be deleted irreversibly from this profile.`,
              ),
              icon: 'danger',
              confirmLabel: tx('Hinweise entfernen', 'Remove guidance'),
              cancelLabel: tx('Abbrechen', 'Cancel'),
              confirmClass: 'danger',
            }))
          ) {
            toggle.checked = true;
            toggle.focus();
            return;
          }
          delete draft.guidanceOverrides[id];
        }
        changed();
        renderCurrentStep();
        focusAfterRender(() =>
          [...content.querySelectorAll('[data-customization-guidance-toggle]')].find(
            (candidate) => candidate.dataset.customizationGuidanceToggle === id,
          ),
        );
      });
      const copy = node('div', '');
      copy.append(
        node('h4', '', tx(...GUIDANCE_LABELS[id])),
        node(
          'span',
          '',
          enabled
            ? tx('Kundenspezifische Ergänzung aktiv', 'Customer-specific addition enabled')
            : tx('Nur Standarderläuterung', 'Standard explanation only'),
        ),
      );
      header.append(toggle, copy, infoButton(GUIDANCE_HELP_IDS[id]));
      card.appendChild(header);
      if (enabled) {
        const entry = draft.guidanceOverrides[id];
        const fields = node('div', 'rkf-customization-guidance-fields');
        fields.append(
          localizedFields({
            target: entry,
            key: 'description',
            label: tx('Beschreibung', 'Description'),
            helpId: 'guidanceDescription',
            rows: 3,
            required: true,
            fieldAnchor: `${guidanceAnchor(id)}-description`,
          }),
        );
        for (const [key, labelText, helpId] of [
          ['examples', tx('Beispiele', 'Examples'), 'guidanceExamples'],
          ['assessmentRules', tx('Bewertungsvorgaben', 'Assessment rules'), 'guidanceRules'],
        ]) {
          const pair = node('div', 'rkf-customization-editor-localized');
          for (const locale of ['de', 'en']) {
            pair.appendChild(
              createInputField({
                label: `${labelText} (${locale.toUpperCase()})`,
                helpId,
                value: localizedListLines(entry[key], locale),
                rows: 3,
                fieldAnchor: `${guidanceAnchor(id)}-${key}-${locale}`,
                placeholder: tx('Ein Eintrag pro Zeile', 'One entry per line'),
                onInput: (value) => {
                  entry[key] = updateLocalizedList(entry[key], locale, value);
                  changed();
                },
              }),
            );
          }
          fields.appendChild(pair);
        }
        card.appendChild(fields);
      }
      list.appendChild(card);
    }
    content.appendChild(list);
  }

  function renderThreatPicker(control) {
    const section = node('section', 'rkf-customization-threat-picker');
    section.dataset.customizationField = 'threat-links';
    const header = node('header', 'rkf-customization-editor-subheading');
    header.append(
      node('h4', '', tx('Bedrohungszuordnung', 'Threat links')),
      infoButton('threatLinks'),
    );
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = tx('Bedrohungen durchsuchen …', 'Search threats …');
    search.setAttribute('aria-label', tx('Bedrohungen durchsuchen', 'Search threats'));
    const choices = node('div', 'rkf-customization-threat-options');
    const selected = new Set(control.sourceThreatIds || []);
    for (const threat of listThreats()) {
      const label = node('label', 'rkf-customization-threat-option');
      label.dataset.search = `${threat.id} ${threat.label}`.toLocaleLowerCase(language());
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = threat.id;
      checkbox.checked = selected.has(threat.id);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selected.add(threat.id);
        else selected.delete(threat.id);
        control.sourceThreatIds = [...selected];
        changed();
      });
      label.append(checkbox, node('span', '', threat.id), node('span', '', threat.label));
      choices.appendChild(label);
    }
    search.addEventListener('input', () => {
      const query = search.value.trim().toLocaleLowerCase(language());
      choices.querySelectorAll('.rkf-customization-threat-option').forEach((choice) => {
        choice.classList.toggle(
          'is-filtered',
          Boolean(query) && !choice.dataset.search.includes(query),
        );
      });
    });
    section.append(header, search, choices);
    return section;
  }

  function renderControlEditor(control) {
    const form = node('div', 'rkf-customization-control-form');
    const essential = node('div', 'rkf-customization-editor-form-grid');
    essential.append(
      createInputField({
        label: tx('Maßnahmen-ID', 'Control ID'),
        helpId: 'controlId',
        value: control.id,
        required: true,
        wide: true,
        fieldAnchor: 'control-id',
        onInput: (value) => {
          control.id = value;
          changed();
          renderControlListLabels();
        },
      }),
      localizedFields({
        target: control,
        key: 'title',
        label: tx('Maßnahmenname', 'Control name'),
        helpId: 'controlTitle',
        required: true,
        fieldAnchor: 'control-title',
      }),
      localizedFields({
        target: control,
        key: 'controlObjective',
        label: tx('Ziel der Maßnahme', 'Control objective'),
        helpId: 'controlObjective',
        rows: 3,
        required: true,
        fieldAnchor: 'control-objective',
      }),
      createInputField({
        label: tx('Technische Nachweiskategorie', 'Technical evidence category'),
        helpId: 'evidenceType',
        value: control.evidenceType,
        required: true,
        placeholder: 'control-evidence',
        fieldAnchor: 'evidence-type',
        onInput: (value) => {
          control.evidenceType = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Verantwortliche Rolle', 'Owner role'),
        helpId: 'ownerRole',
        value: control.ownerRole,
        required: true,
        placeholder: 'AI Governance / Risk Owner',
        fieldAnchor: 'owner-role',
        onInput: (value) => {
          control.ownerRole = value;
          changed();
        },
      }),
    );
    form.append(essential, renderThreatPicker(control));

    const details = document.createElement('details');
    details.className = 'rkf-customization-control-details';
    const summary = document.createElement('summary');
    summary.textContent = tx(
      'Umsetzung, Nachweise und Angebot ergänzen',
      'Add implementation, evidence and offering',
    );
    details.appendChild(summary);
    const advanced = node('div', 'rkf-customization-editor-form-grid');
    advanced.append(
      localizedFields({
        target: control,
        key: 'applicabilityCondition',
        label: tx('Wann ist die Maßnahme anwendbar?', 'When does the control apply?'),
        helpId: 'applicability',
        rows: 3,
        fieldAnchor: 'applicability',
      }),
    );
    const implementationPair = node('div', 'rkf-customization-editor-localized');
    for (const locale of ['de', 'en']) {
      implementationPair.appendChild(
        createInputField({
          label: `${tx('Umsetzungsschritte', 'Implementation steps')} (${locale.toUpperCase()})`,
          helpId: 'implementation',
          value: localizedListLines(control.implementationSteps, locale),
          rows: 4,
          fieldAnchor: `implementation-${locale}`,
          placeholder: tx('Ein Schritt pro Zeile', 'One step per line'),
          onInput: (value) => {
            control.implementationSteps = updateLocalizedList(
              control.implementationSteps,
              locale,
              value,
            );
            changed();
          },
        }),
      );
    }
    advanced.append(
      implementationPair,
      localizedFields({
        target: control,
        key: 'testProcedure',
        label: tx('Prüfverfahren', 'Test procedure'),
        helpId: 'testProcedure',
        rows: 3,
        fieldAnchor: 'test-procedure',
      }),
      localizedFields({
        target: control,
        key: 'evidenceExample',
        label: tx('Nachweisbeispiel', 'Evidence example'),
        helpId: 'evidenceExample',
        rows: 3,
        fieldAnchor: 'evidence-example',
      }),
      localizedFields({
        target: control,
        key: 'residualRiskCriterion',
        label: tx('Kriterium für das verbleibende Risiko', 'Criterion for remaining risk'),
        helpId: 'residualCriterion',
        rows: 3,
        fieldAnchor: 'residual-criterion',
      }),
      createInputField({
        label: tx('Prüffrequenz', 'Review frequency'),
        helpId: 'frequency',
        value: control.frequency || '',
        fieldAnchor: 'frequency',
        onInput: (value) => {
          control.frequency = value;
          changed();
        },
      }),
      createSelectField({
        label: tx('Wirkungsrichtung', 'Direction of effect'),
        helpId: 'strength',
        value: control.controlStrength || '',
        fieldAnchor: 'strength',
        options: [
          { value: '', label: tx('Nicht festgelegt', 'Not specified') },
          { value: 'preventive', label: tx('Vorbeugend (präventiv)', 'Preventive') },
          { value: 'detective', label: tx('Erkennend (detektiv)', 'Detective') },
        ],
        onChange: (value) => {
          control.controlStrength = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Erwarteter Umsetzungsreifegrad', 'Expected implementation maturity'),
        helpId: 'maturity',
        value: control.maturityLevel || '',
        fieldAnchor: 'maturity',
        onInput: (value) => {
          control.maturityLevel = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Maßnahmenversion', 'Control version'),
        helpId: 'controlVersion',
        value: control.version || '',
        fieldAnchor: 'control-version',
        onInput: (value) => {
          control.version = value;
          changed();
        },
      }),
    );

    const mappingTitle = node('div', 'rkf-customization-editor-subheading');
    mappingTitle.dataset.customizationField = 'mappings';
    mappingTitle.append(
      node('h4', '', tx('Norm- und Framework-Referenzen', 'Standard and framework references')),
      infoButton('mappings'),
    );
    advanced.appendChild(mappingTitle);
    for (const [key, labels] of Object.entries(MAPPING_FIELD_LABELS)) {
      advanced.appendChild(
        createInputField({
          label: tx(...labels),
          helpId: MAPPING_HELP_IDS[key],
          value: (control.mappings?.[key] || []).join(', '),
          fieldAnchor: `mapping-${key}`,
          onInput: (value) => {
            control.mappings ||= {};
            control.mappings[key] = splitList(value);
            changed();
          },
        }),
      );
    }

    const offeringTitle = node('div', 'rkf-customization-editor-subheading');
    offeringTitle.dataset.customizationField = 'offering';
    offeringTitle.append(
      node('h4', '', tx('Produkt- und Angebotsbezug', 'Product and offering reference')),
      infoButton('offering'),
    );
    advanced.append(
      offeringTitle,
      createInputField({
        label: tx('Anbieter', 'Provider'),
        helpId: 'offeringProvider',
        value: control.offering?.providerName || '',
        fieldAnchor: 'offering-provider',
        onInput: (value) => {
          control.offering ||= {};
          control.offering.providerName = value;
          changed();
        },
      }),
      createInputField({
        label: tx('Angebotsreferenz', 'Offering reference'),
        helpId: 'offeringReference',
        value: control.offering?.offerReference || '',
        fieldAnchor: 'offering-reference',
        onInput: (value) => {
          control.offering ||= {};
          control.offering.offerReference = value;
          changed();
        },
      }),
      localizedFields({
        target: (control.offering ||= {}),
        key: 'productName',
        label: tx('Produktname', 'Product name'),
        helpId: 'offeringProduct',
        fieldAnchor: 'offering-product',
      }),
      localizedFields({
        target: control.offering,
        key: 'note',
        label: tx('Angebotshinweis', 'Offering note'),
        helpId: 'offeringNote',
        rows: 3,
        fieldAnchor: 'offering-note',
      }),
    );
    details.appendChild(advanced);
    form.appendChild(details);
    return form;
  }

  let controlList = null;
  function renderControlListLabels() {
    if (!controlList) return;
    controlList.querySelectorAll('[data-control-index]').forEach((button) => {
      const index = Number(button.dataset.controlIndex);
      const control = draft.controls[index];
      const title = control?.title?.[language()] || control?.title?.de || control?.title?.en;
      const label = button.querySelector('.rkf-customization-control-list-label');
      if (label)
        label.textContent =
          title || control?.id || tx(`Maßnahme ${index + 1}`, `Control ${index + 1}`);
    });
  }

  function renderControls() {
    content.appendChild(
      editorSectionTitle(
        tx('Zusätzliche Maßnahmen zusammenstellen', 'Build additional controls'),
        'controls',
        tx(
          'Zusätzliche Maßnahmen ergänzen den Standardkatalog, erscheinen nur an zugeordneten Bedrohungen und senken keinen Risikowert automatisch.',
          'Additional controls extend the standard catalogue, appear only for linked threats and never lower a risk value automatically.',
        ),
      ),
    );
    const workspace = node('div', 'rkf-customization-control-workspace');
    const sidebar = node('aside', 'rkf-customization-control-sidebar');
    const add = actionButton(tx('Neue Maßnahme', 'New control'), 'primary');
    add.classList.add('rkf-customization-control-add');
    add.addEventListener('click', () => {
      draft.controls.push(controlDraft(draft.profileId, draft.controls.length));
      selectedControlIndex = draft.controls.length - 1;
      changed();
      renderCurrentStep();
      focusAfterRender(() =>
        content.querySelector('[data-customization-field="control-id"] input'),
      );
    });
    controlList = node('div', 'rkf-customization-control-list');
    draft.controls.forEach((control, index) => {
      const item = node(
        'button',
        `rkf-customization-control-list-item${index === selectedControlIndex ? ' is-active' : ''}`,
      );
      item.type = 'button';
      item.dataset.controlIndex = String(index);
      item.setAttribute('aria-current', index === selectedControlIndex ? 'true' : 'false');
      const label = node(
        'span',
        'rkf-customization-control-list-label',
        control.title?.[language()] ||
          control.title?.de ||
          control.id ||
          tx(`Maßnahme ${index + 1}`, `Control ${index + 1}`),
      );
      item.append(node('span', 'rkf-customization-control-list-number', String(index + 1)), label);
      item.addEventListener('click', () => {
        selectedControlIndex = index;
        renderCurrentStep();
        focusAfterRender(() => content.querySelector(`[data-control-index="${index}"]`));
      });
      controlList.appendChild(item);
    });
    sidebar.append(add, controlList);
    const editor = node('div', 'rkf-customization-control-editor');
    if (selectedControlIndex >= 0 && draft.controls[selectedControlIndex]) {
      const toolbar = node('div', 'rkf-customization-control-toolbar');
      toolbar.appendChild(
        node(
          'strong',
          '',
          tx(
            `Maßnahme ${selectedControlIndex + 1} bearbeiten`,
            `Edit control ${selectedControlIndex + 1}`,
          ),
        ),
      );
      const remove = actionButton(tx('Entfernen', 'Remove'), 'danger');
      remove.addEventListener('click', async () => {
        const control = draft.controls[selectedControlIndex];
        if (
          hasPopulatedControl(control, draft.profileId) &&
          !(await confirmAsync({
            title: tx('Ausgefüllte Maßnahme entfernen?', 'Remove completed control?'),
            body: tx(
              'Alle Beschreibungen, Zuordnungen, Referenzen und Angebotsangaben dieser Maßnahme werden unwiderruflich aus dem Profil gelöscht.',
              'All descriptions, links, references and offering details for this control will be deleted irreversibly from the profile.',
            ),
            icon: 'danger',
            confirmLabel: tx('Maßnahme entfernen', 'Remove control'),
            cancelLabel: tx('Abbrechen', 'Cancel'),
            confirmClass: 'danger',
          }))
        ) {
          remove.focus();
          return;
        }
        draft.controls.splice(selectedControlIndex, 1);
        selectedControlIndex = Math.min(selectedControlIndex, draft.controls.length - 1);
        changed();
        renderCurrentStep();
        focusAfterRender(() =>
          selectedControlIndex >= 0
            ? content.querySelector(`[data-control-index="${selectedControlIndex}"]`)
            : content.querySelector('.rkf-customization-control-add'),
        );
      });
      toolbar.appendChild(remove);
      editor.append(toolbar, renderControlEditor(draft.controls[selectedControlIndex]));
    } else {
      const empty = node('div', 'rkf-customization-editor-empty');
      empty.append(
        infoButton('controls'),
        node('h4', '', tx('Noch keine zusätzliche Maßnahme', 'No additional control yet')),
        node(
          'p',
          '',
          tx(
            'Erstellen Sie eine Maßnahme, wenn sie den Standardkatalog fachlich ergänzt. Ziel, Zuständigkeit und mindestens eine Bedrohungszuordnung sind verpflichtend.',
            'Create a control when it adds professional value to the standard catalogue. Objective, accountable role and at least one threat link are required.',
          ),
        ),
      );
      editor.appendChild(empty);
    }
    workspace.append(sidebar, editor);
    content.appendChild(workspace);
  }

  function reviewSummary(result) {
    const profile = normaliseCustomizationProfileDraft(draft);
    const summary = node('div', 'rkf-customization-review-summary');
    const items = [
      [tx('Anzeigename', 'Display name'), profile.displayName?.[language()] || emptyWord()],
      [tx('Technische Profil-ID', 'Technical profile ID'), profile.profileId || emptyWord()],
      [tx('Version', 'Version'), profile.profileVersion || emptyWord()],
      [tx('Maßnahmen', 'Controls'), String(profile.controls.length)],
      [tx('Hinweise', 'Guidance'), String(Object.keys(profile.guidanceOverrides || {}).length)],
      [
        tx('Risikomodell', 'Risk model'),
        profile.riskConfiguration?.presetId
          ? scaleRangesInWords(
              getRiskModelPresetLabel(profile.riskConfiguration.presetId, language()),
            )
          : tx('Auslieferungsstandard', 'Shipped default'),
      ],
    ];
    for (const [label, value] of items) {
      const item = node('div', '');
      item.append(node('span', '', label), node('strong', '', value));
      summary.appendChild(item);
    }
    const resultTone = !result ? 'is-neutral' : result.ok ? 'is-success' : 'is-error';
    const resultBox = node('div', `rkf-customization-review-result ${resultTone}`);
    resultBox.append(
      node(
        'strong',
        '',
        !result
          ? tx('Profil noch nicht geprüft', 'Profile not yet validated')
          : result.ok
            ? tx('Profil vollständig geprüft', 'Profile fully validated')
            : tx('Profil ist noch nicht vollständig', 'Profile is not complete yet'),
      ),
    );
    if (!result) {
      resultBox.appendChild(
        node(
          'p',
          '',
          tx(
            'Starten Sie die vollständige Prüfung, um offene Angaben und technische Formatfehler mit direkten Absprungpunkten anzuzeigen.',
            'Run the full validation to display missing values and technical format errors with direct navigation links.',
          ),
        ),
      );
    } else if (result.ok) {
      resultBox.appendChild(
        node(
          'p',
          '',
          tx(
            'Schema, DE/EN-Parität, Bedrohungszuordnungen, Größenlimits und Modellvorgabe wurden erfolgreich geprüft.',
            'Schema, DE/EN parity, threat links, size limits and model selection passed validation.',
          ),
        ),
      );
      const unusedGuidanceIds = result.preview?.unusedGuidanceIds || [];
      if (unusedGuidanceIds.length) {
        const labels = unusedGuidanceIds.map((id) => {
          const label = GUIDANCE_LABELS[id] || [id, id];
          return tx(...label);
        });
        const warning = node('div', 'rkf-customization-review-warning');
        warning.append(
          node(
            'strong',
            '',
            tx(
              'Hinweise außerhalb des gewählten Risikomodells',
              'Guidance outside the selected risk model',
            ),
          ),
          node(
            'p',
            '',
            tx(
              `Diese gültigen Hinweise werden im gewählten Risikomodell nicht angezeigt: ${labels.join(', ')}.`,
              `These valid guidance entries are not shown by the selected risk model: ${labels.join(', ')}.`,
            ),
          ),
        );
        resultBox.appendChild(warning);
      }
    } else {
      const list = node('ul', 'rkf-customization-errors');
      const issues = uniqueValidationIssues(result.errors || []);
      const visibleIssueLimit = 18;
      for (const issue of issues.slice(0, visibleIssueLimit)) {
        const target = validationTarget(issue);
        const item = node('li', '');
        const link = node('button', 'rkf-customization-review-error-link', target.label);
        link.type = 'button';
        link.dataset.validationPath = String(issue?.path || '$');
        link.dataset.validationStep = target.step;
        link.dataset.validationField = target.field;
        link.dataset.actionLabel = tx('Zum Feld', 'Go to field');
        link.addEventListener('click', () => jumpToValidationIssue(issue));
        item.appendChild(link);
        list.appendChild(item);
      }
      if (issues.length > visibleIssueLimit) {
        list.appendChild(
          node(
            'li',
            'rkf-customization-errors-more',
            tx(
              `Weitere ${issues.length - visibleIssueLimit} offene Angaben sind über die Fehlerzähler der Schritte erreichbar. Korrigieren Sie zunächst die angezeigten Felder und prüfen Sie das Profil danach erneut.`,
              `${issues.length - visibleIssueLimit} additional missing values are available through the step error counters. Correct the displayed fields first, then validate the profile again.`,
            ),
          ),
        );
      }
      resultBox.appendChild(list);
    }
    const jsonDetails = document.createElement('details');
    jsonDetails.className = 'rkf-customization-json-preview';
    const jsonSummary = document.createElement('summary');
    jsonSummary.textContent = tx('Normiertes JSON ansehen', 'View normalised JSON');
    const pre = node('pre', '', serializeCustomizationProfileDraft(draft));
    jsonDetails.append(jsonSummary, pre);
    content.append(summary, resultBox, jsonDetails);
  }

  function renderReview(result = validationResult) {
    content.appendChild(
      editorSectionTitle(
        tx('Profil prüfen und bereitstellen', 'Validate and prepare profile'),
        'export',
        tx(
          'Die lokale Prüfung zeigt offene Angaben als direkte Sprungziele. Speichern und Übernehmen verwenden denselben strengen Validator.',
          'Local validation presents missing values as direct navigation targets. Saving and acceptance use the same strict validator.',
        ),
      ),
    );
    reviewSummary(result);
  }

  function renderCurrentStep() {
    closeInfoPanel({ restoreFocus: false });
    content.replaceChildren();
    navButtons.forEach((button, id) => {
      const active = id === activeStep;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-current', active ? 'step' : 'false');
    });
    updateNavigationIssues();
    if (activeStep === 'details') renderDetails();
    else if (activeStep === 'risk') renderRiskModel();
    else if (activeStep === 'guidance') renderGuidance();
    else if (activeStep === 'controls') renderControls();
    else renderReview();
  }

  async function validateDraft({ announce = true } = {}) {
    const validationId = ++validationSequence;
    const revisionAtStart = draftRevision;
    setValidationBusy(true);
    setValidationBadge(tx('Wird geprüft …', 'Validating …'), 'pending');
    if (announce)
      setFooterStatus(
        tx('Profil wird vollständig lokal geprüft …', 'Validating profile entirely locally …'),
        'pending',
      );
    let serialised = null;
    let validationTimer = null;
    try {
      serialised = serializeCustomizationProfileDraft(draft);
      const configuredTimeout = Number(options.validationTimeoutMs);
      const timeoutMs =
        Number.isFinite(configuredTimeout) && configuredTimeout > 0
          ? configuredTimeout
          : DEFAULT_PROFILE_VALIDATION_TIMEOUT_MS;
      let result = await Promise.race([
        validateCustomizationProfile(serialised),
        new Promise((_, reject) => {
          validationTimer = setTimeout(() => {
            reject(new Error(`Profile validation exceeded ${timeoutMs} ms.`));
          }, timeoutMs);
        }),
      ]);
      if (validationId !== validationSequence || revisionAtStart !== draftRevision) {
        const staleResult = {
          ok: false,
          stale: true,
          errors: [
            {
              code: 'draft-changed-during-validation',
              path: '$',
              message: tx(
                'Der Entwurf wurde während der Prüfung geändert.',
                'The draft changed while validation was running.',
              ),
            },
          ],
          json: null,
        };
        if (validationId === validationSequence) {
          validationResult = staleResult;
          setValidationBadge(
            tx('Erneute Prüfung erforderlich', 'Validation required again'),
            'pending',
          );
          setFooterStatus(
            tx(
              'Der Entwurf wurde während der Prüfung geändert. Bitte erneut prüfen.',
              'The draft changed while validation was running. Validate it again.',
            ),
            'pending',
          );
          if (activeStep === 'review') renderCurrentStep();
        }
        return staleResult;
      }
      if (
        result.ok &&
        hasCommittedProfileVersion &&
        (sourceRequiresMigration ||
          serialised !== committedDraftJson ||
          (committedFingerprint &&
            result.profile?.provenance?.fingerprint !== committedFingerprint)) &&
        result.profile?.profileVersion === committedProfileVersion
      ) {
        result = {
          ...result,
          ok: false,
          errors: [
            ...(result.errors || []),
            {
              code: 'profile-version-not-incremented',
              path: '$.profileVersion',
              message: 'Profile content changed without increasing the profile version.',
            },
          ],
        };
      }
      validationResult = result;
      updateNavigationIssues();
      if (result.ok) {
        setValidationBadge(tx('Vollständig geprüft', 'Fully validated'), 'success');
        if (announce)
          setFooterStatus(
            tx(
              'Profil vollständig geprüft. Sie können es jetzt speichern oder als Portfolio-Profil übernehmen.',
              'Profile fully validated. You can now save it or set it as the portfolio profile.',
            ),
            'success',
          );
      } else {
        setValidationBadge(
          tx(
            `${result.errors?.length || 0} offene Angaben und Fehler`,
            `${result.errors?.length || 0} missing values and errors`,
          ),
          'error',
        );
        if (announce)
          setFooterStatus(
            tx(
              'Bitte die markierten Profilangaben vervollständigen.',
              'Complete the highlighted profile values.',
            ),
            'error',
          );
      }
      if (activeStep === 'review') renderCurrentStep();
      return { ...result, json: serialised };
    } catch (error) {
      const failed = {
        ok: false,
        errors: [
          {
            code: 'profile-validation-runtime-failed',
            path: '$',
            message: tx(
              'Die Profilprüfung konnte nicht abgeschlossen werden. Bitte erneut versuchen.',
              'Profile validation could not be completed. Try again.',
            ),
          },
        ],
        error,
        json: null,
      };
      if (validationId === validationSequence && revisionAtStart === draftRevision) {
        validationResult = failed;
        updateNavigationIssues();
        setValidationBadge(tx('Prüfung fehlgeschlagen', 'Validation failed'), 'error');
        setFooterStatus(failed.errors[0].message, 'error');
        if (activeStep === 'review') renderCurrentStep();
      }
      return failed;
    } finally {
      if (validationTimer != null) clearTimeout(validationTimer);
      if (validationId === validationSequence) setValidationBusy(false);
    }
  }

  function selectStep(id) {
    activeStep = id;
    renderCurrentStep();
    if (id === 'review') void validateDraft({ announce: false });
  }

  backButton.addEventListener('click', () => {
    closeInfoPanel({ restoreFocus: false });
    options.onBack?.(clone(draft), editorState());
  });
  validateButton.addEventListener('click', async () => {
    const result = await validateDraft();
    if (!result.ok) selectStep('review');
  });
  exportButton.addEventListener('click', async () => {
    const result = await validateDraft();
    if (!result.ok) {
      selectStep('review');
      return;
    }
    saveJson(result.json, customizationProfileDraftFilename(draft));
    commitVersionBaseline(result);
    dirty = false;
    publishDraft();
    setFooterStatus(
      tx('Normiertes JSON wurde gespeichert.', 'Normalised JSON was saved.'),
      'success',
    );
    options.onExport?.(clone(draft), result);
  });
  activateButton.addEventListener('click', async () => {
    const result = await validateDraft();
    if (!result.ok) {
      selectStep('review');
      return;
    }
    const activationRevision = draftRevision;
    activateButton.disabled = true;
    setFooterStatus(
      tx('Profil wird als Portfolio-Profil übernommen …', 'Setting portfolio profile …'),
      'pending',
    );
    try {
      const activated = await options.onActivate?.(result.json, result);
      if (activated?.ok === false) {
        setFooterStatus(
          activated.reason === 'portfolio-profile-changed'
            ? tx(
                'Die Portfolio-Vorlage wurde während der Prüfung in einem anderen Vorgang geändert. Es wurde nichts überschrieben. Kehren Sie zur Übersicht zurück, prüfen Sie den aktuellen Stand und bestätigen Sie danach erneut.',
                'The portfolio template changed in another operation during validation. Nothing was overwritten. Return to the overview, review the current state, then confirm again.',
              )
            : tx(
                'Das Profil konnte nicht übernommen werden. Das bisherige Portfolio-Profil bleibt aktiv. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
                'The profile could not be applied. The previous portfolio profile remains active. Check the available local storage and try again.',
              ),
          'error',
        );
      } else {
        commitVersionBaseline(result);
        if (draftRevision === activationRevision) {
          dirty = false;
          publishDraft();
          setFooterStatus(
            tx(
              'Das Profil wurde als Portfolio-Profil übernommen. Noch wurde kein Assessment geändert; dafür ist eine ausdrückliche Zuweisung erforderlich.',
              'The profile was set as the portfolio profile. No assessment has changed; explicit assignment is required.',
            ),
            'success',
          );
        } else {
          dirty = true;
          validationResult = null;
          setValidationBadge(tx('Änderungen nicht geprüft', 'Changes not validated'), 'pending');
          publishDraft();
          setFooterStatus(
            tx(
              'Der zuvor geprüfte Stand wurde als Portfolio-Profil übernommen. Parallel vorgenommene Änderungen bleiben als ungeprüfter Entwurf erhalten.',
              'The previously validated state was set as the portfolio profile. Concurrent changes remain as an unvalidated draft.',
            ),
            'pending',
          );
        }
      }
    } catch {
      setFooterStatus(
        tx(
          'Das Profil konnte nicht übernommen werden. Das bisherige Portfolio-Profil bleibt aktiv. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
          'The profile could not be applied. The previous portfolio profile remains active. Check the available local storage and try again.',
        ),
        'error',
      );
    } finally {
      activateButton.disabled = false;
    }
  });

  renderCurrentStep();
  publishDraft();
  return {
    element: root,
    getDraft: () => clone(draft),
    isDirty: () => dirty,
    validate: validateDraft,
    destroy: () => {
      validationSequence += 1;
      closeInfoPanel({ restoreFocus: false });
    },
  };
}
