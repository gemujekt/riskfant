/**
 * @file src/portfolio/file-workspace.js
 * @module portfolio/file-workspace
 *
 * Local working-file workflow.
 *
 * A user selects a working file (`.ai-risk-assessment.json`) on a local or synchronized
 * drive. riskfant writes to that local file via the File System Access API; any
 * drive synchronization is handled by the user's environment. The assessment
 * content remains in the file. IndexedDB stores only the browser file handle
 * needed to reconnect after the hard reload used by the portfolio snapshot-swap.
 */

import { stripWorkingFileExtension, workingFileName } from '../core/project-filename.js';
import { showModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  deleteProject,
  getActiveProjectId,
  getProject,
  readSnapshotForMutation,
  updateProject,
} from './projects-store.js';
// Default presentation without a portfolio page or an opening controller; the
// interface installs both through installFileWorkspaceHost.
function renderPortfolio() {
  return;
}
async function openProject() {
  // The interface opens projects through its own controller; this module
  // only answers for interfaces without one.
  return { ok: false, reason: 'opening-controller-unavailable' };
}
import { onPortfolioRepositoryCommitted } from './portfolio-repository-store.js';

import {
  buildAssessmentPackage,
  buildEncryptedAssessmentVault,
  buildEncryptedAssessmentVaultWithKey,
  checkWorkingFile,
  commitAssessmentPackageImport,
  packageFileText,
  parseAssessmentImportLabFiles,
  snapshotOfPackage,
  verifyEncryptedAssessmentVault,
} from './assessment-package.js';
import {
  DB_NAME,
  STORE_NAME,
  HANDLE_KIND,
  ENCRYPTED_HANDLE_KIND,
  isWorkspaceStorageAvailable,
  deleteWorkspaceHandle,
  findWorkspaceHandlesForEntry,
  putWorkspaceFileStates,
  readWorkspaceHandle,
  rememberWorkspaceHandle,
  storedContentHash,
  workingFileStamp,
} from './file-workspace-store.js';
import { flushWorkspaceAssessmentState } from './workspace-write-preflight.js';
import { fileTooLargeText } from '../i18n/storage-portfolio.js';
import { foldToAsciiLetters } from '../utils/latin-transliteration.js';
import { randomUuidV4 } from '../utils/random-uuid.js';

/** The file holds a state this browser does not know: nothing is written until the user decides. */
export const WORKSPACE_FILE_CHANGED = 'workspace-file-changed';
const AUTOSAVE_DELAY_MS = 1800;
const STATUS_VISIBLE_CLASS = 'is-file-workspace-status-visible';

let statusEl = null;
let statusTextEl = null;
let saveNowButton = null;
let permissionButton = null;
let infoButton = null;
let statusSafeAreaFrame = null;
let activeLinkCache = null;
let autosaveGuardInstalled = false;
let flushTimer = null;
let writeInProgress = false;
let writeAgain = false;
let initialized = false;
let autosaveGuardMuteDepth = 0;

async function openWorkspaceProject(projectId) {
  return openProject(projectId);
}

// Seams of the "Open working file" flow. Production uses the real opener and
// toast; a test replaces them through
// __FILE_WORKSPACE_INTERNALS__.setWorkspaceOpenDepsForTests (the opener
// performs a snapshot swap with a page navigation that Node cannot run).
// The same seams carry the presentation of the create, save and open flows:
// the defaults below use the app toast and the unsupported dialog; the
// interface (src/ui-v2) installs its own presentation through
// installFileWorkspaceHost and runs the same flows, files and checks.
const DEFAULT_WORKSPACE_OPEN_DEPS = Object.freeze({
  openProject: (projectId) => openWorkspaceProject(projectId),
  toast: (...args) => toast(...args),
  renderPortfolio: () => renderPortfolio(),
  refreshStatus: () => refreshActiveStatus(),
  showUnsupported: () => showUnsupportedDialog(),
  editMark: () => null,
  adoptSnapshot: async () => ({ ok: false, reason: 'interface-required' }),
});
let workspaceOpenDeps = DEFAULT_WORKSPACE_OPEN_DEPS;

function setWorkspaceOpenDepsForTests(overrides = null) {
  workspaceOpenDeps = overrides
    ? { ...DEFAULT_WORKSPACE_OPEN_DEPS, ...overrides }
    : DEFAULT_WORKSPACE_OPEN_DEPS;
}

/**
 * Presentation host of the interface (src/ui-v2). Without a call every flow
 * keeps the defaults above.
 * `host` may set openProject, toast(text, tone, ms), renderPortfolio,
 * refreshStatus and showUnsupported. For a newer state of the working file it
 * sets editMark() (names the saved state of the open assessment, null while
 * input is unsaved) and adoptSnapshot(projectId, { snapshot, name, mark, note }):
 * awaits note(cells) with the cells the assessment will consist of, then
 * replaces the open assessment, only while the mark still holds.
 */
export function installFileWorkspaceHost(host = null) {
  workspaceOpenDeps = host
    ? Object.freeze({ ...DEFAULT_WORKSPACE_OPEN_DEPS, ...host })
    : DEFAULT_WORKSPACE_OPEN_DEPS;
}

async function createWorkspaceProjectAtomically(name) {
  try {
    const customization = await import('./customization-project.js');
    return await customization.createProjectWithActiveCustomization(
      { name },
      {},
      {
        reserveWorkingCopy: true,
      },
    );
  } catch (error) {
    return { ok: false, reason: error?.reason || 'customization-seed-failed', error };
  }
}

// Only customisation / risk-model reasons name the profile check; any other
// cause is usually a browser-storage failure.
function isCustomizationFailureReason(reason) {
  const value = String(reason || '');
  return value.includes('customization') || value.includes('risk-model');
}

function reportWorkspaceCreationFailure(result) {
  console.warn('[file-workspace] atomic project creation failed:', result);
  workspaceOpenDeps.toast(
    isCustomizationFailureReason(result?.reason)
      ? fileText(
          'Assessment und Arbeitsdatei wurden nicht angelegt, weil Individualisierungsprofil und Risikomodell nicht vollständig geprüft werden konnten. Es wurde nichts gespeichert. Bitte versuchen Sie es erneut.',
          'The assessment and working file were not created because the customisation profile and risk model could not be fully checked. Nothing was saved. Please try again.',
        )
      : fileText(
          'Assessment und Arbeitsdatei wurden nicht angelegt, weil der Startstand nicht vollständig gespeichert und geprüft werden konnte. Es wurde nichts gespeichert. Bitte versuchen Sie es erneut.',
          'The assessment and working file were not created because the starting state could not be fully saved and checked. Nothing was saved. Please try again.',
        ),
    'error',
    0,
  );
  return {
    ok: false,
    reason: 'customization-seed-failed',
    cause: result?.reason || '',
    error: result?.error,
    project: result?.project || null,
    fileCreated: false,
    recoveryPending: result?.recoveryPending === true,
  };
}

function fileText(de, en) {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? en : de;
  } catch {
    return de;
  }
}

// A failed browser flush before a file write is tagged at the call site
// (flushFailed) so the user learns that nothing reached the file.
function isFlushFailure(result) {
  const reason = String(result?.reason || '');
  return result?.flushFailed === true || /^(autosave|active-snapshot)-flush/.test(reason);
}

function workspaceWriteFailureText(result, { encrypted = false } = {}) {
  const reason = String(result?.reason || 'write-failed');
  if (isFlushFailure(result)) {
    return fileText(
      'Der aktuelle Stand konnte vorher nicht im Browser gesichert werden, deshalb wurde nichts in die Datei geschrieben. Folgen Sie dem Speicherhinweis, falls einer angezeigt wird, und versuchen Sie es dann erneut.',
      'The current state could not be saved in the browser first, so nothing was written to the file. Follow the storage notice if one is shown, then try again.',
    );
  }
  if (reason === 'size-limit') return fileTooLargeText(result.details);
  if (reason === 'project-meta-write-failed') {
    return fileText(
      'Die Datei wurde geschrieben, aber ihre Verknüpfung konnte nicht sicher im Assessment gespeichert werden. Bewahren Sie die Datei auf und verknüpfen Sie sie erneut.',
      'The file was written, but its link could not be stored safely in the assessment. Keep the file and link it again.',
    );
  }
  if (
    reason.startsWith('write-verify') ||
    reason === 'private-key-write-verify-mismatch' ||
    reason === 'vault-payload-mismatch'
  ) {
    return fileText(
      encrypted
        ? 'Vault oder Private Key konnten nach dem Schreiben nicht vollständig geprüft werden, deshalb wurden sie nicht mit dem Assessment verknüpft. Versuchen Sie es mit einem anderen Speicherort erneut, zum Beispiel einem lokalen Ordner statt eines Netzlaufwerks.'
        : 'Die Arbeitsdatei wurde geschrieben, konnte aber nicht vollständig zurückgelesen und geprüft werden, deshalb wurde sie nicht mit dem Assessment verknüpft. Versuchen Sie es mit einem anderen Speicherort erneut, zum Beispiel einem lokalen Ordner statt eines Netzlaufwerks.',
      encrypted
        ? 'The vault or private key could not be checked completely after writing, so they were not linked to the assessment. Try again with a different location, for example a local folder instead of a network drive.'
        : 'The working file was written but could not be read back and checked completely, so it was not linked to the assessment. Try again with a different location, for example a local folder instead of a network drive.',
    );
  }
  if (
    reason.includes('customization') ||
    reason.includes('risk-model') ||
    reason === 'invalid-profile'
  ) {
    return fileText(
      'Individualisierungsprofil und Risikomodell konnten vor dem Speichern nicht vollständig geprüft werden. Es wurden keine Daten in die Arbeitsdatei geschrieben. Laden Sie die Anwendung neu und versuchen Sie es erneut.',
      'The customisation profile and risk model could not be checked completely before saving. No data was written to the working file. Reload the application and try again.',
    );
  }
  return fileText(
    encrypted
      ? 'Die verschlüsselte Arbeitsdatei konnte nicht gespeichert werden. Ihr Stand im Browser ist unverändert. Bitte versuchen Sie es erneut oder wählen Sie andere Speicherorte.'
      : 'Die Arbeitsdatei konnte nicht gespeichert werden. Ihr Stand im Browser ist unverändert. Bitte versuchen Sie es erneut oder wählen Sie einen anderen Speicherort.',
    encrypted
      ? 'The encrypted working file could not be saved. Your state in the browser is unchanged. Please try again or choose other locations.'
      : 'The working file could not be saved. Your state in the browser is unchanged. Please try again or choose a different location.',
  );
}

function nowIso() {
  return new Date().toISOString();
}

function slugify(s) {
  return (
    foldToAsciiLetters(String(s || 'assessment'))
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'assessment'
  );
}

function workspaceFileName(projectName) {
  return workingFileName(slugify(projectName), 'file');
}

function encryptedWorkspaceFileName(projectName) {
  return workingFileName(slugify(projectName), 'vault');
}

function encryptedPrivateKeyFileName(projectName) {
  return workingFileName(slugify(projectName), 'key');
}

function supported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.showOpenFilePicker === 'function' &&
    typeof window.showSaveFilePicker === 'function' &&
    isWorkspaceStorageAvailable()
  );
}

function cryptoSupported() {
  return (
    typeof crypto !== 'undefined' &&
    crypto &&
    crypto.subtle &&
    typeof crypto.getRandomValues === 'function'
  );
}

function showUnsupportedDialog() {
  let controller = null;
  controller = showModal({
    title: fileText(
      'Arbeitsdatei in diesem Browser nicht verfügbar',
      'Working files are unavailable in this browser',
    ),
    content: (() => {
      const body = document.createElement('div');
      body.className = 'file-workspace-unsupported';
      const p = document.createElement('p');
      p.textContent = fileText(
        'Nur der Arbeitsdatei-Workflow ist betroffen. Er benötigt die File System Access API und IndexedDB und wird in aktuellen Desktop-Versionen von Chrome und Edge unterstützt. Firefox und Safari stellen die benötigten Dateischnittstellen nicht vollständig bereit.',
        'Only the working-file workflow is affected. It requires the File System Access API and IndexedDB and is supported in current desktop versions of Chrome and Edge. Firefox and Safari do not fully provide the required file interfaces.',
      );
      body.appendChild(p);
      const fallback = document.createElement('p');
      fallback.textContent = fileText(
        'Die Kernanwendung kann weiterhin als Browser-Assessment genutzt werden. Sichern Sie den Arbeitsstand regelmäßig über die verfügbaren Exportfunktionen.',
        'The core application can still be used as a browser assessment. Back up the working state regularly with the available export features.',
      );
      body.appendChild(fallback);
      return body;
    })(),
    buttons: [
      {
        label: fileText('Schließen', 'Close'),
        class: 'primary',
        onclick: () => controller?.close(),
      },
    ],
  });
}

function appendText(el, tag, text, className = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  el.appendChild(node);
  return node;
}

function makeBulletList(items) {
  const list = document.createElement('ol');
  list.className = 'file-workspace-flow';
  for (const item of items) {
    appendText(list, 'li', item);
  }
  return list;
}

function makeInfoCard(title, body, tone = '') {
  const card = document.createElement('section');
  card.className = `file-workspace-card${tone ? ` is-${tone}` : ''}`;
  appendText(card, 'strong', title);
  appendText(card, 'p', body);
  return card;
}

function createProgressItems(status = {}) {
  return [
    {
      id: 'snapshot',
      label: fileText('Assessment-Zustand vorbereiten', 'Prepare assessment state'),
      status: status.snapshot || 'pending',
    },
    {
      id: 'crypto',
      label: fileText(
        'Schlüsselmaterial und Vault-Inhalt erzeugen',
        'Generate key material and vault content',
      ),
      status: status.crypto || 'pending',
    },
    {
      id: 'privateKey',
      label: fileText('Private-Key-Datei schreiben', 'Write private-key file'),
      status: status.privateKey || 'pending',
    },
    {
      id: 'vault',
      label: fileText('Verschlüsseltes Vault schreiben', 'Write encrypted vault'),
      status: status.vault || 'pending',
    },
    {
      id: 'autosave',
      label: fileText('Fortlaufendes Speichern aktivieren', 'Activate continuous saving'),
      status: status.autosave || 'pending',
    },
  ];
}

function makeEncryptedWizardProgress(stage = 'vault') {
  const steps = [
    { id: 'vault', title: fileText('Vault-Speicherort', 'Vault location') },
    { id: 'key', title: fileText('Private Key', 'Private key') },
    { id: 'writing', title: fileText('Erstellen & prüfen', 'Create & verify') },
    { id: 'done', title: fileText('Autosave aktiv', 'Autosave active') },
  ];
  const stageIndex =
    stage === 'error'
      ? 2
      : Math.max(
          0,
          steps.findIndex((item) => item.id === stage),
        );
  const nav = document.createElement('ol');
  nav.className = 'file-workspace-wizard-progress';
  steps.forEach((item, index) => {
    const li = document.createElement('li');
    const done = stage === 'done' || index < stageIndex;
    const active = stage !== 'done' && index === stageIndex;
    li.className = `file-workspace-wizard-progress-item${done ? ' is-done' : ''}${active ? ' is-active' : ''}${stage === 'error' && index === stageIndex ? ' is-error' : ''}`;
    appendText(li, 'span', String(index + 1), 'file-workspace-wizard-progress-index');
    appendText(li, 'span', item.title, 'file-workspace-wizard-progress-title');
    nav.appendChild(li);
  });
  return nav;
}

function makeEncryptedSetupStep({ title, text, state }) {
  const row = document.createElement('section');
  row.className = `file-workspace-setup-step is-${state || 'pending'}`;
  appendText(row, 'span', '', 'file-workspace-setup-step-marker');
  const copy = document.createElement('span');
  copy.className = 'file-workspace-setup-step-copy';
  appendText(copy, 'strong', title);
  appendText(copy, 'span', text);
  row.appendChild(copy);
  return row;
}

function makeEncryptedProgressChecklist(items) {
  const panel = document.createElement('section');
  panel.className = 'file-workspace-progress-panel';
  appendText(
    panel,
    'strong',
    fileText(
      'Was riskfant gerade macht',
      'What riskfant is doing',
    ),
  );
  const list = document.createElement('ol');
  list.className = 'file-workspace-progress-list';
  for (const item of items || createProgressItems()) {
    const row = document.createElement('li');
    row.className = `file-workspace-progress-item is-${item.status || 'pending'}`;
    appendText(row, 'span', '', 'file-workspace-progress-marker');
    appendText(row, 'span', item.label, 'file-workspace-progress-label');
    list.appendChild(row);
  }
  panel.appendChild(list);
  return panel;
}

function makeWorkspaceGuideContent(mode, project) {
  const body = document.createElement('div');
  body.className = 'file-workspace-guide';
  const encryptedMode = mode === 'save-encrypted' || mode === 'open-encrypted';

  appendText(
    body,
    'p',
    mode === 'info'
      ? fileText(
          'Die Arbeitsdatei ist eine portable Vollkopie des Assessment-Zustands für Übergabe und Weiterbearbeitung auf anderer Hardware. Die Datei kann auf einem lokalen oder synchronisierten Laufwerk liegen.',
          'The working file is a portable full copy of the assessment state for handover and continued editing on different hardware. It can live on a local or synchronized drive.',
        )
      : mode === 'save'
        ? fileText(
            `riskfant verbindet "${project?.name || 'dieses Assessment'}" mit einer lokalen Arbeitsdatei. Diese Datei enthält fortlaufend den vollständigen Assessment-Zustand über alle Module.`,
            `riskfant links "${project?.name || 'this assessment'}" to a local working file. This file continuously contains the complete assessment state across all modules.`,
          )
        : mode === 'save-encrypted'
          ? fileText(
              `riskfant legt für "${project?.name || 'dieses Assessment'}" ein neues verschlüsseltes Vault mit vollständigem Assessment-Zustand an. Sie wählen Speicherort und Dateiname für das Vault sowie eine separate Private-Key-Datei; beide Dateien werden später zusammen benötigt.`,
              `riskfant creates a new encrypted vault with the complete assessment state for "${project?.name || 'this assessment'}". You choose the location and file name for the vault plus a separate private-key file; both files are required together later.`,
            )
          : fileText(
              'riskfant öffnet eine bestehende Arbeitsdatei von einem Laufwerk und legt daraus ein neues Portfolio-Assessment mit allen enthaltenen Modulen an. Verschlüsselte Vault-Dateien benötigen die passende Private-Key-Datei.',
              'riskfant opens an existing working file from a drive and creates a new portfolio assessment with all contained modules. Encrypted vault files require the matching private-key file.',
            ),
  );

  appendText(body, 'h3', fileText('Ablauf', 'Flow'));
  body.appendChild(
    makeBulletList(
      mode === 'info'
        ? [
            fileText(
              'Auf Gerät A speichern und die Laufwerkssynchronisierung vollständig abschließen lassen.',
              'Save on device A and let drive synchronization finish completely.',
            ),
            fileText(
              'Auf Gerät B dieselbe Arbeitsdatei öffnen und weiterbearbeiten.',
              'Open the same working file on device B and continue editing.',
            ),
            fileText(
              'Nach Änderungen wieder warten, bis die Datei vollständig synchronisiert wurde.',
              'After changes, wait again until the file has fully synchronized.',
            ),
            fileText(
              'Nicht gleichzeitig auf zwei Geräten in derselben Datei arbeiten.',
              'Do not work in the same file on two devices at the same time.',
            ),
          ]
        : mode === 'save'
          ? [
              fileText('Ablageort auf dem Laufwerk wählen.', 'Choose a location on the drive.'),
              fileText(
                'riskfant schreibt den vollständigen Assessment-Stand in diese Datei.',
                'riskfant writes the complete assessment state to that file.',
              ),
              fileText(
                'Während der Bearbeitung speichert riskfant fortlaufend in dieselbe Datei.',
                'While editing, riskfant continuously saves back to the same file.',
              ),
              fileText(
                'Vor dem Wechsel auf ein anderes Gerät die Datei vollständig synchronisieren lassen.',
                'Before switching to another device, let the file sync completely.',
              ),
            ]
          : mode === 'save-encrypted'
            ? [
                fileText(
                  'Neues Vault auf einem Laufwerk anlegen.',
                  'Create a new vault on a drive.',
                ),
                fileText(
                  'Separate Private-Key-Datei anlegen und geschützt aufbewahren.',
                  'Create a separate private-key file and keep it protected.',
                ),
                fileText(
                  'riskfant schreibt den vollständigen Assessment-Stand verschlüsselt in die Vault-Datei.',
                  'riskfant writes the complete assessment state encrypted into the vault file.',
                ),
                fileText(
                  'Zum Öffnen auf einem anderen Gerät werden Vault und passender Private Key benötigt.',
                  'Opening it on another device requires the vault and the matching private key.',
                ),
              ]
            : [
                fileText(
                  'Arbeitsdatei vom Laufwerk auswählen.',
                  'Choose the working file from the drive.',
                ),
                fileText(
                  'riskfant prüft das Paket und legt es als neues Assessment an.',
                  'riskfant validates the package and creates it as a new assessment.',
                ),
                fileText(
                  'Danach ist fortlaufendes Speichern in dieselbe Datei aktiv.',
                  'Continuous saving to the same file is then active.',
                ),
                fileText(
                  'Änderungen auf einem anderen Gerät erst nach abgeschlossener Synchronisierung fortsetzen.',
                  'Continue changes on another device only after sync has completed.',
                ),
              ],
    ),
  );

  const grid = document.createElement('div');
  grid.className = 'file-workspace-card-grid';
  grid.appendChild(
    makeInfoCard(
      fileText('Geeignet für Übergabe', 'Good for handover'),
      fileText(
        encryptedMode
          ? 'Die Vault-Datei kann auf einem Laufwerk liegen und auf anderer Hardware mit dem passenden Private Key offline weiterbearbeitet werden.'
          : 'Die Datei kann auf einem Laufwerk liegen und auf anderer Hardware offline weiterbearbeitet werden.',
        encryptedMode
          ? 'The vault file can live on a drive and be continued offline on different hardware with the matching private key.'
          : 'The file can live on a drive and be continued offline on different hardware.',
      ),
    ),
  );
  grid.appendChild(
    makeInfoCard(
      fileText('Nicht gleichzeitig bearbeiten', 'Do not edit at the same time'),
      fileText(
        'Bitte dieselbe Arbeitsdatei nicht parallel auf zwei Geräten bearbeiten. Ohne Merge-Logik kann die Laufwerkssynchronisierung Konfliktkopien erzeugen oder die spätere Änderung gewinnt.',
        'Do not edit the same working file on two devices at the same time. Without merge logic, drive synchronization can create conflict copies or the later change wins.',
      ),
      'warning',
    ),
  );
  grid.appendChild(
    makeInfoCard(
      fileText(
        'Lokales Schreiben, externe Synchronisierung',
        'Local write, external synchronization',
      ),
      fileText(
        'riskfant schreibt lokal in die ausgewählte Datei. Synchronisierung und Laufwerksbereitstellung übernimmt die Umgebung des Nutzers.',
        'riskfant writes locally to the selected file. Synchronization and drive availability are handled by the user environment.',
      ),
    ),
  );
  grid.appendChild(
    makeInfoCard(
      fileText('Browser-Unterstützung', 'Browser support'),
      fileText(
        'Direkte Arbeitsdateien benötigen die File System Access API und IndexedDB und werden in aktuellen Desktop-Versionen von Chrome und Edge unterstützt. In Firefox und Safari kann die Kernanwendung genutzt werden, dieser Dateizugriff jedoch nicht.',
        'Direct working files require the File System Access API and IndexedDB and are supported in current desktop versions of Chrome and Edge. Firefox and Safari can use the core application, but not this file workflow.',
      ),
      'warning',
    ),
  );
  grid.appendChild(
    makeInfoCard(
      encryptedMode
        ? fileText('Verschlüsselte Datei', 'Encrypted file')
        : fileText('Offene Datei', 'Open file'),
      fileText(
        encryptedMode
          ? 'Die Assessment-Inhalte werden verschlüsselt in die Vault-Datei geschrieben. Der Private Key liegt separat und nicht im Vault; riskfant merkt sich auf diesem Gerät den Dateizugriff und den Schlüsselbezug, damit fortlaufendes Speichern funktioniert.'
          : 'Diese Arbeitsdatei ist ein offenes JSON-Paket. Optional kann beim Anlegen eine verschlüsselte Arbeitsdatei als Vault gewählt werden; sie benötigt beim Öffnen den passenden Private Key.',
        encryptedMode
          ? 'The assessment content is written encrypted into the vault file. The private key is separate and not stored inside the vault; riskfant remembers the file access and key reference on this device so continuous saving works.'
          : 'This working file is an open JSON package. Optionally, an encrypted vault working file can be chosen during creation; opening it requires the matching private key.',
      ),
    ),
  );
  body.appendChild(grid);

  const foot = document.createElement('p');
  foot.className = 'file-workspace-footnote';
  foot.textContent = fileText(
    encryptedMode
      ? 'Browser-Storage bleibt während der aktiven Bearbeitung Arbeitskontext; die Vault-Datei ist die verschlüsselte portable Übergabe- und Wiederaufnahme-Datei.'
      : 'Browser-Storage bleibt während der aktiven Bearbeitung Arbeitskontext; die ausgewählte Datei ist die portable Übergabe- und Wiederaufnahme-Datei.',
    encryptedMode
      ? 'Browser storage remains the working context while editing; the vault file is the encrypted portable handover and resume file.'
      : 'Browser storage remains the working context while editing; the selected file is the portable handover and resume file.',
  );
  body.appendChild(foot);

  return body;
}

function showWorkspaceInfoDialog() {
  let controller = null;
  const project = getProject(getActiveProjectId());
  controller = showModal({
    title: fileText('Arbeitsdatei: Nutzung und Grenzen', 'Working file: use and limits'),
    content: makeWorkspaceGuideContent('info', project),
    closeable: true,
    buttons: [
      {
        label: fileText('Verstanden', 'Got it'),
        class: 'primary',
        onclick: () => controller?.close(),
      },
    ],
  });
}

function showWorkspaceGuideDialog({ mode, project, onProceed }) {
  return new Promise((resolve) => {
    let controller = null;
    let settled = false;
    const title =
      mode === 'save-encrypted'
        ? fileText('Verschlüsselte Arbeitsdatei anlegen', 'Create encrypted working file')
        : mode === 'save'
          ? fileText('Arbeitsdatei speichern', 'Save working file')
          : fileText('Arbeitsdatei öffnen', 'Open working file');
    const proceedLabel =
      mode === 'save-encrypted'
        ? fileText('Neues Vault anlegen', 'Create new vault')
        : mode === 'save'
          ? fileText('Ablageort wählen', 'Choose location')
          : fileText('Datei auswählen', 'Choose file');

    const finish = (res) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    controller = showModal({
      title,
      content: makeWorkspaceGuideContent(mode, project),
      closeable: true,
      onClose: () => {
        finish({ ok: false, reason: 'cancelled' });
      },
      buttons: [
        {
          label: fileText('Abbrechen', 'Cancel'),
          class: 'secondary',
          onclick: () => {
            controller?.close();
          },
        },
        {
          label: proceedLabel,
          class: 'primary',
          onclick: async () => {
            try {
              const res = await onProceed();
              finish(res);
              controller?.close();
            } catch (err) {
              // Never swallow: the user chose an action and must learn that
              // it did not complete.
              console.error('[file-workspace] working-file action failed:', err);
              toast(
                mode === 'open'
                  ? fileText(
                      'Die Arbeitsdatei konnte nicht geöffnet werden. Prüfen Sie in der Übersicht, ob bereits ein Assessment dazu angelegt wurde, und versuchen Sie es sonst erneut.',
                      'The working file could not be opened. Check the overview to see whether an assessment was already created for it; otherwise try again.',
                    )
                  : fileText(
                      'Die Arbeitsdatei konnte nicht gespeichert werden. Ihr Stand im Browser ist unverändert. Bitte versuchen Sie es erneut.',
                      'The working file could not be saved. Your state in the browser is unchanged. Please try again.',
                    ),
                'error',
                0,
              );
              finish({ ok: false, reason: 'failed', error: err });
              controller?.close();
            }
          },
        },
      ],
    });
  });
}

function makeEncryptedWorkspaceCreateContent(project, state = {}) {
  const body = document.createElement('div');
  body.className = 'file-workspace-guide file-workspace-encrypted-wizard';
  const stage = state.stage || 'vault';
  const statusTone = state.statusTone || 'neutral';
  const statusText =
    state.statusText ||
    fileText(
      'Wählen Sie zuerst den Speicherort für das Vault. riskfant schreibt erst, wenn auch der Private Key gewählt wurde.',
      'Choose the vault location first. riskfant writes only after the private key has also been chosen.',
    );

  const intro = document.createElement('section');
  intro.className = 'file-workspace-wizard-intro';
  appendText(
    intro,
    'strong',
    fileText(
      `Verschlüsselte Arbeitsdatei für "${project?.name || 'dieses Assessment'}"`,
      `Encrypted working file for "${project?.name || 'this assessment'}"`,
    ),
  );
  appendText(
    intro,
    'p',
    fileText(
      'riskfant legt eine verschlüsselte Vault-Datei und eine separate Private-Key-Datei an. Der Schlüssel wird nicht im Vault gespeichert; beide Dateien werden später zum Öffnen benötigt.',
      'riskfant creates an encrypted vault file and a separate private-key file. The key is not stored inside the vault; both files are required to open it later.',
    ),
  );
  body.appendChild(intro);
  body.appendChild(makeEncryptedWizardProgress(stage));

  const setup = document.createElement('section');
  setup.className = 'file-workspace-setup-panel';
  appendText(setup, 'strong', fileText('Dateien auswählen', 'Choose files'));

  setup.appendChild(
    makeEncryptedSetupStep({
      title: fileText('Vault-Datei', 'Vault file'),
      text: state.vaultFileName
        ? fileText(
            `Speicherort gewählt: ${state.vaultFileName}`,
            `Location chosen: ${state.vaultFileName}`,
          )
        : fileText(
            'Wählen Sie Speicherort und Dateiname für das neue verschlüsselte Vault.',
            'Choose the location and file name for the new encrypted vault.',
          ),
      state: state.vaultFileName ? 'done' : stage === 'vault' ? 'active' : 'pending',
    }),
  );
  setup.appendChild(
    makeEncryptedSetupStep({
      title: fileText('Private-Key-Datei', 'Private-key file'),
      text: state.privateKeyFileName
        ? fileText(
            `Speicherort gewählt: ${state.privateKeyFileName}`,
            `Location chosen: ${state.privateKeyFileName}`,
          )
        : state.vaultFileName
          ? fileText(
              'Wählen Sie jetzt die separate Private-Key-Datei. Ohne diese Datei kann das Vault nicht geöffnet oder fortlaufend gespeichert werden.',
              'Now choose the separate private-key file. Without it, the vault cannot be opened or continuously saved.',
            )
          : fileText(
              'Folgt nach der Vault-Datei. Der Private Key sollte getrennt und geschützt abgelegt werden.',
              'Comes after the vault file. The private key should be stored separately and protected.',
            ),
      state: state.privateKeyFileName ? 'done' : stage === 'key' ? 'active' : 'pending',
    }),
  );
  body.appendChild(setup);

  const status = document.createElement('p');
  status.className = `file-workspace-create-status is-${statusTone}`;
  status.setAttribute('aria-live', 'polite');
  status.textContent = statusText;

  body.appendChild(makeEncryptedProgressChecklist(state.progressItems));
  body.appendChild(status);

  if (stage === 'done') {
    const summary = document.createElement('section');
    summary.className = 'file-workspace-success-summary';
    appendText(summary, 'strong', fileText('Setup abgeschlossen', 'Setup complete'));
    appendText(
      summary,
      'p',
      fileText(
        'Das Assessment wird jetzt verschlüsselt fortlaufend in die Vault-Datei geschrieben. Bewahren Sie Vault und Private Key getrennt und geschützt auf; wer beide Dateien besitzt, kann das Assessment öffnen.',
        'The assessment is now continuously written to the encrypted vault file. Keep the vault and private key separate and protected; anyone with both files can open the assessment.',
      ),
    );
    body.appendChild(summary);
  }

  return body;
}

function showEncryptedWorkspaceCreateDialog({ project }) {
  return new Promise((resolve) => {
    let controller = null;
    let settled = false;
    let vaultHandle = null;
    let privateKeyHandle = null;
    let busy = false;
    let stage = 'vault';
    let finalResult = null;
    const progressStatus = {};
    let statusTone = 'neutral';
    let statusText = fileText(
      'Wählen Sie zuerst den Speicherort für das Vault. Noch wurde nichts geschrieben.',
      'Choose the vault location first. Nothing has been written yet.',
    );

    const finish = (res) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const resetProgress = () => {
      for (const key of Object.keys(progressStatus)) delete progressStatus[key];
    };

    const setProgress = ({ id, status }) => {
      if (!id) return;
      progressStatus[id] = status || 'pending';
      update();
    };

    const buttonLabel = () => {
      if (busy) return fileText('Bitte warten ...', 'Please wait ...');
      if (finalResult?.ok) return fileText('Assessment öffnen', 'Open assessment');
      if (!vaultHandle) return fileText('Vault-Speicherort wählen', 'Choose vault location');
      if (!privateKeyHandle)
        return fileText('Private-Key-Speicherort wählen', 'Choose private-key location');
      return fileText('Erneut schreiben', 'Try writing again');
    };

    const update = () => {
      controller?.setContent(
        makeEncryptedWorkspaceCreateContent(project, {
          stage,
          vaultFileName: vaultHandle?.name || '',
          privateKeyFileName: privateKeyHandle?.name || '',
          statusTone,
          statusText,
          progressItems: createProgressItems(progressStatus),
        }),
      );
      const primary = controller?.element?.querySelector('.rkf-modal-footer .primary');
      if (primary) {
        primary.textContent = buttonLabel();
        primary.disabled = busy;
      }
      const secondary = controller?.element?.querySelector('.rkf-modal-footer .secondary');
      if (secondary) {
        secondary.disabled = busy;
        secondary.hidden = Boolean(finalResult?.ok);
      }
    };

    const pickVault = async () => {
      try {
        vaultHandle = await window.showSaveFilePicker({
          suggestedName: encryptedWorkspaceFileName(project.name),
          types: vaultPickerTypes(),
          excludeAcceptAllOption: false,
        });
        stage = 'key';
        statusTone = 'ready';
        statusText = fileText(
          `Vault-Speicherort gewählt: ${vaultHandle.name}. Wählen Sie jetzt den separaten Private Key.`,
          `Vault location chosen: ${vaultHandle.name}. Now choose the separate private key.`,
        );
        // The dialog status line above is the only feedback for this step.
        update();
        return { ok: true };
      } catch (err) {
        if (isAbort(err)) return { ok: false, reason: 'cancelled' };
        console.warn('[file-workspace] encrypted vault save picker failed:', err);
        toast(
          fileText(
            'Der Speicherort für das Vault konnte nicht verwendet werden. Wählen Sie bitte einen anderen Ordner, zum Beispiel in Ihren Dokumenten.',
            'The vault location could not be used. Please choose a different folder, for example in your documents.',
          ),
          'error',
        );
        return { ok: false, reason: 'picker-failed', error: err };
      }
    };

    const writeSelectedFiles = async () => {
      resetProgress();
      busy = true;
      stage = 'writing';
      statusTone = 'progress';
      statusText = fileText(
        'riskfant erstellt Schlüssel, schreibt Vault und Private Key und aktiviert danach fortlaufendes Speichern.',
        'riskfant is generating keys, writing the vault and private key, then activating continuous saving.',
      );
      update();
      const res = await createEncryptedWorkspaceFromHandles(
        project.id,
        vaultHandle,
        privateKeyHandle,
        {
          onProgress: setProgress,
        },
      );
      busy = false;
      if (res?.ok) {
        finalResult = res;
        stage = 'done';
        statusTone = 'done';
        statusText = fileText(
          'Vault geschrieben, Private Key geschrieben und fortlaufendes Speichern aktiviert.',
          'Vault written, private key written, and continuous saving activated.',
        );
      } else {
        stage = 'error';
        statusTone = 'error';
        if (isFlushFailure(res)) {
          statusText = fileText(
            'Der aktuelle Stand konnte vor dem Schreiben nicht im Browser gesichert werden. Es wurde noch keine Datei geschrieben. Versuchen Sie es erneut.',
            'The current state could not be saved in the browser before writing. No file has been written yet. Please try again.',
          );
        } else if (res?.filesWritten === true && res?.reason === 'project-meta-write-failed') {
          statusText = fileText(
            'Vault und Private Key wurden geschrieben, aber nicht mit dem Assessment verknüpft. Bewahren Sie beide Dateien auf und versuchen Sie es erneut.',
            'The vault and private key were written but not linked to the assessment. Keep both files and try again.',
          );
        } else {
          statusText = fileText(
            'Vault oder Private Key konnten nicht geschrieben werden. Sie können es mit denselben Speicherorten erneut versuchen.',
            'The vault or private key could not be written. You can retry with the same locations.',
          );
        }
      }
      update();
      return res;
    };

    const pickKeyAndCreate = async () => {
      try {
        privateKeyHandle = await window.showSaveFilePicker({
          suggestedName: encryptedPrivateKeyFileName(project.name),
          types: privateKeyPickerTypes(),
          excludeAcceptAllOption: false,
        });
        statusTone = 'ready';
        statusText = fileText(
          `Private-Key-Speicherort gewählt: ${privateKeyHandle.name}. riskfant schreibt jetzt beide Dateien.`,
          `Private-key location chosen: ${privateKeyHandle.name}. riskfant will now write both files.`,
        );
      } catch (err) {
        if (isAbort(err)) return { ok: false, reason: 'cancelled' };
        console.warn('[file-workspace] encrypted private-key save picker failed:', err);
        toast(
          fileText(
            'Der Speicherort für den Private Key konnte nicht verwendet werden. Wählen Sie bitte einen anderen Ordner, möglichst getrennt vom Vault.',
            'The private-key location could not be used. Please choose a different folder, ideally separate from the vault.',
          ),
          'error',
        );
        return { ok: false, reason: 'private-key-picker-failed', error: err };
      }

      update();
      return writeSelectedFiles();
    };

    controller = showModal({
      title: fileText('Verschlüsseltes Vault anlegen', 'Create encrypted vault'),
      content: makeEncryptedWorkspaceCreateContent(project, {
        stage,
        progressItems: createProgressItems(progressStatus),
      }),
      closeable: false,
      onClose: () => {
        finish(finalResult?.ok ? finalResult : { ok: false, reason: 'cancelled' });
      },
      buttons: [
        {
          label: fileText('Abbrechen', 'Cancel'),
          class: 'secondary',
          onclick: () => {
            controller?.close();
          },
        },
        {
          label: buttonLabel(),
          class: 'primary',
          onclick: async () => {
            if (busy) return;
            if (finalResult?.ok) {
              finish(finalResult);
              controller?.close();
              return;
            }
            if (!vaultHandle) {
              await pickVault();
              return;
            }
            if (!privateKeyHandle) {
              await pickKeyAndCreate();
              return;
            }
            await writeSelectedFiles();
          },
        },
      ],
    });
  });
}

async function ensureReadWritePermission(handle, request = false) {
  if (!handle) return false;
  const opts = { mode: 'readwrite' };
  try {
    if (typeof handle.queryPermission === 'function') {
      const state = await handle.queryPermission(opts);
      if (state === 'granted') return true;
    }
    if (request && typeof handle.requestPermission === 'function') {
      return (await handle.requestPermission(opts)) === 'granted';
    }
  } catch (err) {
    console.warn('[file-workspace] permission check failed:', err);
  }
  return false;
}

function pickerTypes() {
  return [
    {
      description: 'riskfant Assessment working file',
      accept: {
        'application/json': ['.json'],
      },
    },
  ];
}

function vaultPickerTypes() {
  return [
    {
      description: 'riskfant encrypted assessment vault',
      accept: {
        'application/json': ['.json'],
      },
    },
  ];
}

function privateKeyPickerTypes() {
  return [
    {
      description: 'riskfant vault private key',
      accept: {
        'application/json': ['.json'],
      },
    },
  ];
}

function isAbort(err) {
  return err?.name === 'AbortError';
}

function miniButton(label) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.className = 'file-workspace-btn';
  return btn;
}

function stopWorkspacePanelEvent(event) {
  event?.stopPropagation?.();
}

function handleWorkspacePanelButton(event, action) {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  Promise.resolve()
    .then(action)
    .catch((err) => {
      console.warn('[file-workspace] workspace panel action failed:', err);
    });
}

function syncStatusVisibilityClass() {
  if (typeof document === 'undefined') return;
  const visible = Boolean(statusEl && !statusEl.hidden);
  document.body?.classList.toggle(STATUS_VISIBLE_CLASS, visible);
}

function scheduleStatusVisibilitySync() {
  if (typeof window === 'undefined') {
    syncStatusVisibilityClass();
    return;
  }
  if (statusSafeAreaFrame && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(statusSafeAreaFrame);
  }
  if (typeof window.requestAnimationFrame === 'function') {
    statusSafeAreaFrame = window.requestAnimationFrame(() => {
      statusSafeAreaFrame = null;
      syncStatusVisibilityClass();
    });
    return;
  }
  syncStatusVisibilityClass();
}

function ensureStatusElement() {
  if (statusEl) return statusEl;
  statusEl = document.createElement('section');
  statusEl.id = 'rkf-file-workspace-status';
  statusEl.className = 'file-workspace-status';
  statusEl.setAttribute('aria-live', 'polite');
  statusEl.hidden = true;
  statusEl.addEventListener('click', stopWorkspacePanelEvent);
  statusEl.addEventListener('pointerdown', stopWorkspacePanelEvent);

  const label = document.createElement('strong');
  label.textContent = fileText('Arbeitsdatei', 'Working file');
  label.className = 'file-workspace-label';
  statusTextEl = document.createElement('span');
  statusTextEl.className = 'file-workspace-status-text is-neutral';

  saveNowButton = miniButton(fileText('Jetzt speichern', 'Save now'));
  saveNowButton.addEventListener('click', (event) => {
    handleWorkspacePanelButton(event, () =>
      flushWorkspaceWrite({ requestPermission: true, reason: 'manual' }),
    );
  });

  infoButton = miniButton(fileText('Hinweis', 'Info'));
  infoButton.addEventListener('click', (event) => {
    handleWorkspacePanelButton(event, showWorkspaceInfoDialog);
  });

  permissionButton = miniButton(fileText('Zugriff erneuern', 'Renew access'));
  permissionButton.hidden = true;
  permissionButton.addEventListener('click', (event) => {
    handleWorkspacePanelButton(event, () =>
      flushWorkspaceWrite({ requestPermission: true, reason: 'permission' }),
    );
  });

  statusEl.appendChild(label);
  statusEl.appendChild(statusTextEl);
  statusEl.appendChild(saveNowButton);
  statusEl.appendChild(infoButton);
  statusEl.appendChild(permissionButton);
  document.body.appendChild(statusEl);
  scheduleStatusVisibilitySync();
  return statusEl;
}

function updateStatusBusyState() {
  if (!statusEl) return;
  statusEl.classList.toggle('is-writing', writeInProgress);
  statusEl.setAttribute('aria-busy', writeInProgress ? 'true' : 'false');
  if (saveNowButton) saveNowButton.disabled = writeInProgress;
  if (permissionButton) permissionButton.disabled = permissionButton.hidden || writeInProgress;
}

function setStatus({ visible, text, tone = 'neutral', showPermission = false }) {
  const el = ensureStatusElement();
  el.hidden = !visible;
  if (!visible) {
    statusTextEl.textContent = '';
    permissionButton.hidden = true;
    updateStatusBusyState();
    scheduleStatusVisibilitySync();
    return;
  }
  statusTextEl.textContent = text || '';
  const cleanTone = ['saved', 'saving', 'error'].includes(tone) ? tone : 'neutral';
  statusTextEl.className = `file-workspace-status-text is-${cleanTone}`;
  permissionButton.hidden = !showPermission;
  updateStatusBusyState();
  scheduleStatusVisibilitySync();
}

async function rememberHandle(projectId, handle, options = {}) {
  const record = await rememberWorkspaceHandle(projectId, handle, options);
  activeLinkCache = record;
  return record;
}

async function readLinkedHandle(projectId) {
  if (!projectId) return null;
  if (activeLinkCache?.projectId === projectId) return activeLinkCache;
  try {
    const record = await readWorkspaceHandle(projectId);
    activeLinkCache = record?.handle ? record : null;
    return activeLinkCache;
  } catch (err) {
    console.warn('[file-workspace] failed to read linked handle:', err);
    return null;
  }
}

async function withMutedAutosaveGuard(fn) {
  autosaveGuardMuteDepth += 1;
  try {
    return await fn();
  } finally {
    autosaveGuardMuteDepth = Math.max(0, autosaveGuardMuteDepth - 1);
  }
}

/** The browser replaces the file when it is closed: `mayReplace` is asked right before. */
async function writeTextToWritableHandle(handle, text, mayReplace = async () => true) {
  const writable = await handle.createWritable();
  let closed = false;
  try {
    await writable.write(text);
    if (!(await mayReplace())) {
      await writable.abort();
      return false;
    }
    await writable.close();
    closed = true;
    return true;
  } catch (err) {
    if (!closed && typeof writable.abort === 'function') {
      try {
        await writable.abort();
      } catch {
        /* best effort */
      }
    }
    throw err;
  }
}

async function readJsonFromHandle(handle) {
  if (!handle || typeof handle.getFile !== 'function') {
    return { ok: false, reason: 'write-verify-unavailable' };
  }
  try {
    const file = await handle.getFile();
    const text = await file.text();
    return { ok: true, payload: JSON.parse(text), file };
  } catch (error) {
    console.warn('[file-workspace] write verification failed:', error);
    return { ok: false, reason: 'write-verify-failed', error };
  }
}

async function verifyWrittenPayload(handle, payload, encrypted = false) {
  const readback = await readJsonFromHandle(handle);
  if (!readback.ok) return readback;
  try {
    const parsed = readback.payload;
    if (
      parsed?.exportType !== payload?.exportType ||
      parsed?.schemaVersion !== payload?.schemaVersion
    ) {
      return { ok: false, reason: 'write-verify-mismatch' };
    }
    if (payload?.exportedAt && parsed.exportedAt !== payload.exportedAt) {
      return { ok: false, reason: 'write-verify-stale' };
    }

    const expectedHash = encrypted
      ? payload?.records?.[0]?.payloadIntegrity?.canonicalHash || ''
      : payload?.integrity?.canonicalHash || '';
    const actualHash = encrypted
      ? parsed?.records?.[0]?.payloadIntegrity?.canonicalHash || ''
      : parsed?.integrity?.canonicalHash || '';
    if (expectedHash && actualHash !== expectedHash) {
      return { ok: false, reason: 'write-verify-integrity-mismatch' };
    }
    return { ok: true, file: readback.file };
  } catch (err) {
    console.warn('[file-workspace] write verification failed:', err);
    return { ok: false, reason: 'write-verify-failed', error: err };
  }
}

async function verifyEncryptedWorkspaceReadback(
  vaultHandle,
  expectedVault,
  privateKeyPayload,
  expectedPackagePayload,
) {
  const envelope = await verifyWrittenPayload(vaultHandle, expectedVault, true);
  if (!envelope.ok) return envelope;
  if (!privateKeyPayload) return { ok: false, reason: 'invalid-private-key' };

  const vaultReadback = await readJsonFromHandle(vaultHandle);
  if (!vaultReadback.ok) return vaultReadback;
  const verified = await verifyEncryptedAssessmentVault(
    vaultReadback.payload,
    privateKeyPayload,
    {
      expectedCanonicalHash: expectedPackagePayload?.integrity?.canonicalHash || '',
    },
  );
  return verified.ok
    ? { ok: true, payload: verified.payload, file: envelope.file }
    : {
        ok: false,
        reason: 'write-verify-decrypt-failed',
        cause: verified.reason || 'decrypt-failed',
        details: verified,
      };
}

async function verifyEncryptedWorkspaceFiles(vaultHandle, privateKeyHandle, built) {
  const keyReadback = await readJsonFromHandle(privateKeyHandle);
  if (!keyReadback.ok) return keyReadback;
  const privateKey = keyReadback.payload;
  if (
    privateKey?.exportType !== built.privateKey?.exportType ||
    privateKey?.schemaVersion !== built.privateKey?.schemaVersion ||
    privateKey?.keyId !== built.privateKey?.keyId
  ) {
    return { ok: false, reason: 'private-key-write-verify-mismatch' };
  }
  return verifyEncryptedWorkspaceReadback(
    vaultHandle,
    built.vault,
    privateKey,
    built.packagePayload,
  );
}

const fileDate = (file) => ({ lastModified: file.lastModified, size: file.size });
const sameFileDate = (state, file) =>
  state?.lastModified === file.lastModified && state?.size === file.size;

/** State the file holds now. It is read only when its date or size differ from `known`. */
async function readFileState(handle, known) {
  const file = await handle.getFile();
  if (sameFileDate(known, file)) return { ...known, file };
  const text = await file.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not a working file (any more): it has no checksum and matches no known state.
  }
  return { ...workingFileStamp(parsed), ...fileDate(file), file };
}

/** The next state this browser writes; its own count goes up. */
function nextFileState(last, content) {
  const by = last?.by || randomUuidV4();
  return { content, by, saves: { ...last?.saves, [by]: (last?.saves?.[by] || 0) + 1 } };
}

/** The assessment is as it was in `state`; an unreadable one ('') matches nothing. */
const sameContent = (state, content) => Boolean(content) && state?.content === content;
/** Without a count (a file of version 1.0.1, an ordinary package) nothing tells which state is newer. */
const buildsOn = (saves, state) => {
  const counted = Object.entries(state.saves);
  return counted.length > 0 && counted.every(([browser, count]) => (saves?.[browser] || 0) >= count);
};

/**
 * Links of version 1.0.1 have no states: the file is the own one when it was written right before the
 * time the assessment noted for its last save (it noted it once the file was written and checked).
 */
function isLastWriteOfLink(projectId, exportedAt) {
  const elapsed =
    Date.parse(getProject(projectId)?.workspaceLastSavedAt || '') - Date.parse(exportedAt);
  return elapsed >= 0 && elapsed < 120_000;
}

const privateKeyFile = (privateKey) =>
  privateKey ? new Blob([JSON.stringify(privateKey)]) : null;

/** Package in the file, a vault with the key of its link; null when it cannot be read. */
async function readFilePackage(file, privateKey) {
  const parsed = await parseAssessmentImportLabFiles(file, privateKeyFile(privateKey));
  return parsed?.ok ? parsed.payload : null;
}

/**
 * A state from elsewhere replaces the stored assessment without a question when this browser has
 * nothing the file lacks: the assessment is as it was last shared, and the file builds on that state.
 */
async function adoptFileState(projectId, link, { file, known, content, mark }) {
  const payload = await readFilePackage(file.file, link.privateKey);
  const saves = payload?.workingFile?.saves;
  const base = known.find((state) => sameContent(state, content) && buildsOn(saves, state));
  if (!base || !mark) return false;
  const state = { hash: file.hash, by: base.by, saves, ...fileDate(file) };
  const adopted = await workspaceOpenDeps.adoptSnapshot(projectId, {
    ...snapshotOfPackage(payload),
    name: payload.project.name,
    mark,
    // Noted first, like a write: if the page ends in between, the next start knows which one it has.
    note: async (cells) => {
      state.content = await storedContentHash(projectId, cells);
      await putWorkspaceFileStates(projectId, [base, { ...state, taking: true }]);
    },
  });
  await putWorkspaceFileStates(projectId, adopted?.ok ? [state] : [base]);
  return adopted?.ok === true;
}

// Writes per assessment and file, one after the other. While one runs, further requests for the same file
// share the next one, which takes the state of its start. A file chosen anew does not wait for a write to
// the former one, which may hang with its drive.
const turns = new Map();
const isSameFile = async (a, b) => a === b || (await a.isSameEntry?.(b)) === true;
async function formerWrite(last, handle) {
  if (last && (await isSameFile(last.handle, handle))) await last.result;
}
function inTurn(projectId, handle, job, share = null) {
  const last = turns.get(projectId);
  if (share && last?.waiting && last.share === share) return last.result;
  const turn = { handle, share, waiting: true };
  turn.result = formerWrite(last, handle)
    .catch(() => {})
    .then(() => {
      turn.waiting = false;
      return job();
    })
    .finally(() => {
      if (turns.get(projectId) === turn) turns.delete(projectId);
    });
  turns.set(projectId, turn);
  return turn.result;
}

/**
 * Bring the assessment and its linked file into step: write the file, or take over what another browser
 * saved there. A file with a state this browser does not know is never replaced
 * (`WORKSPACE_FILE_CHANGED` with `hash` and `exportedAt`), unless `replace` allows it: `true` for a file
 * the user just chose, or the `hash` of the state the user decided to replace.
 */
export function writePackageToHandle(projectId, handle, link = {}, { replace } = {}) {
  return inTurn(
    projectId,
    handle,
    () => writePackageNow(projectId, handle, link, replace),
    replace === undefined ? handle : null,
  );
}

async function writePackageNow(projectId, handle, link, replace) {
  const flushed = await withMutedAutosaveGuard(() =>
    flushWorkspaceAssessmentState(projectId, 'workspace-write'),
  );
  if (!flushed.ok) return { ...flushed, flushFailed: true };

  const encrypted = link.kind === ENCRYPTED_HANDLE_KIND;
  const mark = workspaceOpenDeps.editMark();
  const content = await storedContentHash(projectId);
  const record = replace === true ? null : await readWorkspaceHandle(projectId);
  const known = (record?.states || []).filter(
    (state) => !state.taking || sameContent(state, content),
  );
  let file = null;
  let own = null;
  if (replace !== true) {
    file = await readFileState(handle, known.at(-1));
    own = known.find((state) => file.hash && state.hash === file.hash);
    if (sameContent(own, content)) {
      if (own.taking || !sameFileDate(own, file))
        await putWorkspaceFileStates(projectId, [{ ...own, ...fileDate(file), taking: false }]);
      return { ok: true, unchanged: true, filename: handle.name, encrypted };
    }
    const mayReplace =
      own ||
      file.hash === replace ||
      (!record?.states && isLastWriteOfLink(projectId, file.exportedAt));
    if (!mayReplace) {
      if (await adoptFileState(projectId, link, { file, known, content, mark }))
        return { ok: true, adopted: true, filename: handle.name, encrypted, savedAt: nowIso() };
      return fileChanged(file);
    }
  }

  const state = nextFileState(known.at(-1), content);
  const options = { workingFile: { saves: state.saves } };
  const built = encrypted
    ? await buildEncryptedAssessmentVaultWithKey(projectId, link.privateKey, options)
    : await buildAssessmentPackage(projectId, options);
  if (!built.ok) return built;

  const payload = encrypted ? built.vault : built.payload;
  const nextFile = packageFileText(payload);
  if (!nextFile.ok) return nextFile;
  state.hash = workingFileStamp(payload).hash;
  // Noted before the file is written: if the page ends in between, the file is still recognised.
  if (record) await putWorkspaceFileStates(projectId, own ? [own, state] : [state]);
  const written = await writeTextToWritableHandle(handle, nextFile.text, async () => {
    if (!file) return true;
    const now = await readFileState(handle, file);
    const same = now.hash === file.hash;
    file = now;
    return same;
  });
  if (!written) return fileChanged(file);
  const verified = encrypted
    ? await verifyEncryptedWorkspaceReadback(handle, payload, link.privateKey, built.packagePayload)
    : await verifyWrittenPayload(handle, payload, false);
  if (!verified.ok) return verified;
  Object.assign(state, fileDate(verified.file));
  if (record) {
    // The assessment may have got another file while this write was running.
    if ((await readWorkspaceHandle(projectId))?.linkedAt !== record.linkedAt)
      return { ok: false, reason: 'workspace-link-replaced', state };
    await putWorkspaceFileStates(projectId, [state]);
  }
  const savedAt = nowIso();
  let updated = updateProject(projectId, {
    workspaceFileName: handle.name || (encrypted ? built.filenames?.vault : built.filename),
    workspaceLastSavedAt: savedAt,
    workspaceMode: encrypted ? ENCRYPTED_HANDLE_KIND : HANDLE_KIND,
    workspaceProtection: encrypted ? 'encrypted-vault' : 'open-json',
  });
  // The metadata commit is confirmed asynchronously.
  if (typeof updated?.then === 'function') updated = await updated;
  if (!updated) {
    return {
      ok: false,
      reason: 'project-meta-write-failed',
      fileWritten: true,
      filename: handle.name || (encrypted ? built.filenames?.vault : built.filename),
    };
  }
  return {
    ok: true,
    savedAt,
    filename: handle.name || (encrypted ? built.filenames?.vault : built.filename),
    encrypted,
    state,
  };
}

const fileChanged = ({ hash, exportedAt }) => ({
  ok: false,
  reason: WORKSPACE_FILE_CHANGED,
  hash,
  exportedAt,
});

function workspaceWriteFailedStatusText(fileName) {
  return fileText(
    `${fileName} · nicht gespeichert, „Jetzt speichern“ erneut versuchen`,
    `${fileName} · not saved, try “Save now” again`,
  );
}

async function flushWorkspaceWrite({ requestPermission = false, reason = 'auto' } = {}) {
  const projectId = getActiveProjectId();
  if (!projectId) {
    setStatus({ visible: false });
    return { ok: false, reason: 'no-active-project' };
  }
  const link = await readLinkedHandle(projectId);
  if (!link?.handle) {
    setStatus({ visible: false });
    return { ok: false, reason: 'not-linked' };
  }
  if (writeInProgress) {
    writeAgain = true;
    return { ok: false, reason: 'write-in-progress' };
  }

  const fileName = link.handle.name || link.fileName || 'riskfant assessment';
  const hasPermission = await ensureReadWritePermission(link.handle, requestPermission);
  if (!hasPermission) {
    setStatus({
      visible: true,
      text: fileText(`${fileName} · Zugriff benötigt`, `${fileName} · access required`),
      tone: 'error',
      showPermission: true,
    });
    return { ok: false, reason: 'permission-denied' };
  }

  // Manual saves and permission grants are explicit user actions: a failure
  // there also gets a toast with the reason, not only the status line.
  const userTriggered = reason === 'manual' || reason === 'permission';
  const encrypted = link.kind === ENCRYPTED_HANDLE_KIND;
  writeInProgress = true;
  setStatus({
    visible: true,
    text: fileText(`${fileName} · wird gespeichert …`, `${fileName} · saving …`),
    tone: 'saving',
  });

  try {
    const res = await writePackageToHandle(projectId, link.handle, link);
    if (!res.ok) {
      setStatus({
        visible: true,
        text: workspaceWriteFailedStatusText(fileName),
        tone: 'error',
      });
      if (userTriggered) toast(workspaceWriteFailureText(res, { encrypted }), 'error', 0);
      return res;
    }
    setStatus({
      visible: true,
      text: fileText(`${fileName} · gespeichert`, `${fileName} · saved`),
      tone: 'saved',
    });
    return res;
  } catch (err) {
    console.warn('[file-workspace] write failed:', err);
    setStatus({
      visible: true,
      text: workspaceWriteFailedStatusText(fileName),
      tone: 'error',
    });
    const failed = { ok: false, reason: 'write-failed', error: err };
    if (userTriggered) toast(workspaceWriteFailureText(failed, { encrypted }), 'error', 0);
    return failed;
  } finally {
    writeInProgress = false;
    updateStatusBusyState();
    if (writeAgain) {
      writeAgain = false;
      scheduleWorkspaceWrite('queued');
    }
  }
}

function scheduleWorkspaceWrite(reason = 'auto') {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushWorkspaceWrite({ requestPermission: false, reason });
  }, AUTOSAVE_DELAY_MS);
}

function installAutosaveGuard() {
  // The working document's confirmed repository commits are the change
  // signal; Storage.prototype stays untouched.
  if (autosaveGuardInstalled) return;
  autosaveGuardInstalled = true;
  onPortfolioRepositoryCommitted((event) => {
    if (event.kind === 'working' && autosaveGuardMuteDepth === 0)
      scheduleWorkspaceWrite('autosave');
  });
}

async function refreshActiveStatus() {
  const projectId = getActiveProjectId();
  if (!projectId) {
    activeLinkCache = null;
    setStatus({ visible: false });
    return;
  }
  const link = await readLinkedHandle(projectId);
  if (!link?.handle) {
    setStatus({ visible: false });
    return;
  }
  const fileName = link.handle.name || link.fileName || 'riskfant assessment';
  const hasPermission = await ensureReadWritePermission(link.handle, false);
  setStatus({
    visible: true,
    text: hasPermission
      ? fileText(`${fileName} · verbunden`, `${fileName} · connected`)
      : fileText(`${fileName} · Zugriff benötigt`, `${fileName} · access required`),
    tone: hasPermission ? 'neutral' : 'error',
    showPermission: !hasPermission,
  });
}

/**
 * Stored link of the selected file, if any. When several links point at one
 * file, the most recently linked assessment that still exists wins. A failing
 * lookup is not fatal: the import path below then links a new assessment and
 * rolls it back itself if the link store is unusable.
 */
async function findLinkedWorkspaceProject(handle) {
  let matches;
  try {
    matches = await findWorkspaceHandlesForEntry(handle);
  } catch (err) {
    console.warn('[file-workspace] working-file link lookup failed:', err);
    return null;
  }
  const existing = matches
    .map((entry) => ({ ...entry, project: getProject(entry.projectId) }))
    .filter((entry) => entry.project)
    .sort((a, b) =>
      String(b.record?.linkedAt || '').localeCompare(String(a.record?.linkedAt || '')),
    );
  return existing[0] || null;
}

async function openWorkspaceProjectSafely(projectId) {
  try {
    return await workspaceOpenDeps.openProject(projectId);
  } catch (error) {
    console.error('[file-workspace] opening the assessment failed:', error);
    return { ok: false, reason: 'open-failed', error };
  }
}

async function openAlreadyLinkedWorkspaceFile(linked, handle) {
  const { project } = linked;
  const opened = await openWorkspaceProjectSafely(project.id);
  if (!opened?.ok) {
    workspaceOpenDeps.toast(
      fileText(
        `Diese Arbeitsdatei ist bereits mit dem Assessment „${project.name}“ verknüpft, das Assessment konnte aber nicht geöffnet werden. Öffnen Sie es über die Portfolio-Liste.`,
        `This working file is already linked to the assessment “${project.name}”, but the assessment could not be opened. Open it from the portfolio list.`,
      ),
      'error',
      0,
    );
    return {
      ...(opened || {}),
      ok: false,
      reason: opened?.reason || 'open-failed',
      project,
      alreadyLinked: true,
    };
  }
  // The file was chosen for the state it holds: a newer one is taken over now. The interface asks when
  // both sides changed and reports a state that was taken over.
  let result;
  try {
    result = await writePackageToHandle(project.id, handle, linked.record);
  } catch (error) {
    result = { ok: false, reason: 'write-failed', error };
  }
  if (!result.ok && result.reason !== WORKSPACE_FILE_CHANGED)
    workspaceOpenDeps.toast(workspaceWriteFailureText(result), 'error', 0);
  if (!result.ok || result.adopted) return { ok: true, project, alreadyLinked: true };
  workspaceOpenDeps.toast(
    fileText(
      `Diese Arbeitsdatei ist bereits mit dem Assessment „${project.name}“ verknüpft. Das bestehende Assessment wurde geöffnet, es wurde kein weiteres angelegt.`,
      `This working file is already linked to the assessment “${project.name}”. The existing assessment was opened; no further assessment was created.`,
    ),
    'info',
  );
  return { ok: true, project, alreadyLinked: true };
}

/**
 * Undo a just-created import whose working-file link could not be stored:
 * remove the (possibly partly written) link record, then the assessment.
 * Both stores are awaited.
 */
async function rollbackWorkspaceFileImport(projectId) {
  let linkRemoved = false;
  try {
    const removed = await deleteWorkspaceHandle(projectId);
    linkRemoved = removed?.ok === true;
  } catch (err) {
    console.warn('[file-workspace] rollback: working-file link removal failed:', err);
  }
  if (activeLinkCache?.projectId === projectId) activeLinkCache = null;
  let deleted;
  try {
    deleted = await deleteProject(projectId);
  } catch (err) {
    deleted = { ok: false, reason: 'project-delete-failed', error: err };
  }
  return {
    projectRemoved: deleted?.ok === true,
    linkRemoved,
    projectDelete: deleted || null,
  };
}

/**
 * "Open working file", transactional:
 *   1. pick the file and obtain read/write access;
 *   2. a file that is already linked opens its existing assessment (no second
 *      writer on the same file, no private-key prompt for a linked vault);
 *   3. read and validate the file (vault: with the chosen private key);
 *   4. create the assessment (awaited) under the name
 *      stored in the file (keepName: no " (Import)" suffix that continuous
 *      saving would write back into the file);
 *   5. store the link; if that fails, the assessment is rolled back and the
 *      user sees an error, so no unlinked "browser only" copy (for a vault:
 *      decrypted content) stays behind;
 *   6. open the assessment; success is reported only after it opened.
 */
// Parser reasons that point at the selected private key rather than the vault.
const PRIVATE_KEY_FAILURE_REASONS = new Set([
  'private-key-read-failed',
  'invalid-private-key',
  'key-mismatch',
  'decrypt-failed',
]);

/**
 * `relink`: `{ projectId, handle }` of an assessment whose file holds a state from elsewhere. That state
 * opens as an assessment of its own, which takes over the link; the other one stays as it is.
 */
async function openWorkspaceFileNow({ relink = null } = {}) {
  if (!supported()) {
    showUnsupportedDialog();
    return { ok: false, reason: 'unsupported' };
  }
  const notify = (...args) => workspaceOpenDeps.toast(...args);

  let handle;
  try {
    [handle] = relink
      ? [relink.handle]
      : await window.showOpenFilePicker({
          multiple: false,
          types: pickerTypes(),
          excludeAcceptAllOption: false,
        });
  } catch (err) {
    if (isAbort(err)) return { ok: false, reason: 'cancelled' };
    console.warn('[file-workspace] open picker failed:', err);
    notify(
      fileText(
        'Die Dateiauswahl konnte nicht geöffnet werden. Bitte versuchen Sie es erneut oder wählen Sie die Datei aus einem anderen Ordner.',
        'The file picker could not be opened. Please try again or choose the file from a different folder.',
      ),
      'error',
    );
    return { ok: false, reason: 'picker-failed', error: err };
  }

  const hasPermission = await ensureReadWritePermission(handle, true);
  if (!hasPermission) {
    notify(
      fileText(
        'Ohne Schreibzugriff kann riskfant nicht fortlaufend in die Datei speichern. Wählen Sie die Datei erneut und erlauben Sie im Browserdialog das Bearbeiten.',
        'Without write access, riskfant cannot save to the file continuously. Choose the file again and allow editing in the browser dialog.',
      ),
      'warning',
    );
    return { ok: false, reason: 'permission-denied' };
  }

  const linked = relink ? null : await findLinkedWorkspaceProject(handle);
  if (linked) {
    const stored = readSnapshotForMutation(linked.project.id);
    if (stored.ok || stored.retryable) return openAlreadyLinkedWorkspaceFile(linked, handle);
    // The assessment in the browser is damaged, its file holds a state that can be read.
    relink = { projectId: linked.project.id, handle };
  }

  const invalidFile = (reason, error) => {
    if (error) console.warn('[file-workspace] working file could not be read:', error);
    notify(
      PRIVATE_KEY_FAILURE_REASONS.has(reason)
        ? fileText(
            'Der gewählte Private Key passt nicht zu diesem Vault oder ist nicht lesbar. Wählen Sie die zugehörige Private-Key-Datei.',
            'The selected private key does not match this vault or cannot be read. Choose the matching private-key file.',
          )
        : fileText(
            'Diese Datei ist keine Arbeitsdatei von riskfant oder sie ist beschädigt. Wählen Sie eine Arbeitsdatei, die Sie mit dieser Anwendung angelegt haben.',
            'This file is not a riskfant working file or it is damaged. Choose a working file you created with this application.',
          ),
      'error',
    );
    return { ok: false, reason: reason || 'invalid-file', ...(error ? { error } : {}) };
  };

  let file;
  let state;
  let previous = null;
  let parsed;
  try {
    if (relink) previous = await readWorkspaceHandle(relink.projectId);
    state = await readFileState(handle, null);
    file = state.file;
    parsed = await parseAssessmentImportLabFiles(file, privateKeyFile(previous?.privateKey));
  } catch (err) {
    return invalidFile('file-read-failed', err);
  }
  let privateKeyHandle = null;
  if (parsed?.reason === 'private-key-required') {
    try {
      [privateKeyHandle] = await window.showOpenFilePicker({
        multiple: false,
        types: privateKeyPickerTypes(),
        excludeAcceptAllOption: false,
      });
    } catch (err) {
      if (isAbort(err)) return { ok: false, reason: 'cancelled' };
      console.warn('[file-workspace] private key picker failed:', err);
      notify(
        fileText(
          'Die Private-Key-Datei konnte nicht ausgewählt werden. Bitte versuchen Sie es erneut; ohne den passenden Private Key lässt sich das Vault nicht öffnen.',
          'The private-key file could not be selected. Please try again; the vault cannot be opened without its matching private key.',
        ),
        'error',
      );
      return { ok: false, reason: 'private-key-picker-failed', error: err };
    }
    try {
      const privateKeyFile = await privateKeyHandle.getFile();
      parsed = await parseAssessmentImportLabFiles(file, privateKeyFile);
    } catch (err) {
      return invalidFile('private-key-read-failed', err);
    }
  }
  if (!parsed?.ok) return invalidFile(parsed?.reason);

  const desiredName = parsed.payload?.project?.name || stripWorkingFileExtension(file.name);
  let committed;
  try {
    committed = await commitAssessmentPackageImport(parsed.payload, desiredName, {
      keepName: true,
    });
  } catch (err) {
    committed = { ok: false, reason: err?.reason || 'project-create-failed', error: err };
  }
  if (!committed?.ok) {
    console.warn('[file-workspace] working-file import failed:', committed);
    notify(
      fileText(
        'Die Arbeitsdatei konnte nicht als Assessment angelegt werden. Es wurde nichts gespeichert, die Datei ist unverändert. Prüfen Sie den Speicherstatus und versuchen Sie es erneut.',
        'The working file could not be created as an assessment. Nothing was saved and the file is unchanged. Check the storage status and try again.',
      ),
      'error',
      0,
    );
    return { ...(committed || {}), ok: false, reason: committed?.reason || 'import-failed' };
  }

  const encrypted = Boolean(parsed.vault && parsed.privateKey);
  try {
    await rememberHandle(committed.project.id, handle, {
      kind: encrypted ? ENCRYPTED_HANDLE_KIND : HANDLE_KIND,
      privateKey: encrypted ? parsed.privateKey : null,
      privateKeyFileName: encrypted
        ? privateKeyHandle?.name || previous?.privateKeyFileName || ''
        : '',
      state: {
        hash: state.hash,
        content: await storedContentHash(committed.project.id),
        saves: parsed.payload.workingFile?.saves || {},
        ...fileDate(file),
      },
    });
    if (relink) await deleteWorkspaceHandle(relink.projectId);
  } catch (err) {
    console.warn('[file-workspace] working-file link failed, rolling back:', err);
    const rollback = await rollbackWorkspaceFileImport(committed.project.id);
    notify(
      rollback.projectRemoved
        ? fileText(
            'Die Arbeitsdatei konnte nicht mit einem Assessment verknüpft werden. Es wurde kein Assessment angelegt; die Datei ist unverändert.',
            'The working file could not be linked to an assessment. No assessment was created; the file is unchanged.',
          )
        : fileText(
            `Die Arbeitsdatei konnte nicht verknüpft werden, und das dabei angelegte Assessment „${committed.project.name}“ konnte nicht wieder entfernt werden. Bitte löschen Sie es im Portfolio; die Datei ist unverändert.`,
            `The working file could not be linked, and the assessment “${committed.project.name}” created for it could not be removed again. Please delete it in the portfolio; the file is unchanged.`,
          ),
      'error',
      0,
    );
    return {
      ok: false,
      reason: 'handle-link-failed',
      error: err,
      rolledBack: rollback.projectRemoved,
      rollback,
    };
  }

  const opened = await openWorkspaceProjectSafely(committed.project.id);
  if (!opened?.ok) {
    notify(
      fileText(
        `Die Arbeitsdatei ist als Assessment „${committed.project.name}“ verknüpft, konnte aber nicht geöffnet werden. Öffnen Sie es über die Portfolio-Liste.`,
        `The working file is linked as the assessment “${committed.project.name}” but could not be opened. Open it from the portfolio list.`,
      ),
      'error',
      0,
    );
    return {
      ...(opened || {}),
      ok: false,
      reason: opened?.reason || 'open-failed',
      project: committed.project,
    };
  }
  if (relink) {
    notify(
      fileText(
        'Der Stand der Datei ist als eigenes Assessment geöffnet und mit der Datei verknüpft. Ihr bisheriger Stand bleibt ohne Arbeitsdatei im Portfolio.',
        'The state of the file is open as an assessment of its own and linked to the file. Your previous state stays in the portfolio without a working file.',
      ),
      'success',
      0,
    );
    return { ok: true, project: committed.project };
  }
  notify(
    encrypted
      ? fileText(
          'Verschlüsselte Arbeitsdatei geöffnet · fortlaufendes Speichern aktiv',
          'Encrypted working file opened · continuous saving active',
        )
      : fileText(
          'Arbeitsdatei geöffnet · fortlaufendes Speichern aktiv',
          'Working file opened · continuous saving active',
        ),
    'success',
  );
  return { ok: true, project: committed.project };
}

export async function openWorkspaceFileFromPicker(options = {}) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }
  if (options?.skipGuide === true) {
    return openWorkspaceFileNow();
  }
  return showWorkspaceGuideDialog({
    mode: 'open',
    project: null,
    onProceed: () => openWorkspaceFileNow(),
  });
}

/** Open the state another browser left in the linked file as an assessment that takes over the link. */
export function openChangedWorkspaceFile(projectId, handle) {
  return openWorkspaceFileNow({ relink: { projectId, handle } });
}

async function saveProjectAsWorkspaceFileNow(projectId) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }
  const project = getProject(projectId);
  if (!project) return { ok: false, reason: 'unknown-project' };
  const possible = await checkWorkingFile(projectId);
  if (!possible.ok) {
    workspaceOpenDeps.toast(workspaceWriteFailureText(possible), 'error', 0);
    return possible;
  }

  let handle;
  try {
    handle = await window.showSaveFilePicker({
      suggestedName: workspaceFileName(project.name),
      types: pickerTypes(),
      excludeAcceptAllOption: false,
    });
  } catch (err) {
    if (isAbort(err)) return { ok: false, reason: 'cancelled' };
    console.warn('[file-workspace] save picker failed:', err);
    workspaceOpenDeps.toast(
      fileText(
        'Der gewählte Speicherort kann nicht verwendet werden. Wählen Sie bitte einen anderen Ordner, zum Beispiel in Ihren Dokumenten.',
        'The chosen location cannot be used. Please choose a different folder, for example in your documents.',
      ),
      'error',
    );
    return { ok: false, reason: 'picker-failed', error: err };
  }

  const hasPermission = await ensureReadWritePermission(handle, true);
  if (!hasPermission) {
    workspaceOpenDeps.toast(
      fileText(
        'Ohne Schreibzugriff kann die Arbeitsdatei nicht angelegt werden. Versuchen Sie es erneut und erlauben Sie im Browserdialog das Bearbeiten.',
        'The working file cannot be created without write access. Try again and allow editing in the browser dialog.',
      ),
      'warning',
    );
    return { ok: false, reason: 'permission-denied' };
  }

  // Link the handle only after the first write succeeded: a failed write must
  // not leave the project pointing at a file that holds no assessment.
  const res = await writePackageToHandle(
    projectId,
    handle,
    { kind: HANDLE_KIND },
    { replace: true },
  );
  if (!res.ok) {
    workspaceOpenDeps.toast(workspaceWriteFailureText(res), 'error', 0);
    return res;
  }
  try {
    await rememberHandle(projectId, handle, { state: res.state });
  } catch (err) {
    console.warn('[file-workspace] working-file link failed after write:', err);
    const failed = {
      ok: false,
      reason: 'project-meta-write-failed',
      fileWritten: true,
      filename: res.filename || handle.name || '',
      error: err,
    };
    workspaceOpenDeps.toast(workspaceWriteFailureText(failed), 'error', 0);
    return failed;
  }
  const savedName = handle.name || res.filename || '';
  workspaceOpenDeps.toast(
    fileText(
      `Arbeitsdatei „${savedName}“ gespeichert. Änderungen werden ab jetzt automatisch in diese Datei geschrieben.`,
      `Working file “${savedName}” saved. Changes are now written to this file automatically.`,
    ),
    'success',
  );
  workspaceOpenDeps.renderPortfolio();
  await workspaceOpenDeps.refreshStatus();
  return res;
}

export async function saveProjectAsWorkspaceFile(projectId, options = {}) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }
  const project = getProject(projectId);
  if (!project) return { ok: false, reason: 'unknown-project' };
  if (options?.skipGuide === true) {
    return saveProjectAsWorkspaceFileNow(projectId);
  }
  return showWorkspaceGuideDialog({
    mode: 'save',
    project,
    onProceed: () => saveProjectAsWorkspaceFileNow(projectId),
  });
}

function createEncryptedWorkspaceFromHandles(projectId, vaultHandle, ...rest) {
  return inTurn(projectId, vaultHandle, () =>
    createEncryptedWorkspaceNow(projectId, vaultHandle, ...rest),
  );
}

async function createEncryptedWorkspaceNow(
  projectId,
  vaultHandle,
  privateKeyHandle,
  options = {},
) {
  const onProgress = typeof options?.onProgress === 'function' ? options.onProgress : null;
  const progress = (id, status) => {
    if (!onProgress) return;
    try {
      onProgress({ id, status });
    } catch (_err) {
      /* progress UI is best-effort */
    }
  };

  if (!vaultHandle || !privateKeyHandle) {
    return { ok: false, reason: 'missing-file-handle' };
  }

  const vaultPermission = await ensureReadWritePermission(vaultHandle, true);
  const keyPermission = await ensureReadWritePermission(privateKeyHandle, true);
  if (!vaultPermission || !keyPermission) {
    progress('snapshot', 'error');
    // The "Try writing again" button exists only in the guided wizard (which
    // passes onProgress); the direct path asks for a plain retry.
    workspaceOpenDeps.toast(
      onProgress
        ? fileText(
            'Ohne Schreibzugriff auf Vault und Private Key kann nichts geschrieben werden. Klicken Sie auf „Erneut schreiben“ und erlauben Sie im Browserdialog das Bearbeiten.',
            'Nothing can be written without write access to the vault and private key. Click “Try writing again” and allow editing in the browser dialog.',
          )
        : fileText(
            'Ohne Schreibzugriff auf Vault und Private Key kann nichts geschrieben werden. Versuchen Sie es erneut und erlauben Sie im Browserdialog das Bearbeiten.',
            'Nothing can be written without write access to the vault and private key. Try again and allow editing in the browser dialog.',
          ),
      'warning',
    );
    return { ok: false, reason: 'permission-denied' };
  }

  progress('snapshot', 'progress');
  const flushed = await flushWorkspaceAssessmentState(projectId, 'encrypted-workspace-create');
  if (!flushed.ok) {
    progress('snapshot', 'error');
    const failed = { ...flushed, flushFailed: true };
    workspaceOpenDeps.toast(workspaceWriteFailureText(failed, { encrypted: true }), 'error', 0);
    return failed;
  }
  progress('snapshot', 'done');

  progress('crypto', 'progress');
  const state = nextFileState(null, await storedContentHash(projectId));
  const built = await buildEncryptedAssessmentVault(projectId, {
    workingFile: { saves: state.saves },
  });
  const vaultFile = built.ok ? packageFileText(built.vault) : built;
  if (!vaultFile.ok) {
    progress('crypto', 'error');
    workspaceOpenDeps.toast(workspaceWriteFailureText(vaultFile, { encrypted: true }), 'error', 0);
    return vaultFile;
  }
  progress('crypto', 'done');

  let activeProgressId = 'privateKey';
  try {
    activeProgressId = 'privateKey';
    progress('privateKey', 'progress');
    await writeTextToWritableHandle(privateKeyHandle, JSON.stringify(built.privateKey, null, 2));
    progress('privateKey', 'done');
    activeProgressId = 'vault';
    progress('vault', 'progress');
    await writeTextToWritableHandle(vaultHandle, vaultFile.text);
    const verified = await verifyEncryptedWorkspaceFiles(vaultHandle, privateKeyHandle, built);
    if (!verified.ok) {
      progress('vault', 'error');
      workspaceOpenDeps.toast(
        fileText(
          'Vault oder Private Key konnten nach dem Schreiben nicht vollständig geprüft werden, deshalb wurden sie nicht mit dem Assessment verknüpft. Versuchen Sie es mit einem anderen Speicherort erneut, zum Beispiel einem lokalen Ordner statt eines Netzlaufwerks.',
          'The vault or private key could not be checked completely after writing, so they were not linked to the assessment. Try again with a different location, for example a local folder instead of a network drive.',
        ),
        'error',
        0,
      );
      return {
        ...verified,
        ok: false,
        filesWritten: true,
        filename: vaultHandle.name || built.filenames?.vault || '',
        privateKeyFileName: privateKeyHandle.name || built.filenames?.privateKey || '',
      };
    }
    progress('vault', 'done');
    activeProgressId = 'autosave';
    progress('autosave', 'progress');
    await rememberHandle(projectId, vaultHandle, {
      kind: ENCRYPTED_HANDLE_KIND,
      privateKey: built.privateKey,
      privateKeyFileName: privateKeyHandle.name || built.filenames?.privateKey || '',
      state: { ...state, hash: workingFileStamp(built.vault).hash, ...fileDate(verified.file) },
    });
  } catch (err) {
    progress(activeProgressId, 'error');
    console.warn('[file-workspace] encrypted working file write failed:', err);
    workspaceOpenDeps.toast(
      fileText(
        'Die verschlüsselte Arbeitsdatei konnte nicht geschrieben werden. Ihr Stand im Browser ist unverändert. Versuchen Sie es erneut oder wählen Sie andere Speicherorte.',
        'The encrypted working file could not be written. Your state in the browser is unchanged. Try again or choose other locations.',
      ),
      'error',
      0,
    );
    return { ok: false, reason: 'write-failed', error: err };
  }

  const savedAt = nowIso();
  let updated = updateProject(projectId, {
    workspaceFileName: vaultHandle.name || built.filenames?.vault || '',
    workspaceLastSavedAt: savedAt,
    workspaceMode: ENCRYPTED_HANDLE_KIND,
    workspaceProtection: 'encrypted-vault',
  });
  // The metadata commit is confirmed asynchronously.
  if (typeof updated?.then === 'function') updated = await updated;
  if (!updated) {
    progress('autosave', 'error');
    workspaceOpenDeps.toast(
      fileText(
        'Vault und Private Key wurden geschrieben, aber die Verknüpfung konnte nicht sicher im Assessment gespeichert werden. Die Dateien bleiben erhalten. Prüfen Sie den lokalen Speicher und verknüpfen Sie die Arbeitsdatei anschließend erneut.',
        'The vault and private key were written, but the link could not be stored safely in the assessment. The files remain available. Check local storage and link the working file again.',
      ),
      'error',
      0,
    );
    return {
      ok: false,
      reason: 'project-meta-write-failed',
      filesWritten: true,
      filename: vaultHandle.name || built.filenames?.vault || '',
      privateKeyFileName: privateKeyHandle.name || built.filenames?.privateKey || '',
    };
  }
  progress('autosave', 'done');
  workspaceOpenDeps.toast(
    fileText(
      'Vault geschrieben · Private Key geschrieben · fortlaufendes Speichern aktiv',
      'Vault written · private key written · continuous saving active',
    ),
    'success',
  );
  workspaceOpenDeps.renderPortfolio();
  await workspaceOpenDeps.refreshStatus();
  return {
    ok: true,
    savedAt,
    filename: vaultHandle.name || built.filenames?.vault || '',
    privateKeyFileName: privateKeyHandle.name || built.filenames?.privateKey || '',
    encrypted: true,
  };
}

async function saveProjectAsEncryptedWorkspaceFileNow(projectId) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }
  if (!cryptoSupported()) {
    workspaceOpenDeps.toast(
      fileText(
        'Verschlüsselte Arbeitsdateien sind hier nicht verfügbar, weil der Browser keine Verschlüsselung bereitstellt (zum Beispiel bei einer Verbindung ohne https). Öffnen Sie die Anwendung als lokale Datei, über https oder in Chrome oder Edge, oder legen Sie eine unverschlüsselte Arbeitsdatei an.',
        'Encrypted working files are not available here because the browser does not provide encryption (for example on a connection without https). Open the application as a local file, over https or in Chrome or Edge, or create an unencrypted working file.',
      ),
      'warning',
      0,
    );
    return { ok: false, reason: 'webcrypto-unavailable' };
  }
  const project = getProject(projectId);
  if (!project) return { ok: false, reason: 'unknown-project' };
  const possible = await checkWorkingFile(projectId, { encrypted: true });
  if (!possible.ok) {
    workspaceOpenDeps.toast(workspaceWriteFailureText(possible, { encrypted: true }), 'error', 0);
    return possible;
  }

  let vaultHandle;
  let privateKeyHandle;
  try {
    vaultHandle = await window.showSaveFilePicker({
      suggestedName: encryptedWorkspaceFileName(project.name),
      types: vaultPickerTypes(),
      excludeAcceptAllOption: false,
    });
    privateKeyHandle = await window.showSaveFilePicker({
      suggestedName: encryptedPrivateKeyFileName(project.name),
      types: privateKeyPickerTypes(),
      excludeAcceptAllOption: false,
    });
  } catch (err) {
    if (isAbort(err)) return { ok: false, reason: 'cancelled' };
    console.warn('[file-workspace] encrypted save picker failed:', err);
    workspaceOpenDeps.toast(
      fileText(
        'Der Speicherort für Vault oder Private Key kann nicht verwendet werden. Wählen Sie bitte andere Ordner.',
        'The location for the vault or private key cannot be used. Please choose other folders.',
      ),
      'error',
    );
    return { ok: false, reason: 'picker-failed', error: err };
  }

  return createEncryptedWorkspaceFromHandles(projectId, vaultHandle, privateKeyHandle);
}

export async function saveProjectAsEncryptedWorkspaceFile(projectId, options = {}) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }
  const project = getProject(projectId);
  if (!project) return { ok: false, reason: 'unknown-project' };
  if (options?.skipGuide === true) {
    return saveProjectAsEncryptedWorkspaceFileNow(projectId);
  }
  return showEncryptedWorkspaceCreateDialog({ project });
}

export async function createProjectAsWorkspaceFile(name, options = {}) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }

  const creation = await createWorkspaceProjectAtomically(name);
  if (!creation?.ok || !creation.project) return reportWorkspaceCreationFailure(creation);
  const project = creation.project;
  const shouldSkipGuide = options?.skipGuide === true;
  let res = null;

  try {
    res = shouldSkipGuide
      ? await saveProjectAsWorkspaceFileNow(project.id)
      : await saveProjectAsWorkspaceFile(project.id);
  } catch (err) {
    res = { ok: false, reason: 'create-workspace-file-failed', error: err };
  }

  if (!res?.ok) {
    let rolledBack = deleteProject(project.id);
    if (typeof rolledBack?.then === 'function') rolledBack = await rolledBack;
    try {
      await deleteWorkspaceHandle(project.id);
    } catch (err) {
      console.warn('[file-workspace] rollback handle cleanup failed:', err);
    }
    workspaceOpenDeps.renderPortfolio();
    if (!rolledBack?.ok) {
      workspaceOpenDeps.toast(
        fileText(
          `Die Arbeitsdatei wurde nicht angelegt. Das Assessment „${project.name || 'Assessment'}“ konnte jedoch nicht automatisch entfernt werden und bleibt zur sicheren Prüfung in der Übersicht erhalten.`,
          `The working file was not created. However, the assessment “${project.name || 'Assessment'}” could not be removed automatically and remains in the overview for safe review.`,
        ),
        'error',
        0,
      );
      return {
        ...res,
        ok: false,
        reason: 'project-rollback-failed',
        cause: res?.reason || '',
        rollback: rolledBack,
        project,
      };
    }
    return { ...res, project: null };
  }

  const opened = await workspaceOpenDeps.openProject(project.id);
  return opened?.ok
    ? { ...res, project }
    : { ...(opened || { ok: false, reason: 'open-failed' }), project };
}

export async function createProjectAsEncryptedWorkspaceFile(name, options = {}) {
  if (!supported()) {
    workspaceOpenDeps.showUnsupported();
    return { ok: false, reason: 'unsupported' };
  }
  if (!cryptoSupported()) {
    workspaceOpenDeps.toast(
      fileText(
        'Verschlüsselte Arbeitsdateien sind hier nicht verfügbar, weil der Browser keine Verschlüsselung bereitstellt (zum Beispiel bei einer Verbindung ohne https). Öffnen Sie die Anwendung als lokale Datei, über https oder in Chrome oder Edge, oder legen Sie eine unverschlüsselte Arbeitsdatei an.',
        'Encrypted working files are not available here because the browser does not provide encryption (for example on a connection without https). Open the application as a local file, over https or in Chrome or Edge, or create an unencrypted working file.',
      ),
      'warning',
      0,
    );
    return { ok: false, reason: 'webcrypto-unavailable' };
  }

  const creation = await createWorkspaceProjectAtomically(name);
  if (!creation?.ok || !creation.project) return reportWorkspaceCreationFailure(creation);
  const project = creation.project;
  const shouldSkipGuide = options?.skipGuide === true;
  let res = null;

  try {
    res = shouldSkipGuide
      ? await saveProjectAsEncryptedWorkspaceFileNow(project.id)
      : await saveProjectAsEncryptedWorkspaceFile(project.id);
  } catch (err) {
    res = { ok: false, reason: 'create-encrypted-workspace-file-failed', error: err };
  }

  if (!res?.ok) {
    let rolledBack = deleteProject(project.id);
    if (typeof rolledBack?.then === 'function') rolledBack = await rolledBack;
    try {
      await deleteWorkspaceHandle(project.id);
    } catch (err) {
      console.warn('[file-workspace] encrypted rollback handle cleanup failed:', err);
    }
    workspaceOpenDeps.renderPortfolio();
    if (!rolledBack?.ok) {
      workspaceOpenDeps.toast(
        fileText(
          `Die verschlüsselte Arbeitsdatei wurde nicht angelegt. Das Assessment „${project.name || 'Assessment'}“ konnte jedoch nicht automatisch entfernt werden und bleibt zur sicheren Prüfung in der Übersicht erhalten.`,
          `The encrypted working file was not created. However, the assessment “${project.name || 'Assessment'}” could not be removed automatically and remains in the overview for safe review.`,
        ),
        'error',
        0,
      );
      return {
        ...res,
        ok: false,
        reason: 'project-rollback-failed',
        cause: res?.reason || '',
        rollback: rolledBack,
        project,
      };
    }
    return { ...res, project: null };
  }

  const opened = await workspaceOpenDeps.openProject(project.id);
  return opened?.ok
    ? { ...res, project }
    : { ...(opened || { ok: false, reason: 'open-failed' }), project };
}

export function initFileWorkspace() {
  if (initialized) return;
  initialized = true;
  if (!supported()) return;
  installAutosaveGuard();
  refreshActiveStatus();
  window.addEventListener('hashchange', () => {
    refreshActiveStatus();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
      flushWorkspaceWrite({ requestPermission: false, reason: 'visibility-hidden' });
    }
  });
}

export const __FILE_WORKSPACE_INTERNALS__ = Object.freeze({
  DB_NAME,
  STORE_NAME,
  HANDLE_KIND,
  ENCRYPTED_HANDLE_KIND,
  supported,
  cryptoSupported,
  workspaceFileName,
  encryptedWorkspaceFileName,
  verifyWrittenPayload,
  verifyEncryptedWorkspaceReadback,
  verifyEncryptedWorkspaceFiles,
  openWorkspaceFileNow,
  setWorkspaceOpenDepsForTests,
});
