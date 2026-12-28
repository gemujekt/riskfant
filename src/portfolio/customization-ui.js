/**
 * @file portfolio/customization-ui.js
 * @module portfolio/customization-ui
 *
 * Offline manager for additive consultant controls/guidance and one
 * project-bound reviewed risk-model preset. Loaded dynamically by the
 * portfolio view (ui-v2/views/portfolio.js).
 */

import './customization-ui.css';
import { rkfConfirmAsync } from '../components/confirm.js';
import { showModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  clearActiveCustomizationProfile,
  exportCustomizationProfile,
  exportCustomizationProfileRecovery,
  getCustomizationProfileStatus,
  KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
  replaceActiveCustomizationProfile,
  resetCorruptedCustomizationProfileStorage,
  validateCustomizationProfileImport,
} from '../controls/control-library-store.js';
import { readCustomizationProfileFile } from '../controls/customization-profile.js';
import { createCustomizationProfileTemplate } from '../data/customization-profile-template.js';
import {
  getBuildDefaultRiskModelId,
  getRiskModelPresetLabel,
} from '../data/risk-model/runtime-presets.js';
import { getActiveProjectId, listProjects } from './projects-store.js';
import {
  blocksRiskModel,
  clearCustomizationProfileFromProject,
  inspectProjectCustomizationState,
  pinCustomizationProfileToProject,
} from './customization-project.js';
import { summarizeCustomizationProfileChanges } from './customization-assignment-diff.js';
import { createCustomizationProfileEditor } from './customization-profile-editor.js';
import { createEmptyCustomizationProfileDraft } from './customization-profile-draft.js';
import { emptyWord, scaleRangesInWords } from '../utils/display-words.js';

function tx(de, en) {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? en : de;
  } catch {
    return de;
  }
}

// A failed pre-check always renders its reasons in the error list below the
// status line, so the status points there instead of a bare "failed".
function validationFailedText() {
  return tx(
    'Die Datei kann so nicht übernommen werden. Die Gründe stehen in der Liste darunter.',
    'The file cannot be accepted as it is. The reasons are listed below.',
  );
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

function button(label, className = 'secondary') {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `rkf-modal-btn ${className}`;
  element.textContent = label;
  return element;
}

function shortenFingerprint(value) {
  const text = String(value || '');
  if (text.length <= 24) return text || emptyWord();
  return `${text.slice(0, 15)}…${text.slice(-8)}`;
}

function confirmationIdentity(value, maxLength = 120) {
  const normalized = String(value ?? '')
    .normalize('NFKC')
    .replace(
      /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  const characters = Array.from(normalized);
  return characters.length > maxLength
    ? `${characters.slice(0, Math.max(1, maxLength - 1)).join('')}…`
    : normalized;
}

function localised(value) {
  if (!value || typeof value !== 'object') return '';
  return tx(value.de || value.en || '', value.en || value.de || '');
}

function currentLanguage() {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function riskModelName(presetId) {
  const requestedId = String(presetId || '');
  const id = requestedId || getBuildDefaultRiskModelId();
  let label = id;
  try {
    label = scaleRangesInWords(getRiskModelPresetLabel(id, currentLanguage()));
  } catch {
    /* A reviewed descriptor outside the preset registry has no registry label; the id is shown. */
  }
  return requestedId ? label : tx(`Auslieferungsstandard: ${label}`, `Shipped default: ${label}`);
}

/** Why an assessment keeps its risk model, and the way on. */
const otherModelReason = () =>
  tx(
    'In diesem Assessment sind bereits Bedrohungen als relevant entschieden oder bewertet. Sein Risikomodell steht deshalb fest. Legen Sie für dieses Profil ein neues Assessment an.',
    'Threats of this assessment are already decided as relevant or rated, so its risk model is fixed. Create a new assessment for this profile.',
  );

function guidanceName(helpId) {
  const labels = {
    'risk.likelihood': tx('Eintrittswahrscheinlichkeit', 'Likelihood'),
    'risk.impact': tx('Auswirkung', 'Impact'),
    'risk.exploitability': tx('Ausnutzbarkeit', 'Exploitability'),
    'risk.protectionNeed': tx('Schutzbedarf', 'Protection need'),
    'risk.inherent': tx('Inhärentes Risiko', 'Inherent risk'),
    'risk.residual': tx('Restrisiko', 'Residual risk'),
  };
  return labels[helpId] || String(helpId || '');
}

function profileStatus(profile, source = 'project-pin') {
  return {
    ok: true,
    present: true,
    source,
    profileId: profile.profileId,
    profileVersion: profile.profileVersion,
    displayName: profile.displayName,
    controlCount: Array.isArray(profile.controls) ? profile.controls.length : 0,
    guidanceOverrideCount: Object.keys(profile.guidanceOverrides || {}).length,
    riskModelPresetId: profile.riskConfiguration?.presetId || '',
    fingerprint: profile.provenance?.fingerprint || '',
    profile,
  };
}

function assignmentChangeSummary(currentProfile, targetProfile) {
  const before = currentProfile && typeof currentProfile === 'object' ? currentProfile : null;
  const target = targetProfile && typeof targetProfile === 'object' ? targetProfile : {};
  const changes = summarizeCustomizationProfileChanges(before, target);
  const { controls, guidance } = changes;
  const beforeModel = changes.beforeRiskModelId || getBuildDefaultRiskModelId();
  const targetModel = changes.targetRiskModelId || getBuildDefaultRiskModelId();
  const beforeName = before
    ? confirmationIdentity(
        `${localised(before.displayName) || before.profileId || emptyWord()} ${before.profileVersion || ''}`,
        160,
      )
    : tx('Standardprofil', 'Standard profile');
  const targetName = confirmationIdentity(
    `${localised(target.displayName) || target.profileId || emptyWord()} ${target.profileVersion || ''}`,
    160,
  );
  const lines = [
    tx(
      'Änderungen gegenüber dem bisherigen Assessment-Stand:',
      'Changes from the current assessment state:',
    ),
    tx(
      `Profilstand: ${beforeName} → ${targetName}`,
      `Profile version: ${beforeName} → ${targetName}`,
    ),
    tx(
      `Maßnahmen: +${controls.added} hinzugefügt, −${controls.removed} entfernt, ${controls.changed} inhaltlich geändert`,
      `Controls: +${controls.added} added, −${controls.removed} removed, ${controls.changed} content changes`,
    ),
    tx(
      `Hinweistexte: +${guidance.added} hinzugefügt, −${guidance.removed} entfernt, ${guidance.changed} inhaltlich geändert`,
      `Guidance texts: +${guidance.added} added, −${guidance.removed} removed, ${guidance.changed} content changes`,
    ),
  ];
  if (beforeModel !== targetModel) {
    lines.push(
      tx(
        `Risikomodell: ${riskModelName(beforeModel)} → ${riskModelName(targetModel)}`,
        `Risk model: ${riskModelName(beforeModel)} → ${riskModelName(targetModel)}`,
      ),
    );
  } else {
    lines.push(tx('Risikomodell: unverändert', 'Risk model: unchanged'));
  }
  return lines.join('\n');
}

/** Read one arbitrary project pin without changing the active project or runtime model. */
function readProjectCustomizationStatus(projectId) {
  if (!projectId) return { ok: false, present: false, reason: 'no-project-selected' };
  const inspection = inspectProjectCustomizationState(projectId);
  const pin = inspection.pin?.valid ? profileStatus(inspection.pin.profile, 'project-pin') : null;
  const embedded = inspection.embedded?.valid
    ? profileStatus(inspection.embedded.profile, 'assessment-embedded')
    : null;
  const primary = pin || embedded;
  const unassigned = inspection.state === 'unassigned';
  return {
    ...(primary || {}),
    ok: inspection.ok === true && inspection.openable === true,
    present: Boolean(inspection.pin?.present || inspection.embedded?.present),
    profileReadable: Boolean(primary),
    state: inspection.state || 'invalid',
    reason: inspection.reason || 'invalid-project-snapshot',
    openable: inspection.openable === true,
    repairable: inspection.state === 'repairable',
    needsResolution: inspection.state === 'needs-resolution',
    invalid: inspection.state === 'invalid',
    pin,
    embedded,
    snapshotRaw: inspection.snapshotRaw,
    unassigned,
  };
}

function snapshotOf(status) {
  try {
    return JSON.parse(status.snapshotRaw);
  } catch {
    return null;
  }
}

function assignedProfileRawFromStatus(status) {
  if (typeof status?.snapshotRaw !== 'string') return { ok: false };
  try {
    const snapshot = JSON.parse(status.snapshotRaw);
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      return { ok: false };
    }
    return {
      ok: true,
      raw: Object.hasOwn(snapshot, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE)
        ? snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]
        : null,
    };
  } catch {
    return { ok: false };
  }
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

function appendDefinition(list, label, value) {
  const item = node('div', 'rkf-customization-definition-item');
  const term = node('dt', '', label);
  const description = node('dd', '', value == null || value === '' ? emptyWord() : value);
  // Whole sentences get the full row instead of a narrow tile.
  if (String(value ?? '').length > 90) item.classList.add('is-wide');
  item.append(term, description);
  list.appendChild(item);
}

function sectionHeading(step, eyebrow, title) {
  const header = node('header', 'rkf-customization-section-header');
  const marker = node('span', 'rkf-customization-step', step);
  marker.setAttribute('aria-hidden', 'true');
  const copy = node('div', 'rkf-customization-section-heading');
  copy.append(node('span', 'rkf-customization-eyebrow', eyebrow), node('h3', '', title));
  header.append(marker, copy);
  return header;
}

function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

const PROFILE_ERROR_COPY = Object.freeze({
  'invalid-json': [
    'Die Datei enthält kein gültiges JSON.',
    'The file does not contain valid JSON.',
  ],
  'size-limit': [
    'Die Datei überschreitet das Größenlimit von 2 MB.',
    'The file exceeds the 2 MB size limit.',
  ],
  'invalid-file': ['Bitte wählen Sie eine lesbare JSON-Datei aus.', 'Select a readable JSON file.'],
  'file-read-failed': [
    'Die Datei konnte nicht gelesen werden. Prüfen Sie die Datei und die Zugriffsberechtigung.',
    'The file could not be read. Check the file and its access permission.',
  ],
  'file-read-timeout': [
    'Das Lesen der Datei hat zu lange gedauert. Versuchen Sie es erneut oder wählen Sie eine lokale Kopie der Datei.',
    'Reading the file took too long. Retry or select a local copy of the file.',
  ],
  'not-serializable': [
    'Das Profil enthält Werte, die nicht als JSON verarbeitet werden können.',
    'The profile contains values that cannot be processed as JSON.',
  ],
  'invalid-type': [
    'Das Feld hat nicht das erwartete Format, beispielsweise Text, Liste oder Objekt.',
    'The field does not have the expected format, such as text, list or object.',
  ],
  'missing-property': ['Diese Pflichtangabe fehlt.', 'This required value is missing.'],
  'missing-language': [
    'Der Inhalt muss vollständig auf Deutsch und Englisch vorliegen.',
    'The content must be provided completely in German and English.',
  ],
  'empty-text': ['Bitte füllen Sie dieses Pflichtfeld aus.', 'Complete this required field.'],
  'text-too-long': [
    'Der Text überschreitet die für dieses Feld zulässige Länge.',
    'The text exceeds the maximum length allowed for this field.',
  ],
  'plain-text-only': [
    'Verwenden Sie ausschließlich Klartext ohne HTML-Tags oder Steuerzeichen.',
    'Use plain text only, without HTML tags or control characters.',
  ],
  'unknown-property': [
    'Dieses Feld gehört nicht zum unterstützten Profilformat. Entfernen oder korrigieren Sie es.',
    'This field is not part of the supported profile format. Remove or correct it.',
  ],
  'invalid-profile-id': [
    'Diese Meldung betrifft nicht den Anzeigenamen. Die technische Profil-ID muss mit einem Kleinbuchstaben beginnen und mindestens einen Punkt enthalten; nach jedem Punkt folgt ein Kleinbuchstabe oder eine Ziffer. Sonst sind nur Kleinbuchstaben, Ziffern und Bindestriche zulässig, zum Beispiel „example-consulting.ai-governance“.',
    'This message does not concern the display name. The technical profile ID must start with a lowercase letter and contain at least one dot; every dot is followed by a lowercase letter or digit. Otherwise only lowercase letters, digits and hyphens are allowed, for example “example-consulting.ai-governance”.',
  ],
  'invalid-profile-version': [
    'Verwenden Sie eine eindeutige Version ohne Leerzeichen oder unsichtbare Zeichen, zum Beispiel „1.0.0“. Zulässig sind ASCII-Buchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.',
    'Use an unambiguous version without spaces or invisible characters, for example “1.0.0”. ASCII letters, digits, dots, hyphens and underscores are allowed.',
  ],
  'unknown-threat-id': [
    'Die zugeordnete Bedrohung ist im aktiven Bedrohungskatalog nicht vorhanden.',
    'The linked threat is not present in the active threat catalogue.',
  ],
  'invalid-threat-id': [
    'Verwenden Sie eine stabile Bedrohungs-ID im Format T-001 bis T-9999.',
    'Use a stable threat ID in the format T-001 through T-9999.',
  ],
  'invalid-control-id': [
    'Die Maßnahmen-ID muss mit der Profil-ID und einem Punkt beginnen und darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten.',
    'The control ID must start with the profile ID followed by a dot and may contain only lowercase letters, digits and hyphens.',
  ],
  'invalid-item-count': [
    'Jede Maßnahme benötigt mindestens eine und höchstens 64 Bedrohungszuordnungen.',
    'Every control needs between one and 64 threat links.',
  ],
  'built-in-collision': [
    'Eine Maßnahmen-ID kollidiert mit dem ausgelieferten Standardkatalog.',
    'A control ID collides with the shipped standard catalogue.',
  ],
  'duplicate-control-id': [
    'Eine Maßnahmen-ID wird mehrfach verwendet.',
    'A control ID is duplicated.',
  ],
  'duplicate-value': [
    'Dieser Eintrag ist innerhalb des Feldes bereits vorhanden.',
    'This entry already exists within the field.',
  ],
  'too-many-items': [
    'Das Feld enthält mehr Einträge als im Profilformat zulässig.',
    'The field contains more entries than the profile format allows.',
  ],
  'invalid-enum': [
    'Der angegebene Auswahlwert wird für dieses Feld nicht unterstützt.',
    'The selected value is not supported for this field.',
  ],
  'unsupported-version': [
    'Die Schema- oder Datenversion wird nicht unterstützt.',
    'The schema or data version is not supported.',
  ],
  'too-many-controls': [
    'Ein Profil darf höchstens 500 zusätzliche Maßnahmen enthalten.',
    'A profile may contain at most 500 additional controls.',
  ],
  'fingerprint-mismatch': [
    'Der Profilinhalt stimmt nicht mit seiner SHA-256-Prüfsumme überein. Verwenden Sie eine unveränderte Datei oder erzeugen Sie das Profil erneut.',
    'The profile content does not match its SHA-256 fingerprint. Use an unchanged file or create the profile again.',
  ],
  'invalid-fingerprint': [
    'Die SHA-256-Prüfsumme hat nicht das erwartete Format.',
    'The SHA-256 fingerprint does not have the expected format.',
  ],
  'invalid-date': [
    'Der Zeitstempel muss als gültige UTC-Zeit im ISO-8601-Format angegeben sein.',
    'The timestamp must be a valid UTC time in ISO 8601 format.',
  ],
  'invalid-provenance': [
    'Die Herkunftsangabe entspricht nicht dem für externe Individualisierungsprofile vorgesehenen Format.',
    'The provenance value does not match the format required for external customisation profiles.',
  ],
  'missing-provenance': [
    'Dem gespeicherten Profil fehlen die erforderlichen Herkunfts- und Integritätsangaben.',
    'The stored profile is missing the required provenance and integrity information.',
  ],
  'inconsistent-provenance': [
    'Die Herkunftsangaben der Maßnahme stimmen nicht mit dem übergeordneten Profil überein.',
    'The control provenance does not match its containing profile.',
  ],
  'snapshot-size-limit': [
    'Das geprüfte Profil ist nach Ergänzung der Herkunftsangaben zu groß für die sichere Speicherung im Assessment.',
    'After adding provenance information, the validated profile is too large for safe storage in the assessment.',
  ],
  'fingerprint-failed': [
    'Die lokale SHA-256-Prüfsumme konnte nicht berechnet werden. Die Datei wurde nicht importiert; das bisherige Portfolio-Profil bleibt erhalten. Prüfen Sie die Browserumgebung und versuchen Sie es erneut.',
    'The local SHA-256 fingerprint could not be calculated. The file was not imported; the previous portfolio profile remains active. Check the browser environment and try again.',
  ],
});

const PROFILE_FIELD_COPY = Object.freeze({
  schemaVersion: ['Formatversion', 'Format version'],
  profileId: ['Technische Profil-ID', 'Technical profile ID'],
  profileVersion: ['Profilversion', 'Profile version'],
  displayName: ['Anzeigename', 'Display name'],
  publisher: ['Herausgeber', 'Publisher'],
  name: ['Name', 'Name'],
  reference: ['Referenz', 'Reference'],
  contact: ['Kontakt', 'Contact'],
  controls: ['Individuelle Maßnahmen', 'Custom controls'],
  id: ['Maßnahmen-ID', 'Control ID'],
  title: ['Maßnahmenname', 'Control name'],
  controlObjective: ['Ziel der Maßnahme', 'Control objective'],
  ownerRole: ['Verantwortliche Rolle', 'Owner role'],
  sourceThreatIds: ['Bedrohungszuordnung', 'Threat link'],
  applicabilityCondition: ['Anwendbarkeit', 'Applicability'],
  implementationSteps: ['Umsetzungsschritt', 'Implementation step'],
  evidenceType: ['Technische Nachweiskategorie', 'Technical evidence category'],
  evidenceExample: ['Nachweisbeispiel', 'Evidence example'],
  testProcedure: ['Prüfverfahren', 'Test procedure'],
  residualRiskCriterion: ['Restrisiko-Kriterium', 'Residual-risk criterion'],
  frequency: ['Prüffrequenz', 'Review frequency'],
  controlStrength: ['Wirkungsrichtung', 'Direction of effect'],
  maturityLevel: ['Reifegrad', 'Maturity level'],
  version: ['Maßnahmenversion', 'Control version'],
  reviewStatus: ['Prüfstatus', 'Review status'],
  mappings: ['Norm- und Framework-Referenzen', 'Standard and framework references'],
  offering: ['Produkt- und Angebotsbezug', 'Product and offering reference'],
  providerName: ['Anbieter', 'Provider'],
  offerReference: ['Angebotsreferenz', 'Offering reference'],
  productName: ['Produktname', 'Product name'],
  note: ['Angebotshinweis', 'Offering note'],
  guidanceOverrides: ['Individuelle Bewertungshinweise', 'Custom assessment guidance'],
  description: ['Beschreibung', 'Description'],
  examples: ['Beispiel', 'Example'],
  assessmentRules: ['Bewertungsvorgabe', 'Assessment rule'],
  riskConfiguration: ['Risikomodell', 'Risk model'],
  mode: ['Modellmodus', 'Model mode'],
  presetId: ['Risikomodell', 'Risk model'],
  provenance: ['Herkunfts- und Integritätsangaben', 'Provenance and integrity information'],
  source: ['Herkunft', 'Source'],
  importedAt: ['Importzeitpunkt', 'Import timestamp'],
  fingerprint: ['SHA-256-Prüfsumme', 'SHA-256 fingerprint'],
  trustStatus: ['Vertrauensstatus', 'Trust status'],
  derivedFrom: ['Herkunftsart', 'Provenance type'],
});

const FRAMEWORK_FIELD_COPY = Object.freeze({
  owasp: ['OWASP', 'OWASP'],
  nist: ['NIST', 'NIST'],
  mitre: ['MITRE', 'MITRE'],
  euAiAct: ['EU AI Act', 'EU AI Act'],
  gdpr: ['DSGVO', 'GDPR'],
  iso: ['ISO', 'ISO'],
  iso27001: ['ISO/IEC 27001', 'ISO/IEC 27001'],
  iso42001: ['ISO/IEC 42001', 'ISO/IEC 42001'],
  bsi: ['BSI', 'BSI'],
});

function languageSuffix(path) {
  const locale = String(path || '').match(/\.(de|en)(?:$|\.|\[)/)?.[1];
  if (!locale) return '';
  const name = locale === 'de' ? tx('Deutsch', 'German') : tx('Englisch', 'English');
  return ` (${name})`;
}

function indexedSuffix(path) {
  const match = String(path || '').match(/\[(\d+)\](?!.*\[\d+\])/);
  return match ? tx(`, Eintrag ${Number(match[1]) + 1}`, `, entry ${Number(match[1]) + 1}`) : '';
}

/** Convert validator metadata into a stable, human-readable field location. */
function profileErrorField(path) {
  const value = String(path || '$');
  if (value === '$') return tx('Profildatei', 'Profile file');

  const controlMatch = value.match(/^\$\.controls\[(\d+)\](?:\.(.*))?$/);
  if (controlMatch) {
    const controlNumber = Number(controlMatch[1]) + 1;
    const propertyPath = controlMatch[2] || '';
    const parts = propertyPath.split(/[.[]/).filter(Boolean);
    const property =
      [...parts].reverse().find((part) => Object.hasOwn(PROFILE_FIELD_COPY, part)) || '';
    const framework = parts.find((part) => Object.hasOwn(FRAMEWORK_FIELD_COPY, part));
    const label = framework
      ? `${tx(...PROFILE_FIELD_COPY.mappings)}, ${tx(...FRAMEWORK_FIELD_COPY[framework])}`
      : property
        ? tx(...PROFILE_FIELD_COPY[property])
        : tx('Angaben zur Maßnahme', 'Control details');
    return `${tx(`Maßnahme ${controlNumber}`, `Control ${controlNumber}`)} → ${label}${indexedSuffix(propertyPath)}${languageSuffix(propertyPath)}`;
  }

  if (value.startsWith('$.guidanceOverrides.')) {
    const helpId = [
      'risk.likelihood',
      'risk.impact',
      'risk.exploitability',
      'risk.protectionNeed',
      'risk.inherent',
      'risk.residual',
    ].find((id) => value.startsWith(`$.guidanceOverrides.${id}`));
    const remainder = helpId ? value.slice(`$.guidanceOverrides.${helpId}`.length) : value;
    const property = remainder.includes('.examples')
      ? 'examples'
      : remainder.includes('.assessmentRules')
        ? 'assessmentRules'
        : 'description';
    const concept = helpId ? guidanceName(helpId) : tx('Bewertungshinweis', 'Assessment guidance');
    return `${concept} → ${tx(...PROFILE_FIELD_COPY[property])}${indexedSuffix(remainder)}${languageSuffix(remainder)}`;
  }

  const parts = value
    .replace(/^\$\.?/, '')
    .split(/[.[]/)
    .filter(Boolean);
  const property = [...parts].reverse().find((part) => Object.hasOwn(PROFILE_FIELD_COPY, part));
  const label = property
    ? tx(...PROFILE_FIELD_COPY[property])
    : tx('Nicht unterstütztes Profilfeld', 'Unsupported profile field');
  return `${label}${indexedSuffix(value)}${languageSuffix(value)}`;
}

function profileErrorMessage(entry) {
  const copy = PROFILE_ERROR_COPY[entry?.code];
  if (copy) return tx(copy[0], copy[1]);
  return entry?.message || entry?.code || tx('Ungültige Eingabe', 'Invalid input');
}

function renderErrors(container, errors = []) {
  container.replaceChildren();
  if (!errors.length) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  const title = node(
    'strong',
    '',
    tx(
      'Das Profil kann so noch nicht geprüft und übernommen werden.',
      'The profile cannot yet be validated and accepted in this form.',
    ),
  );
  const list = node('ul', 'rkf-customization-errors');
  errors.slice(0, 12).forEach((entry) => {
    const item = node('li', '', `${profileErrorField(entry?.path)}: ${profileErrorMessage(entry)}`);
    if (entry?.path) item.dataset.validationPath = String(entry.path);
    list.appendChild(item);
  });
  if (errors.length > 12) {
    list.appendChild(
      node(
        'li',
        '',
        tx(`Weitere ${errors.length - 12} Fehler`, `${errors.length - 12} more errors`),
      ),
    );
  }
  container.append(title, list);
}

/** Open the additive offline customization manager. */
export function openCustomizationManager(options = {}) {
  if (typeof document === 'undefined') return null;

  // Host services: by default the app modal, confirm and toast; a host shell passes its own
  // dialog, confirm and toast so the same manager runs inside it.
  const hostServices = options.host || {};
  const openModal = hostServices.showModal || showModal;
  const confirmAsync = hostServices.confirm || rkfConfirmAsync;
  const notify = hostServices.toast || toast;
  // A host with one assessment always open and no overview to return to words the hint for the
  // open assessment itself ({ required, status, hint }).
  const activeAssessmentCopy = hostServices.activeAssessmentCopy || {};

  let pendingText = '';
  let pendingValidation = null;
  let pendingFile = null;
  let selectedFile = null;
  let fileValidationSequence = 0;
  let portfolioImportBusy = false;
  let assignmentBusy = false;
  let assignmentProjectId = '';
  let cancelPendingAssignmentReview = null;
  let activeEditor = null;
  let editorDraft = null;
  let editorDraftDirty = false;
  let editorDraftVersionBaseline = null;
  let recoveryBackupRaw = null;
  const buildDefaultModelLabel = riskModelName('');
  const buildDefaultPresetLabel = riskModelName(getBuildDefaultRiskModelId());

  const shell = node('div', 'rkf-customization-shell');
  const root = node('div', 'rkf-customization-root');
  const editorHost = node('div', 'rkf-customization-editor-host');
  editorHost.hidden = true;
  const profileSection = node(
    'section',
    'rkf-customization-section rkf-customization-section--profile',
  );
  profileSection.appendChild(
    sectionHeading(
      '1',
      tx('Überblick', 'Overview'),
      tx('Aktives Portfolio-Profil', 'Active portfolio profile'),
    ),
  );
  const profileState = node('div', 'rkf-customization-profile');
  const profileActions = node('div', 'rkf-customization-actions rkf-customization-profile-actions');
  const editActiveButton = button(
    tx('Portfolio-Profil ansehen und bearbeiten', 'View and edit portfolio profile'),
  );
  editActiveButton.disabled = true;
  profileActions.appendChild(editActiveButton);
  profileSection.append(profileState, profileActions);

  const importSection = node(
    'section',
    'rkf-customization-section rkf-customization-section--import',
  );
  importSection.appendChild(
    sectionHeading(
      '2',
      tx('Import', 'Import'),
      tx('JSON prüfen und öffnen', 'Validate and open JSON'),
    ),
  );
  importSection.appendChild(
    node(
      'p',
      'rkf-customization-help',
      tx(
        'Die Datei wird vollständig lokal auf Schema, Größenlimit, DE/EN-Texte, Maßnahmen, Bedrohungszuordnungen und erlaubte Risikomodelle geprüft. Die Prüfung bewertet die technische Verwendbarkeit, nicht die fachliche Eignung.',
        'The file is validated entirely locally for schema, size limit, DE/EN content, controls, threat links and allowed risk models. Validation checks technical usability, not professional suitability.',
      ),
    ),
  );
  const fileField = node('div', 'rkf-customization-upload-field');
  const fileFieldLabel = node(
    'span',
    'rkf-customization-label',
    tx('Individualisierungsprofil auswählen', 'Choose customisation profile'),
  );
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'application/json,.json';
  fileInput.className = 'rkf-customization-file';
  fileInput.id = 'rkf-customization-file-input';
  fileInput.setAttribute('aria-label', tx('JSON-Datei auswählen', 'Choose JSON file'));
  fileInput.setAttribute(
    'aria-describedby',
    'rkf-customization-upload-hint rkf-customization-file-state',
  );

  const dropZone = node('label', 'rkf-customization-dropzone');
  dropZone.htmlFor = fileInput.id;
  const uploadIcon = node('span', 'rkf-customization-upload-icon');
  uploadIcon.setAttribute('aria-hidden', 'true');
  const uploadCopy = node('span', 'rkf-customization-upload-copy');
  uploadCopy.append(
    node('strong', '', tx('JSON-Datei hier ablegen', 'Drop JSON file here')),
    node('span', '', tx('oder vom Gerät auswählen', 'or choose from your device')),
  );
  const browseAction = node(
    'span',
    'rkf-customization-browse-action',
    tx('Datei auswählen', 'Choose file'),
  );
  const uploadHint = node(
    'span',
    'rkf-customization-upload-hint',
    tx('JSON, maximal 2 MB', 'JSON, maximum 2 MB'),
  );
  uploadHint.id = 'rkf-customization-upload-hint';
  dropZone.append(fileInput, uploadIcon, uploadCopy, browseAction, uploadHint);

  const fileDetails = node('div', 'rkf-customization-file-details');
  fileDetails.hidden = true;
  const fileDetailsIcon = node('span', 'rkf-customization-file-icon', 'JSON');
  fileDetailsIcon.setAttribute('aria-hidden', 'true');
  const fileDetailsCopy = node('span', 'rkf-customization-file-copy');
  const fileName = node('strong', 'rkf-customization-file-name');
  const fileMeta = node('span', 'rkf-customization-file-meta');
  fileDetailsCopy.append(fileName, fileMeta);
  const fileReady = node(
    'span',
    'rkf-customization-file-ready',
    tx('Bereit zur Prüfung', 'Ready to validate'),
  );
  fileDetails.append(fileDetailsIcon, fileDetailsCopy, fileReady);
  fileField.append(fileFieldLabel, dropZone, fileDetails);
  importSection.appendChild(fileField);

  const validationState = node('p', 'rkf-customization-status');
  validationState.id = 'rkf-customization-file-state';
  validationState.setAttribute('role', 'status');
  validationState.setAttribute('aria-live', 'polite');
  validationState.classList.add('is-neutral');
  validationState.textContent = tx('Noch keine Datei geprüft.', 'No file validated yet.');
  const errorBox = node('div', 'rkf-customization-alert');
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;
  const preview = node('dl', 'rkf-customization-definition');
  preview.hidden = true;

  const validateButton = button(tx('Datei vorprüfen', 'Validate file'));
  const importButton = button(
    tx('Als Portfolio-Profil übernehmen', 'Set as portfolio profile'),
    'primary',
  );
  importButton.disabled = true;
  const editValidatedButton = button(tx('Profil ansehen und anpassen', 'Review and edit profile'));
  editValidatedButton.disabled = true;
  const importActions = node('div', 'rkf-customization-actions');
  importActions.append(validateButton, editValidatedButton, importButton);
  importSection.append(validationState, errorBox, preview, importActions);

  const builderSection = node(
    'section',
    'rkf-customization-section rkf-customization-section--builder',
  );
  builderSection.appendChild(
    sectionHeading(
      '3',
      tx('Erstellen & bearbeiten', 'Create & edit'),
      tx('Profil ohne JSON-Kenntnisse gestalten', 'Build a profile without editing JSON'),
    ),
  );
  builderSection.appendChild(
    node(
      'p',
      'rkf-customization-help',
      tx(
        'Der geführte Dialog erzeugt dasselbe normierte Format wie der JSON-Import. Alle Inhalte bleiben lokal; ein erfolgreiches Prüfergebnis ist keine fachliche Freigabe.',
        'The guided editor creates the same normalised format as JSON import. All content remains local; successful validation is not professional approval.',
      ),
    ),
  );
  const builderActions = node('div', 'rkf-customization-actions');
  const createProfileButton = button(tx('Neues Profil erstellen', 'Create new profile'), 'primary');
  const continueDraftButton = button(tx('Entwurf fortsetzen', 'Continue draft'));
  continueDraftButton.hidden = true;
  builderActions.append(createProfileButton, continueDraftButton);
  builderSection.appendChild(builderActions);

  const assignmentSection = node(
    'section',
    'rkf-customization-section rkf-customization-section--assignment',
  );
  assignmentSection.appendChild(
    sectionHeading(
      '4',
      tx('Zuweisung', 'Assignment'),
      tx('Profil einem Assessment zuweisen', 'Assign profile to an assessment'),
    ),
  );
  assignmentSection.appendChild(
    node(
      'p',
      'rkf-customization-help',
      tx(
        `Die Zuweisung kopiert die aktive Profilversion als festen Stand in genau ein Assessment. Ohne Zuweisung gilt ${buildDefaultModelLabel}; es besteht keine Live-Verknüpfung zum Portfolio-Profil.`,
        `Assignment copies the active profile version into one assessment as a fixed copy. Without assignment, ${buildDefaultModelLabel} applies; there is no live link to the portfolio profile.`,
      ),
    ),
  );
  const projectLabel = node(
    'label',
    'rkf-customization-label',
    tx('Bestehendes Assessment', 'Existing assessment'),
  );
  const projectSelect = document.createElement('select');
  projectSelect.className = 'rkf-customization-select';
  const emptyOption = document.createElement('option');
  emptyOption.value = '';
  emptyOption.textContent = tx('Assessment auswählen …', 'Choose assessment …');
  projectSelect.appendChild(emptyOption);
  listProjects().forEach((project) => {
    const option = document.createElement('option');
    option.value = project.id;
    option.textContent = project.name || tx('Unbenanntes Assessment', 'Untitled assessment');
    projectSelect.appendChild(option);
  });
  const requestedProjectId = String(options.projectId || '').trim();
  if (
    requestedProjectId &&
    Array.from(projectSelect.options).some((option) => option.value === requestedProjectId)
  ) {
    projectSelect.value = requestedProjectId;
  }
  projectLabel.appendChild(projectSelect);
  const currentStateLabel = node(
    'span',
    'rkf-customization-label',
    tx('Aktueller Stand im Assessment', 'Current state in the assessment'),
  );
  currentStateLabel.id = 'rkf-customization-assignment-current-label';
  const projectState = node('dl', 'rkf-customization-definition');
  projectState.setAttribute('aria-live', 'polite');
  projectState.setAttribute('aria-atomic', 'true');
  projectState.setAttribute('aria-labelledby', currentStateLabel.id);
  const targetStateLabel = node(
    'span',
    'rkf-customization-label',
    tx('Zielstand nach bestätigter Zuweisung', 'Target state after confirmed assignment'),
  );
  targetStateLabel.id = 'rkf-customization-assignment-target-label';
  const targetState = node('dl', 'rkf-customization-definition');
  targetState.setAttribute('aria-live', 'polite');
  targetState.setAttribute('aria-atomic', 'true');
  targetState.setAttribute('aria-labelledby', targetStateLabel.id);
  const currentStatePanel = node('div', 'rkf-customization-assignment-panel');
  currentStatePanel.append(currentStateLabel, projectState);
  const targetStatePanel = node(
    'div',
    'rkf-customization-assignment-panel rkf-customization-assignment-panel--target',
  );
  targetStatePanel.append(targetStateLabel, targetState);
  const assignmentComparison = node('div', 'rkf-customization-assignment-comparison');
  assignmentComparison.append(currentStatePanel, targetStatePanel);
  const assignmentInstruction = node(
    'p',
    'rkf-customization-assignment-instruction',
    tx(
      'So bestätigen Sie die Zuweisung: Assessment auswählen, aktuellen und künftigen Stand vergleichen und anschließend „Zuweisung bestätigen“ wählen.',
      'To confirm the assignment, select an assessment, compare its current and future state, then choose “Confirm assignment”.',
    ),
  );
  assignmentInstruction.id = 'rkf-customization-assignment-instruction';
  const assignButton = button(tx('Zuweisung bestätigen', 'Confirm assignment'), 'primary');
  assignButton.setAttribute('aria-describedby', assignmentInstruction.id);
  const unassignButton = button(tx('Zugewiesenes Profil entfernen', 'Remove assigned profile'));
  const assignmentActions = node(
    'div',
    'rkf-customization-actions rkf-customization-assignment-actions',
  );
  assignmentActions.append(assignButton, unassignButton);
  const assignmentReview = node('section', 'rkf-customization-assignment-review');
  assignmentReview.hidden = true;
  assignmentReview.setAttribute('role', 'region');
  assignmentReview.setAttribute('aria-labelledby', 'rkf-customization-assignment-review-title');
  const assignmentReviewKicker = node(
    'span',
    'rkf-customization-assignment-review-kicker',
    tx('Letzte Prüfung', 'Final review'),
  );
  const assignmentReviewTitle = node(
    'h3',
    'rkf-customization-assignment-review-title',
    tx('Profilstand verbindlich zuweisen?', 'Assign this profile version?'),
  );
  assignmentReviewTitle.id = 'rkf-customization-assignment-review-title';
  assignmentReviewTitle.tabIndex = -1;
  const assignmentReviewIntro = node(
    'p',
    'rkf-customization-assignment-review-intro',
    tx(
      'Prüfen Sie Assessment, Profilstand und Änderungen. Erst „Jetzt zuweisen“ verändert den Assessment-Stand.',
      'Review the assessment, profile version and changes. The assessment state changes only after you choose “Assign now”.',
    ),
  );
  const assignmentReviewIdentity = node('dl', 'rkf-customization-assignment-review-identity');
  const assignmentReviewChangesTitle = node(
    'h4',
    'rkf-customization-assignment-review-subtitle',
    tx(
      'Änderungen gegenüber dem bisherigen Assessment-Stand',
      'Changes from the current assessment state',
    ),
  );
  const assignmentReviewChanges = node('ul', 'rkf-customization-assignment-review-changes');
  const assignmentReviewAssurance = node('p', 'rkf-customization-assignment-review-assurance');
  const assignmentReviewCancel = button(tx('Abbrechen', 'Cancel'));
  const assignmentReviewConfirm = button(tx('Jetzt zuweisen', 'Assign now'), 'primary');
  const assignmentReviewActions = node(
    'div',
    'rkf-customization-actions rkf-customization-assignment-review-actions',
  );
  assignmentReviewActions.append(assignmentReviewCancel, assignmentReviewConfirm);
  assignmentReview.append(
    assignmentReviewKicker,
    assignmentReviewTitle,
    assignmentReviewIntro,
    assignmentReviewIdentity,
    assignmentReviewChangesTitle,
    assignmentReviewChanges,
    assignmentReviewAssurance,
    assignmentReviewActions,
  );
  const assignmentState = node('p', 'rkf-customization-status');
  assignmentState.setAttribute('role', 'status');
  assignmentState.setAttribute('aria-live', 'polite');
  assignmentSection.append(
    projectLabel,
    assignmentInstruction,
    assignmentComparison,
    assignmentActions,
    assignmentReview,
    assignmentState,
  );

  const transferSection = node(
    'section',
    'rkf-customization-section rkf-customization-section--transfer',
  );
  transferSection.appendChild(
    sectionHeading(
      '5',
      tx('Verwaltung', 'Management'),
      tx(
        'Vorlage, Export und Portfolio-Profil verwalten',
        'Manage template, export and portfolio profile',
      ),
    ),
  );
  transferSection.appendChild(
    node(
      'p',
      'rkf-customization-help',
      tx(
        'Die JSON-Vorlage ist ein technisches Beispiel. Export und Entfernen betreffen nur das Portfolio-Profil; bereits zugewiesene Assessment-Stände bleiben unverändert.',
        'The JSON template is a technical example. Exporting or removing affects only the portfolio profile; assigned assessment states remain unchanged.',
      ),
    ),
  );
  const templateButton = button(tx('JSON-Vorlage speichern', 'Save JSON template'));
  const exportButton = button(
    tx('Portfolio-Profil als JSON speichern', 'Save portfolio profile as JSON'),
  );
  const clearButton = button(
    tx('Portfolio-Profil entfernen', 'Remove portfolio profile'),
    'danger',
  );
  const transferActions = node('div', 'rkf-customization-actions');
  transferActions.append(templateButton, exportButton, clearButton);
  const transferState = node('p', 'rkf-customization-status');
  transferState.setAttribute('role', 'status');
  transferState.setAttribute('aria-live', 'polite');
  transferSection.append(transferActions, transferState);

  if (hostServices.layout === 'workspace') {
    // Workspace layout: the profile and its management stay in view on the left, the three working
    // areas (import, create, assign) use the remaining width.
    const aside = node('div', 'rkf-customization-aside');
    aside.append(profileSection, transferSection);
    const main = node('div', 'rkf-customization-main');
    main.append(importSection, builderSection, assignmentSection);
    root.classList.add('rkf-customization-root--workspace');
    root.append(aside, main);
  } else {
    root.append(profileSection, importSection, builderSection, assignmentSection, transferSection);
  }
  shell.append(root, editorHost);

  const modal = openModal({
    id: 'rkf-customization-manager',
    title: tx('Anwendungsindividualisierung', 'Application customisation'),
    content: shell,
    boxClass: 'rkf-customization-modal',
    closeable: true,
    buttons: [
      {
        label: tx('Schließen', 'Close'),
        class: 'secondary',
        onclick: () => modal.close(),
      },
    ],
  });

  const closeModalWithoutDraftLoss = modal.close.bind(modal);
  let managerCloseNotified = false;
  function hasUnsavedDraft() {
    return Boolean(activeEditor?.isDirty?.() || editorDraftDirty);
  }

  async function confirmDiscardDraft() {
    if (!hasUnsavedDraft()) return true;
    return confirmAsync({
      title: tx('Ungespeicherte Änderungen verwerfen?', 'Discard unsaved changes?'),
      body: tx(
        'Der bisherige Entwurf enthält nicht gespeicherte Änderungen. Entwurf verwerfen und mit einem anderen Profil fortfahren?',
        'The previous draft contains unsaved changes. Discard it and continue with another profile?',
      ),
      icon: 'warn',
      confirmLabel: tx('Entwurf verwerfen', 'Discard draft'),
      cancelLabel: tx('Weiter bearbeiten', 'Continue editing'),
      confirmClass: 'danger',
    });
  }

  modal.close = async () => {
    if (
      hasUnsavedDraft() &&
      !(await confirmAsync({
        title: tx(
          'Dialog mit ungespeicherten Änderungen schließen?',
          'Close with unsaved changes?',
        ),
        body: tx(
          'Der aktuelle Entwurf enthält nicht gespeicherte Änderungen. Wirklich schließen?',
          'The current draft contains unsaved changes. Close anyway?',
        ),
        icon: 'warn',
        confirmLabel: tx('Trotzdem schließen', 'Close anyway'),
        cancelLabel: tx('Weiter bearbeiten', 'Continue editing'),
        confirmClass: 'danger',
      }))
    ) {
      return;
    }
    cancelPendingAssignmentReview?.();
    activeEditor?.destroy?.();
    activeEditor = null;
    closeModalWithoutDraftLoss();
    if (!managerCloseNotified) {
      managerCloseNotified = true;
      window.dispatchEvent(new CustomEvent('rkf:portfolio-project-health-changed'));
    }
  };

  function requestAssignmentConfirmation({
    projectName,
    profileName,
    version,
    fingerprint,
    changeSummary,
    replacementCopy,
  }) {
    cancelPendingAssignmentReview?.();
    assignmentReviewIdentity.replaceChildren();
    appendDefinition(assignmentReviewIdentity, tx('Assessment', 'Assessment'), projectName);
    appendDefinition(
      assignmentReviewIdentity,
      tx('Portfolio-Profil', 'Portfolio profile'),
      profileName,
    );
    appendDefinition(assignmentReviewIdentity, tx('Version', 'Version'), version);
    appendDefinition(
      assignmentReviewIdentity,
      tx('Inhaltsprüfsumme', 'Content fingerprint'),
      fingerprint,
    );
    assignmentReviewChanges.replaceChildren();
    String(changeSummary || '')
      .split('\n')
      .slice(1)
      .filter(Boolean)
      .forEach((line) => assignmentReviewChanges.appendChild(node('li', '', line)));
    assignmentReviewAssurance.textContent = tx(
      `Das Profil wird als stabiler, assessmenteigener Stand gespeichert. ${replacementCopy} Spätere Änderungen am Portfolio-Profil werden nicht automatisch übernommen.`,
      `The profile is stored as a stable assessment-specific copy. ${replacementCopy} Later changes to the portfolio profile are not applied automatically.`,
    );
    assignmentActions.hidden = true;
    assignmentReview.hidden = false;
    assignmentReview.scrollIntoView?.({ block: 'nearest' });
    assignmentReviewTitle.focus({ preventScroll: true });

    return new Promise((resolve) => {
      let settled = false;
      const finish = (confirmed) => {
        if (settled) return;
        settled = true;
        assignmentReviewCancel.removeEventListener('click', cancel);
        assignmentReviewConfirm.removeEventListener('click', confirm);
        assignmentReview.hidden = true;
        assignmentActions.hidden = false;
        cancelPendingAssignmentReview = null;
        if (confirmed) {
          assignmentState.tabIndex = -1;
          assignmentState.focus({ preventScroll: true });
        } else {
          assignButton.focus({ preventScroll: true });
        }
        resolve(confirmed);
      };
      const cancel = () => finish(false);
      const confirm = () => finish(true);
      cancelPendingAssignmentReview = cancel;
      assignmentReviewCancel.addEventListener('click', cancel);
      assignmentReviewConfirm.addEventListener('click', confirm);
    });
  }

  function showOverview(draft = null, state = null) {
    if (draft) editorDraft = draft;
    if (state && typeof state.dirty === 'boolean') editorDraftDirty = state.dirty;
    if (state?.versionBaseline) editorDraftVersionBaseline = state.versionBaseline;
    activeEditor?.destroy?.();
    activeEditor = null;
    root.hidden = false;
    editorHost.hidden = true;
    continueDraftButton.hidden = !editorDraft;
    refreshProfileState();
    requestAnimationFrame(() => {
      const focusTarget = editorDraft ? continueDraftButton : createProfileButton;
      if (focusTarget?.isConnected && !focusTarget.hidden) focusTarget.focus();
    });
  }

  function openProfileEditor(
    profile,
    mode = 'edit',
    { initialDirty = false, versionBaseline = null } = {},
  ) {
    const source = profile || editorDraft || createEmptyCustomizationProfileDraft();
    activeEditor?.destroy?.();
    root.hidden = true;
    editorHost.hidden = false;
    activeEditor = createCustomizationProfileEditor({
      profile: source,
      mode,
      initialDirty,
      versionBaseline,
      confirm: confirmAsync,
      onDraftChange: (draft, state) => {
        editorDraft = draft;
        editorDraftDirty = Boolean(state?.dirty);
        editorDraftVersionBaseline = state?.versionBaseline || null;
        continueDraftButton.hidden = false;
      },
      onBack: (draft, state) => showOverview(draft, state),
      onActivate: async (json) => {
        const imported = await replaceActiveCustomizationProfile(json);
        if (imported.ok) refreshProfileState();
        return imported;
      },
    });
    editorHost.replaceChildren(activeEditor.element);
    requestAnimationFrame(() => {
      activeEditor?.element?.querySelector('.rkf-customization-editor-back')?.focus();
    });
  }

  function setValidationState(message, tone = 'neutral') {
    validationState.textContent = message;
    validationState.classList.remove('is-neutral', 'is-pending', 'is-success', 'is-error');
    validationState.classList.add(`is-${tone}`);
    fileDetails.classList.remove('is-neutral', 'is-pending', 'is-success', 'is-error');
    fileDetails.classList.add(`is-${tone}`);
    fileReady.classList.remove('is-neutral', 'is-pending', 'is-success', 'is-error');
    fileReady.classList.add(`is-${tone}`);
    fileReady.textContent =
      {
        neutral: tx('Bereit zur Prüfung', 'Ready to validate'),
        pending: tx('Wird verarbeitet', 'Processing'),
        success: tx('Erfolgreich', 'Successful'),
        error: tx('Prüfung nötig', 'Validation required'),
      }[tone] || tx('Bereit zur Prüfung', 'Ready to validate');
  }

  function setAssignmentState(message, tone = 'neutral') {
    assignmentState.textContent = message;
    assignmentState.classList.remove('is-neutral', 'is-pending', 'is-success', 'is-error');
    assignmentState.classList.add(`is-${tone}`);
  }

  function selectFile(file) {
    if (portfolioImportBusy) return;
    fileValidationSequence += 1;
    selectedFile = file || null;
    pendingText = '';
    pendingValidation = null;
    pendingFile = null;
    importButton.disabled = true;
    editValidatedButton.disabled = true;
    validateButton.disabled = !selectedFile;
    showPreview(null);
    renderErrors(errorBox, []);

    if (!selectedFile) {
      fileDetails.hidden = true;
      fileName.textContent = '';
      fileMeta.textContent = '';
      setValidationState(tx('Noch keine Datei geprüft.', 'No file validated yet.'));
      return;
    }

    fileName.textContent = selectedFile.name || tx('JSON-Datei', 'JSON file');
    fileMeta.textContent = [
      formatFileSize(selectedFile.size),
      selectedFile.type || 'application/json',
    ]
      .filter(Boolean)
      .join(', ');
    fileDetails.hidden = false;
    setValidationState(
      tx(
        'Datei ausgewählt. Klicken Sie auf „Datei vorprüfen“.',
        'File selected. Click “Validate file”.',
      ),
    );
  }

  function appendValidProfileSummary(definition, status, statusLabel) {
    appendDefinition(definition, tx('Status', 'Status'), statusLabel);
    appendDefinition(
      definition,
      tx('Profil', 'Profile'),
      localised(status.displayName) || status.profileId,
    );
    appendDefinition(definition, tx('Version', 'Version'), status.profileVersion);
    appendDefinition(
      definition,
      tx('Individuelle Maßnahmen', 'Custom controls'),
      status.controlCount,
    );
    appendDefinition(
      definition,
      tx('Individuelle Hinweise', 'Custom guidance texts'),
      status.guidanceOverrideCount,
    );
    appendDefinition(
      definition,
      tx('Risikomodell', 'Risk model'),
      riskModelName(status.riskModelPresetId),
    );
    if (status.fingerprint) {
      appendDefinition(
        definition,
        tx('Inhaltsprüfsumme', 'Content fingerprint'),
        shortenFingerprint(status.fingerprint),
      );
    }
  }

  function refreshAssignmentOverview(portfolioStatus) {
    projectState.replaceChildren();
    targetState.replaceChildren();

    const projectId = projectSelect.value;
    const selectedIsActive = Boolean(projectId && getActiveProjectId() === projectId);
    const current = readProjectCustomizationStatus(projectId);
    const sameSnapshot = Boolean(
      current.ok &&
      portfolioStatus.ok &&
      current.fingerprint &&
      current.fingerprint === portfolioStatus.fingerprint,
    );
    const versionConflict = Boolean(
      current.ok &&
      portfolioStatus.ok &&
      current.profileId === portfolioStatus.profileId &&
      current.profileVersion === portfolioStatus.profileVersion &&
      current.fingerprint &&
      portfolioStatus.fingerprint &&
      current.fingerprint !== portfolioStatus.fingerprint,
    );
    const otherModel = Boolean(
      projectId &&
      portfolioStatus.ok &&
      !sameSnapshot &&
      !selectedIsActive &&
      blocksRiskModel(snapshotOf(current), portfolioStatus.riskModelPresetId),
    );
    if (!projectId) {
      appendDefinition(
        projectState,
        tx('Status', 'Status'),
        tx('Bitte Assessment auswählen', 'Choose an assessment'),
      );
    } else if (current.ok && current.profileReadable) {
      appendValidProfileSummary(
        projectState,
        current,
        tx('Profilstand fest zugewiesen', 'Profile version assigned as a fixed copy'),
      );
    } else if (current.repairable && current.profileReadable) {
      appendValidProfileSummary(
        projectState,
        current,
        tx(
          'Individualisierungsprofil wird beim nächsten Öffnen geprüft.',
          'Customisation profile will be checked the next time it is opened.',
        ),
      );
      appendDefinition(
        projectState,
        tx('Quelle', 'Source'),
        current.source === 'assessment-embedded'
          ? tx('Im Assessment eingebetteter Profilstand', 'Profile version embedded in assessment')
          : tx('Gespeicherte Assessment-Zuweisung', 'Stored assessment assignment'),
      );
      appendDefinition(
        projectState,
        tx('Erforderlicher Schritt', 'Required action'),
        tx(
          'Öffnen Sie das Assessment über die Übersicht. Die Anwendung ergänzt ausschließlich den bereits im Assessment vorhandenen, verifizierten Profilstand; die Portfolio-Vorlage wird nicht verwendet.',
          'Open the assessment from the overview. The application will complete only the verified profile version already stored inside this assessment; the portfolio template is not used.',
        ),
      );
    } else if (current.needsResolution) {
      appendDefinition(
        projectState,
        tx('Status', 'Status'),
        tx(
          'Widersprüchliche Profilversionen: Bitte wählen Sie beim Öffnen aus.',
          'Conflicting profile versions: please choose when opening.',
        ),
      );
      if (current.pin) {
        appendDefinition(
          projectState,
          tx('Gespeicherte Zuweisung', 'Stored assignment'),
          `${localised(current.pin.displayName) || current.pin.profileId}, ${current.pin.profileVersion}, ${shortenFingerprint(current.pin.fingerprint)}`,
        );
      }
      if (current.embedded) {
        appendDefinition(
          projectState,
          tx('Im Assessment eingebettet', 'Embedded in assessment'),
          `${localised(current.embedded.displayName) || current.embedded.profileId}, ${current.embedded.profileVersion}, ${shortenFingerprint(current.embedded.fingerprint)}`,
        );
      }
      appendDefinition(
        projectState,
        tx('Erforderlicher Schritt', 'Required action'),
        tx(
          'Öffnen Sie das Assessment über die Übersicht und wählen Sie dort nach einer unveränderten Recovery-Sicherung ausdrücklich den verbindlichen assessmentinternen Stand.',
          'Open the assessment from the overview and explicitly choose the authoritative assessment-internal version after downloading an unchanged recovery backup.',
        ),
      );
    } else if (current.invalid || current.present) {
      appendDefinition(
        projectState,
        tx('Status', 'Status'),
        tx(
          'Assessment-Zustand ist nicht eindeutig oder nicht lesbar',
          'Assessment state is ambiguous or unreadable',
        ),
      );
      appendDefinition(
        projectState,
        tx('Risikomodell', 'Risk model'),
        tx('Nicht verlässlich bestimmbar', 'Cannot be determined reliably'),
      );
    } else {
      appendDefinition(
        projectState,
        tx('Status', 'Status'),
        tx('Kein Portfolio-Profil zugewiesen', 'No portfolio profile assigned'),
      );
      appendDefinition(projectState, tx('Individuelle Maßnahmen', 'Custom controls'), 0);
      appendDefinition(projectState, tx('Individuelle Hinweise', 'Custom guidance texts'), 0);
      appendDefinition(projectState, tx('Risikomodell', 'Risk model'), buildDefaultModelLabel);
    }
    if (selectedIsActive) {
      appendDefinition(
        projectState,
        tx('Erforderlicher Schritt', 'Required action'),
        activeAssessmentCopy.required ||
          tx(
            'Dieses Assessment wurde zuletzt nicht über die Übersicht geschlossen. Öffnen Sie es einmal über „Öffnen“ und kehren Sie mit „Zurück zur Portfolio-Übersicht“ zurück. Danach kann die Profilzuweisung ersetzt oder entfernt werden.',
            'This assessment was not closed through the overview last time. Open it once with “Open” and return with “Back to portfolio overview”. Then the profile assignment can be replaced or removed.',
          ),
      );
    }

    if (portfolioStatus.ok) {
      appendValidProfileSummary(
        targetState,
        portfolioStatus,
        sameSnapshot
          ? tx(
              'Dieser Profilstand ist bereits zugewiesen',
              'This profile version is already assigned',
            )
          : versionConflict
            ? tx(
                'Versionskonflikt: Profilversion erhöhen',
                'Version conflict: increase the profile version',
              )
            : selectedIsActive
              ? activeAssessmentCopy.status ||
                tx(
                  'Wartet auf saubere Rückkehr zur Übersicht',
                  'Waiting for a clean return to the overview',
                )
              : otherModel
                ? tx('Zuweisung nicht möglich', 'Assignment not possible')
                : tx('Wird nach Bestätigung zugewiesen', 'Will be assigned after confirmation'),
      );
      if (otherModel) {
        appendDefinition(targetState, tx('Grund', 'Reason'), otherModelReason());
      }
      if (versionConflict) {
        appendDefinition(
          targetState,
          tx('Erforderlicher Schritt', 'Required action'),
          tx(
            `Version ${portfolioStatus.profileVersion} bezeichnet bereits einen anderen Inhaltsstand. Erhöhen Sie die Version des Portfolio-Profils.`,
            `Version ${portfolioStatus.profileVersion} already identifies different content. Increase the portfolio profile version.`,
          ),
        );
      }
    } else {
      appendDefinition(
        targetState,
        tx('Status', 'Status'),
        tx('Kein Portfolio-Profil vorhanden', 'No portfolio profile available'),
      );
    }

    const assessmentStateBlocksAssignment = Boolean(
      projectId && !current.unassigned && !(current.ok && current.profileReadable),
    );
    projectSelect.disabled = assignmentBusy;
    assignButton.disabled =
      assignmentBusy ||
      !projectId ||
      !portfolioStatus.ok ||
      sameSnapshot ||
      versionConflict ||
      otherModel ||
      selectedIsActive ||
      assessmentStateBlocksAssignment;
    if (selectedIsActive) {
      assignButton.title =
        activeAssessmentCopy.hint ||
        tx(
          'Assessment öffnen und mit „Zurück zur Portfolio-Übersicht“ sauber schließen.',
          'Open the assessment and close it cleanly with “Back to portfolio overview”.',
        );
    } else if (assessmentStateBlocksAssignment) {
      assignButton.title = tx(
        'Klären oder reparieren Sie zuerst den assessmentinternen Profilstand über „Öffnen“ in der Übersicht.',
        'First resolve or repair the assessment-internal profile version through “Open” in the overview.',
      );
    } else if (otherModel) {
      assignButton.title = otherModelReason();
    } else if (versionConflict) {
      assignButton.title = tx(
        'Erhöhen Sie zuerst die Profilversion, damit jeder Inhaltsstand eindeutig bleibt.',
        'Increase the profile version first so every content state remains unambiguous.',
      );
    } else if (sameSnapshot) {
      assignButton.title = tx(
        'Dieser Profilstand ist bereits zugewiesen.',
        'This profile version is already assigned.',
      );
    } else {
      assignButton.removeAttribute('title');
    }
    unassignButton.disabled =
      assignmentBusy ||
      !projectId ||
      !current.present ||
      selectedIsActive ||
      assessmentStateBlocksAssignment;
  }

  function refreshProfileState() {
    const status = getCustomizationProfileStatus({ scope: 'portfolio' });
    profileState.replaceChildren();
    profileState.classList.toggle('is-active', Boolean(status.ok));
    profileState.classList.toggle('is-empty', !status.ok);
    profileState.classList.toggle('is-error', !status.ok && status.reason !== 'not-configured');
    const definition = node('dl', 'rkf-customization-definition');
    if (!status.ok) {
      const damaged = status.reason !== 'not-configured';
      appendDefinition(
        definition,
        tx('Status', 'Status'),
        damaged
          ? tx(
              'Portfolio-Profil beschädigt: Aktion erforderlich',
              'Portfolio profile damaged: action required',
            )
          : tx('Keine Portfolio-Vorlage eingerichtet', 'No portfolio template configured'),
      );
      appendDefinition(definition, tx('Individuelle Maßnahmen', 'Custom controls'), '0');
      appendDefinition(definition, tx('Risikomodell', 'Risk model'), riskModelName(''));
      if (damaged) {
        appendDefinition(
          definition,
          tx('Auswirkung', 'Impact'),
          tx(
            'Neue Zuweisungen sind gesperrt. Bereits zugewiesene Assessment-Stände bleiben getrennt und unverändert.',
            'New assignments are blocked. Existing assigned assessment states remain isolated and unchanged.',
          ),
        );
        appendDefinition(
          definition,
          tx('Sichere nächsten Schritte', 'Safe next steps'),
          status.reason === 'overlay-storage-read-failed'
            ? tx(
                'Die Browserablage ist vorübergehend nicht lesbar. Laden Sie die Anwendung neu; bis dahin bleibt jede Vorlagenänderung gesperrt.',
                'Browser storage is temporarily unreadable. Reload the application; all template changes remain blocked until then.',
              )
            : status.reason === 'invalid-overlay-storage'
              ? tx(
                  'Rohdaten sichern, beschädigten Speicherstand ausdrücklich entfernen und anschließend ein geprüftes Profil importieren.',
                  'Back up the raw data, explicitly remove the damaged storage value, then import a validated profile.',
                )
              : tx(
                  'Rohdaten sichern und danach das beschädigte Profil entfernen oder durch ein geprüftes Profil ersetzen.',
                  'Back up the raw data, then remove the damaged profile or replace it with a validated profile.',
                ),
        );
      }
      exportButton.textContent = damaged
        ? tx('Beschädigte Rohdaten sichern', 'Back up damaged raw data')
        : tx('Portfolio-Profil als JSON speichern', 'Save portfolio profile as JSON');
      clearButton.textContent = damaged
        ? tx('Beschädigte Portfolio-Vorlage entfernen', 'Remove damaged portfolio template')
        : tx('Portfolio-Profil entfernen', 'Remove portfolio profile');
      exportButton.disabled = !damaged || !status.recoveryAvailable;
      clearButton.disabled = !damaged || !status.recoveryAvailable;
      editActiveButton.disabled = true;
    } else {
      appendDefinition(
        definition,
        tx('Profil', 'Profile'),
        localised(status.displayName) || status.profileId,
      );
      appendDefinition(definition, tx('Version', 'Version'), status.profileVersion);
      appendDefinition(
        definition,
        tx('Individuelle Maßnahmen', 'Custom controls'),
        status.controlCount,
      );
      appendDefinition(
        definition,
        tx('Individuelle Hinweise', 'Custom guidance texts'),
        status.guidanceOverrideCount,
      );
      appendDefinition(
        definition,
        tx('Risikomodell', 'Risk model'),
        riskModelName(status.riskModelPresetId),
      );
      appendDefinition(
        definition,
        tx('SHA-256-Prüfsumme', 'SHA-256 fingerprint'),
        shortenFingerprint(status.fingerprint),
      );
      appendDefinition(
        definition,
        tx('Herkunft', 'Source'),
        tx(
          'Extern bereitgestellt, fachlich ungeprüft',
          'Externally supplied, not professionally reviewed',
        ),
      );
      exportButton.textContent = tx(
        'Portfolio-Profil als JSON speichern',
        'Save portfolio profile as JSON',
      );
      clearButton.textContent = tx('Portfolio-Profil entfernen', 'Remove portfolio profile');
      exportButton.disabled = false;
      clearButton.disabled = false;
      editActiveButton.disabled = false;
    }
    profileState.appendChild(definition);
    refreshAssignmentOverview(status);
  }

  function showPreview(result) {
    preview.replaceChildren();
    if (!result?.ok || !result.preview) {
      preview.hidden = true;
      return;
    }
    appendDefinition(
      preview,
      tx('Profil', 'Profile'),
      localised(result.preview.displayName) || result.preview.profileId,
    );
    appendDefinition(preview, tx('Version', 'Version'), result.preview.profileVersion);
    appendDefinition(preview, tx('Maßnahmen', 'Controls'), result.preview.controlCount);
    appendDefinition(
      preview,
      tx('Bedrohungszuordnungen', 'Threat links'),
      result.preview.threatLinkCount,
    );
    appendDefinition(
      preview,
      tx('Angepasste Bewertungshinweise', 'Customised assessment guidance'),
      result.preview.guidanceOverrideCount,
    );
    appendDefinition(
      preview,
      tx('Strukturierte Hinweise', 'Structured guidance'),
      result.preview.structuredGuidanceCount || 0,
    );
    appendDefinition(
      preview,
      tx('Risikomodell', 'Risk model'),
      riskModelName(result.preview.riskModelPresetId),
    );
    if (result.preview.unusedGuidanceIds?.length) {
      appendDefinition(
        preview,
        tx('In diesem Modell nicht angezeigt', 'Not shown by this model'),
        result.preview.unusedGuidanceIds.map(guidanceName).join(', '),
      );
    }
    appendDefinition(
      preview,
      tx('Fingerprint', 'Fingerprint'),
      shortenFingerprint(result.preview.fingerprint),
    );
    preview.hidden = false;
  }

  async function validateSelectedFile() {
    const validationId = ++fileValidationSequence;
    pendingText = '';
    pendingValidation = null;
    pendingFile = null;
    importButton.disabled = true;
    editValidatedButton.disabled = true;
    showPreview(null);
    renderErrors(errorBox, []);
    const file = selectedFile || fileInput.files?.[0];
    if (!file) {
      validateButton.disabled = true;
      setValidationState(
        tx('Bitte wählen Sie zuerst eine JSON-Datei aus.', 'Please choose a JSON file first.'),
        'error',
      );
      return;
    }
    validateButton.disabled = true;
    const isCurrentValidation = () =>
      validationId === fileValidationSequence && file === selectedFile;
    setValidationState(tx('Datei wird lokal geprüft …', 'Validating file locally …'), 'pending');
    try {
      const read = await readCustomizationProfileFile(file);
      if (!isCurrentValidation()) return;
      if (!read.ok) {
        setValidationState(validationFailedText(), 'error');
        renderErrors(errorBox, read.errors || []);
        return;
      }
      const validated = await validateCustomizationProfileImport(read.text);
      if (!isCurrentValidation()) return;
      if (!validated.ok) {
        setValidationState(validationFailedText(), 'error');
        renderErrors(errorBox, validated.errors || []);
        return;
      }
      pendingText = read.text;
      pendingValidation = validated;
      pendingFile = file;
      showPreview(validated);
      importButton.disabled = false;
      editValidatedButton.disabled = false;
      setValidationState(
        tx(
          'Vorprüfung erfolgreich. Es ist noch nichts gespeichert. Klicken Sie auf „Als Portfolio-Profil übernehmen“, um das Profil zu verwenden.',
          'Validation successful. Nothing has been stored yet. Click “Set as portfolio profile” to use the profile.',
        ),
        'success',
      );
    } catch {
      if (!isCurrentValidation()) return;
      setValidationState(validationFailedText(), 'error');
      renderErrors(errorBox, [
        {
          code: 'file-read-failed',
          path: '$',
          message: 'The profile file could not be processed.',
        },
      ]);
    } finally {
      if (isCurrentValidation()) validateButton.disabled = false;
    }
  }

  fileInput.addEventListener('change', () => {
    selectFile(fileInput.files?.[0] || null);
  });
  ['dragenter', 'dragover'].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      dropZone.classList.add('is-dragover');
    });
  });
  dropZone.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget || !dropZone.contains(event.relatedTarget)) {
      dropZone.classList.remove('is-dragover');
    }
  });
  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-dragover');
    if (portfolioImportBusy) return;
    selectFile(event.dataTransfer?.files?.[0] || null);
  });
  validateButton.addEventListener('click', validateSelectedFile);
  importButton.addEventListener('click', async () => {
    if (
      portfolioImportBusy ||
      !pendingText ||
      !pendingValidation?.ok ||
      !pendingFile ||
      pendingFile !== selectedFile
    )
      return;
    portfolioImportBusy = true;
    fileValidationSequence += 1;
    fileInput.disabled = true;
    dropZone.setAttribute('aria-disabled', 'true');
    validateButton.disabled = true;
    importButton.disabled = true;
    editValidatedButton.disabled = true;
    setValidationState(
      tx('Profil wird als Portfolio-Profil übernommen …', 'Setting portfolio profile …'),
      'pending',
    );
    try {
      const imported = await replaceActiveCustomizationProfile(pendingText);
      if (!imported.ok) {
        setValidationState(
          imported.reason === 'portfolio-profile-changed'
            ? tx(
                'Die Portfolio-Vorlage wurde während der Prüfung in einem anderen Vorgang geändert. Es wurde nichts überschrieben. Prüfen Sie den aktuellen Stand und starten Sie die Übernahme danach erneut.',
                'The portfolio template changed in another operation during validation. Nothing was overwritten. Review the current state and then start the import again.',
              )
            : imported.reason === 'invalid-overlay-storage'
              ? tx(
                  'Der lokale Speicherstand der Portfolio-Vorlage ist beschädigt. Sichern und entfernen Sie ihn zuerst im Bereich „Verwaltung“. Die geprüfte Datei und alle Assessment-Stände blieben unverändert.',
                  'The local portfolio-template storage is damaged. Back it up and remove it first under “Management”. The validated file and all assessment states remain unchanged.',
                )
              : tx(
                  'Das Profil konnte nicht übernommen werden. Das bisherige Portfolio-Profil bleibt aktiv. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
                  'The profile could not be applied. The previous portfolio profile remains active. Check the available local storage and try again.',
                ),
          'error',
        );
        renderErrors(errorBox, imported.errors || []);
        importButton.disabled = false;
        editValidatedButton.disabled = false;
        return;
      }
      setValidationState(
        tx(
          'Das Profil wurde als Portfolio-Profil übernommen. Noch wurde kein Assessment geändert. Wählen Sie unter „Zuweisung“ ein Assessment aus, wenn dieser Profilstand dort verwendet werden soll.',
          'The profile has been set as the portfolio profile. No assessment has changed yet. Select an assessment under “Assignment” if this profile version should be used there.',
        ),
        'success',
      );
      pendingText = '';
      pendingValidation = null;
      pendingFile = null;
      editValidatedButton.disabled = true;
      refreshProfileState();
    } catch {
      setValidationState(
        tx(
          'Das Profil konnte nicht übernommen werden. Das bisherige Portfolio-Profil bleibt aktiv. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
          'The profile could not be applied. The previous portfolio profile remains active. Check the available local storage and try again.',
        ),
        'error',
      );
      importButton.disabled = false;
      editValidatedButton.disabled = false;
    } finally {
      portfolioImportBusy = false;
      fileInput.disabled = false;
      dropZone.removeAttribute('aria-disabled');
      validateButton.disabled = !selectedFile;
    }
  });

  editValidatedButton.addEventListener('click', async () => {
    if (!pendingValidation?.ok || !pendingValidation.profile) return;
    if (!(await confirmDiscardDraft())) return;
    editorDraft = null;
    editorDraftDirty = false;
    editorDraftVersionBaseline = null;
    openProfileEditor(pendingValidation.profile, 'uploaded');
  });

  createProfileButton.addEventListener('click', async () => {
    if (!(await confirmDiscardDraft())) return;
    editorDraft = createEmptyCustomizationProfileDraft();
    editorDraftDirty = false;
    editorDraftVersionBaseline = null;
    openProfileEditor(editorDraft, 'new');
  });
  continueDraftButton.addEventListener('click', () => {
    if (editorDraft)
      openProfileEditor(editorDraft, 'edit', {
        initialDirty: editorDraftDirty,
        versionBaseline: editorDraftVersionBaseline,
      });
  });
  editActiveButton.addEventListener('click', async () => {
    const exported = await exportCustomizationProfile({ scope: 'portfolio' });
    if (!exported.ok) {
      // A silent no-op click leaves the user without a way forward: name the
      // backup action that is actually offered in the management section.
      const status = getCustomizationProfileStatus({ scope: 'portfolio' });
      const damaged = !status.ok && status.reason !== 'not-configured';
      notify(
        damaged
          ? tx(
              'Das aktuelle Portfolio-Profil konnte nicht geladen werden. Sichern Sie es über „Beschädigte Rohdaten sichern“ und laden Sie die Anwendung neu.',
              'The current portfolio profile could not be loaded. Save it with “Back up damaged raw data” and reload the application.',
            )
          : tx(
              'Das aktuelle Portfolio-Profil konnte nicht geladen werden. Sichern Sie es über „Portfolio-Profil als JSON speichern“ und laden Sie die Anwendung neu.',
              'The current portfolio profile could not be loaded. Save it with “Save portfolio profile as JSON” and reload the application.',
            ),
        'error',
        0,
      );
      return;
    }
    if (!(await confirmDiscardDraft())) return;
    editorDraft = null;
    editorDraftDirty = false;
    editorDraftVersionBaseline = null;
    openProfileEditor(exported.profile, 'active');
  });

  projectSelect.addEventListener('change', () => {
    if (assignmentBusy) {
      projectSelect.value = assignmentProjectId;
      return;
    }
    setAssignmentState('');
    refreshProfileState();
  });
  assignButton.addEventListener('click', async () => {
    if (assignmentBusy) return;
    const projectId = projectSelect.value;
    if (!projectId) return;
    const projectName =
      projectSelect.selectedOptions[0]?.textContent?.trim() ||
      tx('ausgewähltes Assessment', 'selected assessment');
    const current = readProjectCustomizationStatus(projectId);
    const assignedProfileBaseline = assignedProfileRawFromStatus(current);
    if (
      !assignedProfileBaseline.ok ||
      (!current.unassigned && !(current.ok && current.profileReadable))
    ) {
      setAssignmentState(
        tx(
          'Zuweisung nicht möglich: Das Individualisierungsprofil dieses Assessments muss zuerst geprüft werden. Öffnen Sie das Assessment dazu über „Öffnen“ in der Übersicht. Es wurde nichts verändert.',
          'Assignment not possible: this assessment’s customisation profile must be checked first. Open the assessment with “Open” in the overview. Nothing was changed.',
        ),
        'error',
      );
      return;
    }
    const expectedAssignedProfileRaw = assignedProfileBaseline.raw;
    assignmentBusy = true;
    assignmentProjectId = projectId;
    refreshProfileState();
    setAssignmentState(
      tx(
        'Zuweisung wird zur Bestätigung vorbereitet …',
        'Preparing the assignment for confirmation …',
      ),
      'pending',
    );
    try {
      const exported = await exportCustomizationProfile({ scope: 'portfolio' });
      if (!exported.ok) {
        setAssignmentState(
          tx(
            'Es ist noch kein gültiges Portfolio-Profil eingerichtet. Laden Sie oben ein Profil hoch oder erstellen Sie eines und übernehmen Sie es als Portfolio-Profil.',
            'No valid portfolio profile has been set up yet. Upload or create a profile above and set it as the portfolio profile.',
          ),
          'error',
        );
        return;
      }
      const profileName = confirmationIdentity(
        localised(exported.profile.displayName) || exported.profile.profileId || emptyWord(),
      );
      const confirmedProjectName = confirmationIdentity(projectName);
      const confirmedVersion = confirmationIdentity(exported.profile.profileVersion, 80);
      const confirmedFingerprint = shortenFingerprint(exported.profile.provenance?.fingerprint);
      const changeSummary = assignmentChangeSummary(current.profile, exported.profile);
      const replacementCopy = current.present
        ? tx(
            'Der bisher zugewiesene Profilstand wird dabei ersetzt. Bereits übernommene Maßnahmen, die das neue Profil nicht enthält, bleiben als eigene Maßnahmen erhalten.',
            'The previously assigned profile version will be replaced. Measures already taken over that the new profile does not contain remain as your own measures.',
          )
        : tx(
            'Das Assessment erhält damit erstmals einen individuellen Profilstand.',
            'The assessment will receive its first custom profile version.',
          );
      const confirmed = await requestAssignmentConfirmation({
        projectName: confirmedProjectName,
        profileName,
        version: confirmedVersion,
        fingerprint: confirmedFingerprint,
        changeSummary,
        replacementCopy,
      });
      if (!confirmed) {
        setAssignmentState(
          tx(
            'Zuweisung abgebrochen. Der bisherige Assessment-Stand bleibt unverändert.',
            'Assignment cancelled. The assessment remains unchanged.',
          ),
        );
        return;
      }
      const latestPortfolioStatus = getCustomizationProfileStatus({ scope: 'portfolio' });
      if (
        !latestPortfolioStatus.ok ||
        latestPortfolioStatus.fingerprint !== exported.profile.provenance?.fingerprint
      ) {
        setAssignmentState(
          tx(
            'Das Portfolio-Profil wurde während der Bestätigung geändert. Prüfen Sie Ist- und Zielstand erneut.',
            'The portfolio profile changed during confirmation. Review the current and target states again.',
          ),
          'error',
        );
        return;
      }
      setAssignmentState(
        tx(
          'Bestätigte Zuweisung wird in das ausgewählte Assessment übernommen …',
          'Applying the confirmed assignment to the selected assessment …',
        ),
        'pending',
      );
      const result = await pinCustomizationProfileToProject(projectId, exported.profile, {
        expectedAssignedProfileRaw,
      });
      if (result.ok && result.changed === false) {
        setAssignmentState(
          tx(
            'Dieser Profilstand ist dem Assessment bereits zugewiesen. Es wurde nichts geändert. Öffnen Sie das Assessment über die Portfolio-Übersicht, um genau diesen Stand zu laden.',
            'This profile version is already assigned to the assessment. Nothing was changed. Open the assessment from the portfolio overview to load this exact version.',
          ),
          'success',
        );
      } else if (result.ok) {
        setAssignmentState(
          tx(
            `Zuweisung gespeichert: Das Assessment nutzt jetzt Profilversion ${exported.profile.profileVersion}. Spätere Änderungen am Portfolio-Profil werden nicht automatisch übernommen. Öffnen Sie das Assessment über die Übersicht, um den neuen Stand zu laden.`,
            `Assignment saved: the assessment now uses profile version ${exported.profile.profileVersion}. Later changes to the portfolio profile are not applied automatically. Open the assessment from the overview to load the new version.`,
          ),
          'success',
        );
      } else if (result.reason === 'profile-version-conflict') {
        setAssignmentState(
          tx(
            `Zuweisung blockiert: Profil ${result.profileId} in Version ${result.profileVersion} bezeichnet bereits einen anderen Inhaltsstand. Erhöhen Sie die Profilversion und prüfen Sie die Zuweisung erneut.`,
            `Assignment blocked: profile ${result.profileId} version ${result.profileVersion} already identifies different content. Increase the profile version and review the assignment again.`,
          ),
          'error',
        );
      } else if (result.reason === 'assignment-state-changed') {
        setAssignmentState(
          tx(
            'Der zugewiesene Assessment-Stand wurde zwischen Prüfung und Bestätigung geändert. Prüfen Sie Ist und Ziel erneut.',
            'The assigned assessment state changed between review and confirmation. Review the current and target states again.',
          ),
          'error',
        );
      } else if (result.reason === 'project-snapshot-changed') {
        setAssignmentState(
          tx(
            'Der Assessment-Stand wurde während der Zuweisung in einem anderen Arbeitskontext geändert. Es wurde nichts überschrieben. Prüfen Sie Ist und Ziel erneut.',
            'The assessment state changed in another working context during assignment. Nothing was overwritten. Review the current and target states again.',
          ),
          'error',
        );
      } else if (result.reason === 'invalid-profile') {
        const firstError = result.errors?.[0];
        const detail = firstError
          ? `${profileErrorField(firstError.path)}: ${profileErrorMessage(firstError)}`
          : tx(
              'Das Profil ist für dieses Assessment nicht gültig.',
              'The profile is not valid for this assessment.',
            );
        const additionalCount = Math.max(0, (result.errors?.length || 0) - 1);
        const additional = additionalCount
          ? tx(` Weitere Probleme: ${additionalCount}.`, ` Additional issues: ${additionalCount}.`)
          : '';
        setAssignmentState(
          tx(
            `Zuweisung blockiert: Das Profil passt nicht zum Bedrohungskatalog dieses Assessments. ${detail}${additional} Öffnen Sie das Portfolio-Profil, korrigieren Sie insbesondere die Bedrohungszuordnungen und bestätigen Sie danach erneut.`,
            `Assignment blocked: the profile does not match this assessment’s threat catalogue. ${detail}${additional} Open the portfolio profile, correct the threat links in particular, then confirm the assignment again.`,
          ),
          'error',
        );
      } else if (result.reason === 'active-project-requires-reopen') {
        setAssignmentState(
          tx(
            'Dieses Assessment wurde zuletzt nicht über die Übersicht geschlossen. Öffnen Sie es einmal über „Öffnen“ und kehren Sie mit „Zurück zur Portfolio-Übersicht“ zurück. Danach können Sie die Zuweisung durchführen.',
            'This assessment was not closed through the overview last time. Open it once with “Open” and return with “Back to portfolio overview”. Then you can carry out the assignment.',
          ),
          'error',
        );
      } else if (result.reason === 'customization-reference-state-invalid') {
        setAssignmentState(
          tx(
            'Zuweisung nicht möglich: Die gespeicherten Maßnahmen dieses Assessments sind widersprüchlich. Öffnen Sie das Assessment und prüfen Sie die Maßnahmen im „Maßnahmen-Register“ oder wenden Sie sich an die Stelle, von der Sie die Anwendung erhalten haben. Der bisherige Profilstand bleibt erhalten.',
            'Assignment not possible: this assessment’s stored measures are inconsistent. Open the assessment and check the measures in the “Measures register”, or contact the source you obtained the application from. The previous profile version remains in place.',
          ),
          'error',
        );
      } else if (result.reason === 'invalid-project-snapshot') {
        setAssignmentState(
          tx(
            'Zuweisung blockiert: Der gespeicherte Assessment-Stand ist beschädigt oder nicht lesbar. Er wurde nicht verändert. Stellen Sie zuerst eine gültige Arbeitsdatei oder Sicherung dieses Assessments wieder her und versuchen Sie die Zuweisung danach erneut.',
            'Assignment blocked: the stored assessment state is damaged or unreadable. It was not changed. Restore a valid working file or backup of this assessment first, then try the assignment again.',
          ),
          'error',
        );
      } else if (result.reason === 'risk-model-change-requires-reset') {
        setAssignmentState(
          tx(
            `Modellwechsel blockiert: ${otherModelReason()}`,
            `Risk-model change blocked: ${otherModelReason()}`,
          ),
          'error',
        );
      } else {
        setAssignmentState(
          tx(
            'Die Zuweisung konnte nicht gespeichert werden. Das Assessment bleibt unverändert. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
            'The assignment could not be saved. The assessment remains unchanged. Check the available local storage and try again.',
          ),
          'error',
        );
      }
    } catch {
      setAssignmentState(
        tx(
          'Die Zuweisung konnte nicht gespeichert werden. Das Assessment bleibt unverändert. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
          'The assignment could not be saved. The assessment remains unchanged. Check the available local storage and try again.',
        ),
        'error',
      );
    } finally {
      assignmentBusy = false;
      assignmentProjectId = '';
      refreshProfileState();
    }
  });
  unassignButton.addEventListener('click', async () => {
    if (assignmentBusy) return;
    const projectId = projectSelect.value;
    if (!projectId) return;
    const current = readProjectCustomizationStatus(projectId);
    const assignedProfileBaseline = assignedProfileRawFromStatus(current);
    if (!assignedProfileBaseline.ok || !(current.ok && current.profileReadable)) {
      setAssignmentState(
        tx(
          'Entfernen nicht möglich: Das Individualisierungsprofil dieses Assessments muss zuerst geprüft werden. Öffnen Sie das Assessment dazu über „Öffnen“ in der Übersicht. Es wurde nichts verändert.',
          'Removal not possible: this assessment’s customisation profile must be checked first. Open the assessment with “Open” in the overview. Nothing was changed.',
        ),
        'error',
      );
      return;
    }
    const expectedAssignedProfileRaw = assignedProfileBaseline.raw;
    const confirmed = await confirmAsync({
      title: tx('Profilzuweisung entfernen?', 'Remove profile assignment?'),
      body: tx(
        'Maßnahmen und Hinweise des Profils werden in diesem Assessment nicht mehr angeboten. Bereits übernommene Maßnahmen bleiben als eigene Maßnahmen erhalten. Sofern zulässig, gilt anschließend wieder das ausgelieferte Risikomodell. Das Portfolio-Profil bleibt erhalten.',
        'The measures and notes of the profile will no longer be offered in this assessment. Measures already taken over remain as your own measures. Where permitted, the shipped risk model will apply again. The portfolio profile remains available.',
      ),
      icon: 'danger',
      confirmLabel: tx('Zuweisung entfernen', 'Remove assignment'),
      cancelLabel: tx('Abbrechen', 'Cancel'),
      confirmClass: 'danger',
    });
    if (!confirmed) return;
    let result = clearCustomizationProfileFromProject(projectId, {
      expectedAssignedProfileRaw,
    });
    // The project store confirms asynchronously.
    if (typeof result?.then === 'function') result = await result;
    if (result.ok) {
      setAssignmentState(
        tx(
          `Profilzuweisung entfernt: Maßnahmen und Hinweise des Profils werden nicht mehr angeboten, bereits übernommene Maßnahmen bleiben erhalten. Das Assessment verwendet wieder das Standard-Risikomodell ${buildDefaultPresetLabel}.`,
          `Profile assignment removed: the measures and notes of the profile are no longer offered, measures already taken over remain. The assessment uses the standard risk model ${buildDefaultPresetLabel} again.`,
        ),
        'success',
      );
      refreshProfileState();
    } else if (result.reason === 'active-project-requires-reopen') {
      setAssignmentState(
        tx(
          'Dieses Assessment wurde zuletzt nicht über die Übersicht geschlossen. Öffnen Sie es einmal über „Öffnen“ und kehren Sie mit „Zurück zur Portfolio-Übersicht“ zurück. Danach können Sie die Profilzuweisung entfernen.',
          'This assessment was not closed through the overview last time. Open it once with “Open” and return with “Back to portfolio overview”. Then you can remove the profile assignment.',
        ),
        'error',
      );
    } else if (result.reason === 'assignment-state-changed') {
      setAssignmentState(
        tx(
          'Der zugewiesene Profilstand wurde während der Bestätigung geändert. Das neuere Profil wurde nicht entfernt. Prüfen Sie den aktuellen Stand erneut.',
          'The assigned profile version changed during confirmation. The newer profile was not removed. Review the current state again.',
        ),
        'error',
      );
    } else if (result.reason === 'project-snapshot-changed') {
      setAssignmentState(
        tx(
          'Der Assessment-Stand wurde während des Entfernens in einem anderen Arbeitskontext geändert. Es wurde nichts überschrieben. Prüfen Sie den aktuellen Stand erneut.',
          'The assessment state changed in another working context during removal. Nothing was overwritten. Review the current state again.',
        ),
        'error',
      );
    } else if (result.reason === 'customization-reference-state-invalid') {
      setAssignmentState(
        tx(
          'Entfernen nicht möglich: Die gespeicherten Maßnahmen dieses Assessments sind widersprüchlich. Öffnen Sie das Assessment und prüfen Sie die Maßnahmen im „Maßnahmen-Register“ oder wenden Sie sich an die Stelle, von der Sie die Anwendung erhalten haben. Die Profilzuweisung bleibt bestehen.',
          'Removal not possible: this assessment’s stored measures are inconsistent. Open the assessment and check the measures in the “Measures register”, or contact the source you obtained the application from. The profile assignment remains in place.',
        ),
        'error',
      );
    } else if (result.reason === 'invalid-project-snapshot') {
      setAssignmentState(
        tx(
          'Das Profil kann nicht sicher entfernt werden: Der gespeicherte Assessment-Stand ist beschädigt oder nicht lesbar und blieb unverändert. Stellen Sie zuerst eine gültige Arbeitsdatei oder Sicherung wieder her.',
          'The profile cannot be removed safely: the stored assessment state is damaged or unreadable and was left unchanged. Restore a valid working file or backup first.',
        ),
        'error',
      );
    } else if (result.reason === 'risk-model-change-requires-reset') {
      setAssignmentState(
        tx(
          'Die Profilzuweisung bleibt bestehen. In diesem Assessment sind bereits Bedrohungen als relevant entschieden oder bewertet, sein Risikomodell steht deshalb fest.',
          'The profile assignment remains. Threats of this assessment are already decided as relevant or rated, so its risk model is fixed.',
        ),
        'error',
      );
    } else {
      setAssignmentState(
        tx(
          'Die Profilzuweisung konnte nicht entfernt werden. Das Assessment bleibt unverändert. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
          'The profile assignment could not be removed. The assessment remains unchanged. Check the available local storage and try again.',
        ),
        'error',
      );
    }
  });

  templateButton.addEventListener('click', () => {
    saveJson(
      JSON.stringify(createCustomizationProfileTemplate(), null, 2),
      'application-individualisation-profile-v2.template.json',
    );
    transferState.textContent = tx('JSON-Vorlage gespeichert.', 'JSON template saved.');
  });
  exportButton.addEventListener('click', async () => {
    const latestStatus = getCustomizationProfileStatus({ scope: 'portfolio' });
    if (!latestStatus.ok && latestStatus.reason !== 'not-configured') {
      const recovery = exportCustomizationProfileRecovery();
      if (!recovery.ok) {
        transferState.textContent = tx(
          'Die beschädigten Daten konnten nicht gesichert werden. Es wurde nichts verändert. Laden Sie die Anwendung neu und versuchen Sie es erneut.',
          'The damaged data could not be backed up. Nothing was changed. Reload the application and try again.',
        );
        return;
      }
      saveJson(recovery.json, 'portfolio-profile-recovery-original.json');
      recoveryBackupRaw = recovery.raw;
      transferState.textContent = tx(
        'Die Sicherungsdatei wird heruntergeladen. Prüfen Sie, ob sie im Download-Ordner liegt. Danach können Sie die beschädigte Vorlage entfernen.',
        'The backup file is being downloaded. Check that it is in your downloads folder. Then you can remove the damaged template.',
      );
      return;
    }
    const exported = await exportCustomizationProfile({ scope: 'portfolio' });
    if (!exported.ok) {
      transferState.textContent = tx(
        'Es ist noch kein gültiges Portfolio-Profil eingerichtet. Laden Sie oben ein Profil hoch oder erstellen Sie eines und übernehmen Sie es als Portfolio-Profil.',
        'No valid portfolio profile has been set up yet. Upload or create a profile above and set it as the portfolio profile.',
      );
      return;
    }
    saveJson(
      exported.json,
      `${exported.profile.profileId}-${exported.profile.profileVersion}.json`,
    );
    transferState.textContent = tx(
      'Portfolio-Profil als normiertes JSON gespeichert.',
      'Portfolio profile saved as normalised JSON.',
    );
  });
  clearButton.addEventListener('click', async () => {
    const latestStatus = getCustomizationProfileStatus({ scope: 'portfolio' });
    const damaged = !latestStatus.ok && latestStatus.reason !== 'not-configured';
    const storageDamaged = damaged && latestStatus.reason === 'invalid-overlay-storage';
    const recovery = exportCustomizationProfileRecovery();
    if (!recovery.ok) {
      transferState.textContent = tx(
        'Der aktuelle Vorlagenstand konnte nicht sicher gelesen werden. Es wurde nichts entfernt. Laden Sie die Anwendung neu und versuchen Sie es erneut.',
        'The current template state could not be read safely. Nothing was removed. Reload the application and try again.',
      );
      return;
    }
    if (damaged && recoveryBackupRaw !== recovery.raw) {
      transferState.textContent = tx(
        'Sichern Sie zuerst über „Beschädigte Rohdaten sichern“ exakt diesen Speicherstand. Erst danach kann die beschädigte Vorlage entfernt werden.',
        'First use “Back up damaged raw data” to preserve this exact storage state. Only then can the damaged template be removed.',
      );
      exportButton.focus();
      return;
    }
    const confirmed = await confirmAsync({
      title: damaged
        ? tx('Beschädigte Portfolio-Vorlage entfernen?', 'Remove damaged portfolio template?')
        : tx('Portfolio-Profil entfernen?', 'Remove portfolio profile?'),
      body: damaged
        ? storageDamaged
          ? tx(
              'Der beschädigte lokale Speicherstand wird vollständig entfernt. Der Download der zugehörigen Wiederherstellungsdatei wurde zuvor angestoßen; prüfen Sie, ob sie lokal vorliegt. Bereits zugewiesene Assessment-Stände bleiben unverändert.',
              'The damaged local storage value will be removed completely. Its recovery-file download was initiated first; verify that it is present locally. Assigned assessment states remain unchanged.',
            )
          : tx(
              'Die beschädigte Portfolio-Vorlage wird entfernt. Der Download der zugehörigen Wiederherstellungsdatei wurde zuvor angestoßen. Nur die globale Vorlage wird gelöscht; bereits zugewiesene Assessment-Stände bleiben unverändert.',
              'The damaged portfolio template will be removed. Its recovery-file download was initiated first. Only the global template is deleted; assigned assessment states remain unchanged.',
            )
        : tx(
            'Diese Aktion löscht nur die Portfolio-Vorlage. Bereits zugewiesene Assessment-Stände bleiben unverändert bestehen.',
            'This action deletes only the portfolio template. Previously assigned assessment states remain unchanged.',
          ),
      icon: 'danger',
      confirmLabel: tx('Profil entfernen', 'Remove profile'),
      cancelLabel: tx('Abbrechen', 'Cancel'),
      confirmClass: 'danger',
    });
    if (!confirmed) return;
    const cleared = await (storageDamaged
      ? resetCorruptedCustomizationProfileStorage({ expectedRaw: recovery.raw })
      : clearActiveCustomizationProfile({ expectedOverlayRaw: recovery.raw }));
    transferState.textContent = cleared.ok
      ? tx(
          damaged
            ? 'Beschädigte Portfolio-Vorlage entfernt. Neue Assessments verwenden den Standardkatalog, bis ausdrücklich eine neue Vorlage eingerichtet wird. Bestehende Assessment-Stände bleiben unverändert.'
            : 'Portfolio-Profil entfernt. Bereits zugewiesene Assessment-Stände bleiben unverändert.',
          damaged
            ? 'Damaged portfolio template removed. New assessments use the standard catalogue until a new template is explicitly configured. Existing assessment states remain unchanged.'
            : 'Portfolio profile removed. Assigned assessment states remain unchanged.',
        )
      : tx(
          'Portfolio-Vorlage konnte nicht sicher entfernt werden; möglicherweise wurde der Speicherstand zwischenzeitlich geändert. Es wurde nichts gelöscht.',
          'The portfolio template could not be removed safely; the stored value may have changed in the meantime. Nothing was deleted.',
        );
    if (cleared.ok) recoveryBackupRaw = null;
    refreshProfileState();
  });

  refreshProfileState();
  return modal;
}
