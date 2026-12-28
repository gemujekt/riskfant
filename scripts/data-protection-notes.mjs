#!/usr/bin/env node
// Writes docs/DATA-PROTECTION-NOTES.md, the data protection and storage notes of riskfant, from what the
// built application really does. It opens dist/index.html in headless Chromium (Playwright), uses it
// (system name, every main view, reload), records every browser storage entry and every network
// request, deletes the local data through the application's own "Data inventory" dialog and records
// what is left. The notes are then rendered from that observation and the catalogue below.
//
// The run fails when the application stores an entry the catalogue does not describe, when a catalogue
// entry names a key that no longer occurs in src/, when the application sends any network request or
// sets a cookie, or when the deletion leaves riskfant data behind.
//
// Usage: node scripts/data-protection-notes.mjs [--check] [path-to-index.html]
//   --check  compares with the committed file instead of writing it (exit 1 on a difference)
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/DATA-PROTECTION-NOTES.md');
const CHECK = process.argv.includes('--check');
const APP = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(ROOT, 'dist/index.html'));
const PARTITION_PREFIX = /^__riskfant_storage_partition_v1:partition-riskfant:/;
// Entered as the system name; after deleting, it must not occur anywhere in browser storage.
const MARKER = 'Beispielsystem 7c1f';

// ── Catalogue ────────────────────────────────────────────────────────────────────────────────────
// One entry per kind of stored data. `match` is tested against the logical name (localStorage and
// sessionStorage keys without the partition prefix, IndexedDB database names). `source` is a string
// that must occur in src/, so an entry cannot outlive the code that writes it. `always: true` marks
// entries of every use that are gone again when the storage is read. `kept: true` marks
// entries that deliberately survive "delete local data" (preferences shared by the origin).
const CATALOGUE = [
  {
    area: 'indexeddb',
    match: /^riskfant-assessments:partition-riskfant$/,
    name: 'riskfant-assessments',
    source: "'riskfant-assessments'",
    de: 'Ihre Assessments: Systemangaben, Bewertungen, Maßnahmen, Entscheidungen, Nachweise, Freigaben und Überprüfungen mit den eingetragenen Namen, EU-KI-VO- und DSGVO-Antworten, eigene Bedrohungen, ein eigener Katalog, das zugewiesene Portfolio-Profil mit seinen Maßnahmen und gespeicherte Versionen. Tabellen: heads (aktueller Stand je Assessment), revisions (gespeicherte Stände), operations (laufende Schreibvorgänge), meta (Verwaltungsangaben des Speichers), migration-staging (Zwischenablage, solange der Speicher beim ersten Start angelegt wird).',
    en: 'Your assessments: system details, ratings, measures, decisions, evidence, releases and reviews with the names entered, EU AI Act and GDPR answers, custom threats, a catalogue of your own, the assigned portfolio profile with its measures and saved versions. Tables: heads (current state per assessment), revisions (saved states), operations (pending writes), meta (storage administration), migration-staging (staging area while the storage is set up on first start).',
  },
  {
    area: 'indexeddb',
    match: /^riskfant_assessment_file_workspace_v1:partition-riskfant$/,
    name: 'riskfant_assessment_file_workspace_v1',
    source: 'riskfant_assessment_file_workspace_v1',
    de: 'Verweise auf Arbeitsdateien, die Sie selbst mit riskfant verknüpft haben (Dateizugriff des Browsers), mit dem Dateinamen und Prüfsummen des zuletzt abgeglichenen Stands. Bei einer verschlüsselten Arbeitsdatei liegt hier auch der private Schlüssel, damit riskfant laufend in die Datei schreiben kann. Enthält keine Inhalte der Dateien.',
    en: 'References to working files you linked to riskfant yourself (file access of the browser), with the file name and checksums of the state last matched with the file. For an encrypted working file it also holds the private key, so that riskfant can keep writing to the file. Holds no file content.',
  },
  {
    area: 'local',
    match: /^riskfant_assessment_storage_authority_v1$/,
    name: 'riskfant_assessment_storage_authority_v1',
    source: 'riskfant_assessment_storage_authority_v1',
    de: 'Kennzeichen, dass die Assessments in der IndexedDB liegen, mit Prüfsummen des Speicherstands. Keine Inhalte.',
    en: 'Marker that the assessments live in IndexedDB, with checksums of the storage state. No content.',
  },
  {
    area: 'local',
    match: /^riskfant_backup_reminder_v1$/,
    name: 'riskfant_backup_reminder_v1',
    source: 'riskfant_backup_reminder_v1',
    de: 'Zustand der Sicherungserinnerung: Zeitpunkt der letzten Sicherung, der letzten Erinnerung und noch nicht gesicherter Änderungen.',
    en: 'State of the backup reminder: time of the last backup, of the last reminder and of changes not yet backed up.',
  },
  {
    area: 'local',
    match: /^riskfant_assessment_(?:emergency_journal(?:_quarantine)?|unsaved_marker|quarantine)_v1$/,
    name: 'riskfant_assessment_emergency_journal_v1',
    related: true,
    source: 'riskfant_assessment_emergency_journal_v1',
    de: 'Notfallkopie noch nicht gespeicherter Eingaben, damit nach einem Absturz oder Neuladen nichts verloren geht. Wird nach dem Speichern geleert.',
    en: 'Emergency copy of input not yet saved, so nothing is lost after a crash or reload. Emptied once saved.',
  },
  {
    area: 'local',
    match: /^riskfant_assessment_start_attempt_v1$/,
    name: 'riskfant_assessment_start_attempt_v1',
    source: 'riskfant_assessment_start_attempt_v1',
    always: true,
    de: 'Merker während des Starts: Kennung des Assessments, das geöffnet wird, und Zahl der abgebrochenen Starts. Nach zwei abgebrochenen Starts bleibt dieses Assessment geschlossen, damit die übrigen erreichbar sind. Wird nach dem Start entfernt. Keine Inhalte.',
    en: 'Note during the start: id of the assessment that is being opened and number of aborted starts. After two aborted starts this assessment stays closed, so that the others can be reached. Removed after the start. No content.',
  },
  {
    area: 'local',
    match: /^__rkf_single_writer_(?:lease|epoch|signal|candidate)_v1__/,
    name: '__rkf_single_writer_lease_v1__',
    related: true,
    source: '__rkf_single_writer_lease_v1__',
    de: 'Sperre, damit nur ein Tab gleichzeitig schreibt: zufällige Tab-Kennung und Zeitstempel. Keine Inhalte.',
    en: 'Lock so that only one tab writes at a time: random tab id and time stamp. No content.',
  },
  {
    area: 'session',
    match: /^riskfant_assessment_writer_handoff_v1/,
    name: 'riskfant_assessment_writer_handoff_v1',
    source: 'riskfant_assessment_writer_handoff_v1',
    always: true,
    de: 'Kennung für die Übergabe der Bearbeitung beim Neuladen: zufällige Kennung, laufende Nummer und Zeitstempel. Entsteht beim Verlassen der Seite und wird beim nächsten Start in diesem Tab entfernt. Keine Inhalte.',
    en: 'Identifier for handing over editing on reload: random id, sequence number and time stamp. Written when the page is left and removed at the next start in this tab. No content.',
  },
  {
    area: 'session',
    match: /^__rkf_single_writer_takeover_v1__/,
    name: '__rkf_single_writer_takeover_v1__',
    source: '__rkf_single_writer_takeover_v1__',
    de: 'Merker, dass dieser Tab die Bearbeitung von einem anderen Tab übernimmt. Endet mit dem Tab.',
    en: 'Note that this tab takes over editing from another tab. Ends with the tab.',
  },
  {
    area: 'session',
    match: /^ui-v2:/,
    name: 'ui-v2:*',
    source: 'ui-v2:',
    de: 'Zuletzt geöffnete Ansicht, gewähltes Farbschema (hell oder dunkel) und Kurzangaben zum geöffneten Assessment für diesen Tab. Während einer Korrektur im EU-KI-VO-Check die Antworten dazu, nach dem Einlesen einer Statusdatei der vorherige Stand dieses Checks. Endet mit dem Tab, Antworten und Stand auch mit dem Löschen des Assessments.',
    en: 'Last opened view, chosen colour scheme (light or dark) and short details of the open assessment for this tab. While an answer of the EU AI Act Check is being corrected, the answers concerned; after a status file was read, the previous state of that check. Ends with the tab; answers and state also end when the assessment is deleted.',
  },
  {
    area: 'local',
    match: /^__rkf_storage_test__$/,
    name: '__rkf_storage_test__',
    source: '__rkf_storage_test__',
    always: true,
    de: 'Kurzer Test beim Start, ob der Browser speichern kann. Wird sofort wieder entfernt.',
    en: 'Short test at the start of whether the browser can store data. Removed right away.',
  },
  {
    area: 'local',
    match: /^__riskfant_budget_probe__$/,
    name: '__riskfant_budget_probe__',
    source: '__riskfant_budget_probe__',
    de: 'Kurzer Test, wie viel Speicher der Browser erlaubt. Wird sofort wieder entfernt.',
    en: 'Short test of how much storage the browser allows. Removed right away.',
  },
  {
    area: 'local',
    match: /^riskfant_language$/,
    name: 'riskfant_language',
    source: "'riskfant_language'",
    kept: true,
    de: 'Gewählte Sprache der Oberfläche.',
    en: 'Chosen interface language.',
  },
];

// ── Observation ──────────────────────────────────────────────────────────────────────────────────
async function snapshot(page) {
  return page.evaluate(async () => {
    const dbs = [];
    for (const d of await indexedDB.databases()) {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(d.name);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const stores = [...db.objectStoreNames];
      let rows = 0;
      for (const s of stores) {
        rows += await new Promise((resolve) => {
          const req = db.transaction(s, 'readonly').objectStore(s).count();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(0);
        });
      }
      const detail = {};
      for (const s of stores) {
        detail[s] = await new Promise((resolve) => {
          const req = db.transaction(s, 'readonly').objectStore(s).getAll();
          req.onsuccess = () => resolve(JSON.stringify(req.result));
          req.onerror = () => resolve([]);
        });
      }
      db.close();
      dbs.push({ name: d.name, stores, rows, detail });
    }
    const values = [
      ...Object.keys(localStorage).map((k) => localStorage.getItem(k)),
      ...Object.keys(sessionStorage).map((k) => sessionStorage.getItem(k)),
      ...dbs.flatMap((d) => Object.values(d.detail)),
    ].join('\n');
    for (const d of dbs) delete d.detail;
    return {
      values,
      local: Object.keys(localStorage).sort(),
      session: Object.keys(sessionStorage).sort(),
      indexeddb: dbs.sort((a, b) => a.name.localeCompare(b.name)),
      cookie: document.cookie,
      caches: 'caches' in self ? await caches.keys() : [],
    };
  });
}

const logical = (key) => key.replace(PARTITION_PREFIX, '');

async function observe() {
  const browser = await chromium.launch();
  const requests = [];
  const problems = [];
  try {
    const context = await browser.newContext({ locale: 'de-DE', viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('request', (r) => {
      if (!/^(file|data|blob|about):/.test(r.url())) requests.push(r.url());
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.goto(pathToFileURL(APP).href);
    await page.waitForTimeout(2500);
    const go = async (route) => {
      await page.evaluate((r) => (location.hash = '#/' + r), route);
      await page.waitForTimeout(500);
    };
    await go('system');
    await page.locator('main').getByRole('textbox').first().fill(MARKER);
    await page.keyboard.press('Tab');
    for (const route of ['uebersicht', 'risiko/bedrohungen', 'eu-ai-act', 'dsgvo', 'massnahmen', 'export', 'portfolio']) await go(route);
    await page.waitForTimeout(2000);
    // Preferences: theme toggle, then the language menu (choosing the active language saves and reloads).
    await page.locator('[data-theme-toggle]').first().click();
    for (const [button, choice] of [['Sprache', 'English'], ['Language', 'Deutsch']]) {
      await page.locator(`button[title="${button}"]`).first().click();
      await page.locator('[role^="menuitem"]').filter({ hasText: choice }).first().click();
      await page.waitForTimeout(3000);
    }
    const inUse = await snapshot(page);
    if (!inUse.values.includes(MARKER)) problems.push('the assessment was not stored');

    // Delete the local data through the application's own dialog.
    await page.getByRole('button', { name: /^Projekt$/ }).click();
    await page.getByRole('menuitem', { name: /^Datenbestand/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Weiter zur Bestätigung/ }).click();
    const confirm = page.getByRole('dialog').last();
    await confirm.getByRole('checkbox').check();
    await confirm.getByRole('button', { name: /Ja, endgültig löschen/ }).click();
    const done = page.getByRole('dialog', { name: /Daten gelöscht/ });
    await done.waitFor();
    await done.getByRole('button', { name: /neu laden/ }).click();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(2500);
    const afterDelete = await snapshot(page);
    await context.close();
    return { inUse, afterDelete, requests, problems };
  } finally {
    await browser.close();
  }
}

// ── Checks ───────────────────────────────────────────────────────────────────────────────────────
function entriesOf(snap) {
  return [
    ...snap.local.map((k) => ({ area: 'local', key: logical(k) })),
    ...snap.session.map((k) => ({ area: 'session', key: logical(k) })),
    ...snap.indexeddb.map((d) => ({ area: 'indexeddb', key: d.name, rows: d.rows })),
  ];
}

const describe = (entry) => CATALOGUE.find((c) => c.area === entry.area && c.match.test(entry.key));

function check({ inUse, afterDelete, requests, problems }) {
  const out = [...problems];
  for (const e of [...entriesOf(inUse), ...entriesOf(afterDelete)]) {
    if (!describe(e)) out.push(`not described in the catalogue: ${e.area} ${e.key}`);
  }
  const src = execFileSync('git', ['-C', ROOT, 'grep', '-h', '-o', '-F', ...CATALOGUE.flatMap((c) => ['-e', c.source]), '--', 'src'], {
    encoding: 'utf8',
  });
  for (const c of CATALOGUE) if (!src.includes(c.source)) out.push(`catalogue entry without code: ${c.source}`);
  if (requests.length) out.push(`network requests: ${[...new Set(requests)].join(', ')}`);
  if (inUse.cookie || afterDelete.cookie) out.push('a cookie was set');
  if (inUse.caches.length || afterDelete.caches.length) out.push('the Cache Storage was used');
  // After deleting and reloading, no trace of the entered assessment may remain anywhere.
  if (afterDelete.values.includes(MARKER)) out.push('the deleted assessment is still in browser storage');
  // The language preference is set during the run and survives the deletion (settings are kept).
  if (!inUse.local.includes('riskfant_language')) out.push('the language preference was not stored');
  if (!afterDelete.local.includes('riskfant_language')) out.push('the language preference did not survive the deletion');
  return out;
}

// ── Rendering ────────────────────────────────────────────────────────────────────────────────────
const AREA = {
  de: { indexeddb: 'IndexedDB', local: 'localStorage', session: 'sessionStorage (nur dieser Tab)' },
  en: { indexeddb: 'IndexedDB', local: 'localStorage', session: 'sessionStorage (this tab only)' },
};

function table(lang, observed) {
  const seen = new Set(observed.map((e) => describe(e)).filter(Boolean));
  const rows = CATALOGUE.map((c) => {
    const when = c.always || seen.has(c)
      ? lang === 'de' ? 'bei jeder Nutzung' : 'on every use'
      : lang === 'de' ? 'nur bei Bedarf' : 'only when needed';
    const related = c.related ? (lang === 'de' ? ' und verwandte' : ' and related') : '';
    return `| ${AREA[lang][c.area]} | \`${c.name}\`${related} | ${c[lang]} | ${when} |`;
  });
  const head = lang === 'de' ? '| Speicherort | Name | Inhalt | Angelegt |' : '| Storage | Name | Content | Created |';
  return [head, '|---|---|---|---|', ...rows].join('\n');
}

function remaining(lang) {
  return lang === 'de'
    ? 'Danach findet sich keine Spur des gelöschten Assessments mehr im Speicher des Browsers; beim Neuladen beginnt riskfant mit einem leeren Arbeitsstand. Die gewählte Sprache bleibt erhalten, außer Sie wählen beim Löschen „Einstellungen (Sprache, Theme) ebenfalls löschen“.'
    : 'Afterwards no trace of the deleted assessment remains in the storage of the browser; on reload riskfant starts with an empty working state. The chosen language is kept unless you select “Also delete settings (language, theme)” when deleting.';
}

function render(obs) {
  const observed = [...entriesOf(obs.inUse)];
  return `<!-- Generated by scripts/data-protection-notes.mjs from the built application. Do not edit by hand: change the catalogue in the script and run npm run docs:data-protection. -->

# Data protection and storage notes

The [German version](#deutsch) follows the English one.

## English

**In short:** riskfant is a single HTML file that runs entirely in your browser. There is no server, no account, no cookie and no telemetry. Your input stays in the storage of your browser on your device and leaves it only when you export a file yourself.

### What riskfant stores in the browser

Browsers separate storage by origin, not by file. Every page of the same origin can read this storage. Every localStorage entry and every database of riskfant carries the id \`partition-riskfant\` in its name, so that it does not coincide with an entry of the same name of another application; the only exceptions are the chosen language and the short test values.

The two online copies (https://www.riskfant.com/riskfant/ and https://gemujekt.github.io/riskfant/) and a downloaded file each have their own storage. Assessments are not carried over between them automatically; use a project file for that.

${table('en', observed)}

### No transfer

- The Content Security Policy of the file allows no connection to other addresses; forms cannot submit anything.
- While these notes were generated, the application made no network request at all, set no cookie and used neither Cache Storage nor a service worker.
- Reports, exports and backups are created in the browser and are downloaded as a file only when you click.
- An encrypted assessment package and an encrypted working file show the name of the assessment, the scope, the time of the export and a checksum of the content even without the key. The name is also part of the suggested file name.
- A working file holds a random identifier for every browser that has written it and the number of its writes, so that riskfant recognizes a newer state. It names neither a person nor a device.
- The developer tools (command line, GitHub Action, MCP server) work locally with the bundled catalogue and send no data.

### Deleting

Under **Project, Data inventory** riskfant lists all stored data and deletes it after an explicit confirmation, including the backups in the browser. ${remaining('en')} Downloaded files are outside the browser and are not affected. Alternatively, delete the site data of the origin in the settings of your browser.

## Deutsch

**Kurz gesagt:** riskfant ist eine einzelne HTML-Datei, die vollständig in Ihrem Browser läuft. Es gibt keinen Server, kein Konto, keine Cookies und keine Telemetrie. Ihre Eingaben bleiben im Speicher Ihres Browsers auf Ihrem Gerät und verlassen ihn nur, wenn Sie selbst eine Datei exportieren.

### Was riskfant im Browser speichert

Browser trennen Speicher nach Herkunft (Origin), nicht nach Datei. Jede Seite derselben Herkunft kann diesen Speicher lesen. Alle Einträge in localStorage und alle Datenbanken von riskfant tragen die Kennung \`partition-riskfant\` im Namen, damit sie nicht mit gleichnamigen Einträgen anderer Anwendungen zusammenfallen; ausgenommen sind nur die gewählte Sprache und die kurzen Testwerte.

Die beiden Online-Fassungen (https://www.riskfant.com/riskfant/ und https://gemujekt.github.io/riskfant/) und eine heruntergeladene Datei haben jeweils ihren eigenen Speicher. Bewertungen werden zwischen ihnen nicht automatisch übernommen; dafür gibt es die Projektdatei.

${table('de', observed)}

### Keine Übertragung

- Die Inhaltsrichtlinie (Content Security Policy) der Datei erlaubt keine Verbindungen zu anderen Adressen; Formulare können nichts absenden.
- Bei der Erzeugung dieser Hinweise hat die Anwendung keine einzige Netzwerkanfrage gestellt, kein Cookie gesetzt und weder Cache Storage noch Service Worker genutzt.
- Berichte, Exporte und Sicherungen entstehen im Browser und werden nur auf Ihren Klick als Datei heruntergeladen.
- Ein verschlüsseltes Assessment-Paket und eine verschlüsselte Arbeitsdatei zeigen auch ohne Schlüssel den Namen des Assessments, den Umfang, den Zeitpunkt des Exports und eine Prüfsumme des Inhalts. Der Name steht auch im vorgeschlagenen Dateinamen.
- Eine Arbeitsdatei enthält für jeden Browser, der in sie geschrieben hat, eine zufällige Kennung und die Zahl seiner Schreibvorgänge, damit riskfant einen neueren Stand erkennt. Sie nennt weder eine Person noch ein Gerät.
- Die Entwicklerwerkzeuge (Kommandozeile, GitHub Action, MCP-Server) arbeiten lokal mit dem mitgelieferten Katalog und senden keine Daten.

### Löschen

Unter **Projekt, Datenbestand** zeigt riskfant alle gespeicherten Daten und löscht sie nach einer ausdrücklichen Bestätigung, einschließlich der Sicherungen im Browser. ${remaining('de')} Heruntergeladene Dateien liegen außerhalb des Browsers und bleiben davon unberührt. Alternativ löschen Sie die Websitedaten der Herkunft in den Einstellungen Ihres Browsers.
`;
}

if (!fs.existsSync(APP)) {
  console.error(`missing ${path.relative(ROOT, APP)}: run npm run build first`);
  process.exit(1);
}
const obs = await observe();
const problems = check(obs);
if (problems.length) {
  console.error('FAIL data protection notes\n  ' + problems.join('\n  '));
  process.exit(1);
}
const text = render(obs);
if (CHECK) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (current !== text) {
    console.error(`${path.relative(ROOT, OUT)} is out of date: run npm run docs:data-protection`);
    process.exit(1);
  }
  console.log(`ok ${path.relative(ROOT, OUT)} matches the application`);
} else {
  fs.writeFileSync(OUT, text);
  console.log(`wrote ${path.relative(ROOT, OUT)}`);
}
