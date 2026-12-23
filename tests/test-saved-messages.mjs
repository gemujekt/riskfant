// A message that claims a stored change ("created", "restored", "imported", …) appears only once the
// change is stored: such a toast carries `saved: true` (shell/services.js) or is listed here with the
// reason why it does not need it. A new message of this kind fails until it is one of the two.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as espree from 'espree';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLAIM =
  /angelegt|wiederhergestellt|übernommen|gelöscht|zugewiesen|zurückgesetzt|importiert|gespeichert|entfernt|geladen|ersetzt|abgeschlossen|erstellt|umbenannt|dupliziert|gestartet|ergänzt|geöffnet|doneToast/i;

const INPUT = 'ordinary input, saved automatically; the storage warning reports a failure';
const DOWNLOAD = 'reports a file for download, not a stored change';
const OWN = 'shown after its own store has confirmed (result.ok)';
const NOTE = 'a note, nothing was changed';
/** i18n key, or the source text of the message where it is computed: reason. */
const EXCEPTIONS = {
  // Inputs in a form or at a threat
  'v2.dsgvo.question.resetToast': INPUT,
  'toast.threatResidualCopied': INPUT,
  'toast.mitigationRemoved': INPUT,
  'measures.plannedRemove.toastKeptDifferentStatus': INPUT,
  'measures.plannedRemove.toastRejectedAndRemoved': INPUT,
  'toast.mergedThreatRemoved,toast.mergedThreatAdopted': INPUT,
  msgOne: INPUT, // planned measures at a threat
  msg: INPUT, // bulk decision, field of a measure, state of a proposal, message of the shared modules
  // Files
  'gdpr.exp.pdfCreating': DOWNLOAD,
  'export.mapping.toast.exported': DOWNLOAD,
  'v2.shell.deletion.fullBackupAllDone,dataDeletion.rawExportFailed': DOWNLOAD,
  'v2.shell.deletion.fullBackupDone': DOWNLOAD,
  "`${s.msg}: ${res.files.join(', ')}`": DOWNLOAD,
  'formatSafeguardCopy(SG.fullBackupStarted, { filename: r.filename })': DOWNLOAD,
  "storagePortfolioText('restartLockExportDone', {}, lang())": DOWNLOAD,
  'r.message': DOWNLOAD,
  'v2.gdpr.csvCreating': DOWNLOAD,
  // Shown after a confirmed result
  'export.mapping.toast.saved': OWN,
  'export.mapping.toast.deleted': OWN,
  'export.mapping.toast.imported': OWN,
  'storageBudget.retrySucceeded': OWN,
  'fmt(WF.saved, { f: w.fileName })': OWN,
  "String(m || '')": OWN, // shared modules: exports
  "String(text || '')": OWN, // working files: written and checked before
  message: OWN, // customization dialog, check of an evidence package
  // Notes
  'measures.toast.alreadyExists': NOTE,
  'measures.governance.cascadeNone': NOTE,
  'comparison.replaceCancelled': NOTE,
  'failureText(res)': NOTE,
  'SG.reminderStaysActive': NOTE,
  'v2.kivo.ein.replayed.': NOTE,
};

const texts = {};
const collect = (value) => {
  if (!value || typeof value !== 'object') return;
  for (const [key, entry] of Object.entries(value))
    if (typeof entry === 'string') texts[key] ??= entry;
    else if (key !== 'en') collect(entry);
};
const dictionaries = [
  'src/i18n/de.js',
  'src/i18n/ui-v2-vorschlaege.js',
  ...fs.readdirSync(path.join(ROOT, 'src/i18n/ui-v2')).map((f) => `src/i18n/ui-v2/${f}`),
];
for (const file of dictionaries)
  collect({ ...(await import(pathToFileURL(path.join(ROOT, file)).href)) });

const filesIn = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : entry.name.endsWith('.js') ? [full] : [];
  });
const children = (node) =>
  Object.entries(node)
    .filter(([key, value]) => key !== 'loc' && value && typeof value === 'object')
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .filter((value) => value && typeof value.type === 'string');
function walk(node, visit) {
  visit(node);
  for (const child of children(node)) walk(child, visit);
}
function literals(node) {
  const out = [];
  walk(node, (n) => {
    if (n.type === 'Literal' && typeof n.value === 'string') out.push(n.value);
    if (n.type === 'TemplateElement' && n.value.cooked.trim()) out.push(n.value.cooked);
  });
  return out;
}

export function toastsOf(source, file) {
  const found = [];
  const ast = espree.parse(source, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    range: true,
    loc: true,
  });
  walk(ast, (node) => {
    if (node.type !== 'CallExpression') return;
    const name = node.callee.type === 'Identifier' ? node.callee.name : node.callee.property?.name;
    if (name !== 'toast' || !node.arguments.length) return;
    const [message, options] = node.arguments;
    const optionText = options ? source.slice(...options.range) : '';
    const keys = literals(message).filter((x) => /^[a-zA-Z][\w-]*(\.[\w-]+)+\.?$/.test(x));
    found.push({
      file,
      line: node.loc.start.line,
      node,
      options,
      keys,
      source: source.slice(...message.range),
      kind: /kind:\s*'(\w+)'/.exec(optionText)?.[1] || '',
      saved: /\bsaved:\s*true\b/.test(optionText),
      text: [
        ...keys.map((key) => texts[key] || key),
        ...literals(message).filter((x) => /\s/.test(x)),
      ].join(' / '),
    });
  });
  return found;
}

const all = filesIn(path.join(ROOT, 'src/ui-v2')).flatMap((file) =>
  toastsOf(fs.readFileSync(file, 'utf8'), path.relative(ROOT, file)),
);
if (process.argv.includes('--open')) {
  console.log(
    JSON.stringify(
      all
        .filter((t) => !t.saved)
        .map((t) => ({
          file: t.file,
          line: t.line,
          id:
            t.keys.filter((k, i, a) => a.indexOf(k) === i).join(',') ||
            t.source.replace(/\s+/g, ' '),
          call: t.node.range,
          options: t.options?.range || null,
          last: t.node.arguments.at(-1).range,
          optionsType: t.options?.type || null,
          claims: !t.keys.length || t.keys.some((k) => !texts[k]) || CLAIM.test(t.text),
          kind: t.kind,
          exempt: Boolean(
            EXCEPTIONS[
              t.keys.filter((k, i, a) => a.indexOf(k) === i).join(',') ||
                t.source.replace(/\s+/g, ' ')
            ],
          ),
        })),
    ),
  );
  process.exit(0);
}
if (process.argv.includes('--list')) {
  for (const t of all.filter((x) => !['warning', 'error'].includes(x.kind)))
    console.log(
      `${t.saved ? 'saved' : '     '} ${CLAIM.test(t.text) || !t.keys.length ? '*' : ' '} ${t.file.slice(10)}:${t.line} ${t.keys.join(',') || t.source.replace(/\s+/g, ' ').slice(0, 60)} | ${t.text.slice(0, 90)}`,
    );
  process.exit(0);
}

const id = (t) =>
  t.keys.filter((k, i, a) => a.indexOf(k) === i).join(',') || t.source.replace(/\s+/g, ' ');
const open = all.filter((t) => {
  if (['warning', 'error'].includes(t.kind) || t.saved) return false;
  // Computed messages and keys without a text cannot be judged here: they need a reason as well.
  const claims = !t.keys.length || t.keys.some((k) => !texts[k]) || CLAIM.test(t.text);
  return claims && !EXCEPTIONS[id(t)];
});
assert.deepEqual(
  open.map((t) => `${t.file}:${t.line} ${id(t)}`),
  [],
  'messages that claim a stored change need `saved: true` (or an entry in EXCEPTIONS)',
);
const used = new Set(all.map(id));
assert.deepEqual(
  Object.keys(EXCEPTIONS).filter((key) => !used.has(key)),
  [],
  'entries without a message',
);
const saved = all.filter((t) => t.saved).length;
assert.ok(saved >= 20, 'the messages that wait for the store');

// The scanner itself: a new message without the option is found.
const probe = toastsOf("ctx.toast(t('v2.dsgvo.backup.created'));", 'probe.js')[0];
assert.ok(CLAIM.test(probe.text) && !probe.saved);
console.log(`test-saved-messages: ok, ${saved} messages wait for the store`);
