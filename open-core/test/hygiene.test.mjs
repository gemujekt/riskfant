import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { IN_APP_REPO, OPEN_CORE, REPO } from './helpers.mjs';

const SKIP_DIRS = new Set(['node_modules', '.git']);
const TEXT = /\.(m?js|json|ya?ml|md)$|^LICENSE$|\.gitlab-ci\.yml$/;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_DIRS.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return TEXT.test(name) ? [path] : [];
  });
}

/**
 * Traces of the development process that do not belong in the published package.
 */
const MARKERS = [
  ['local path', /\/Users\/[^/\s]+\/|\/home\/[^/\s]+\//],
  ['attribution marker', /Co-Authored-By:|Generated with /i],
  ['work marker', /\b(TODO|FIXME|XXX|HACK)\b|\bMVP\b/],
  ['decision note', /\bdecided (on )?\d{4}-\d{2}-\d{2}|entschieden am/i],
  ['pre-release note', /not published yet|noch nicht veröffentlicht|bis zur veröffentlichung/i],
];

test('package files carry no traces of the development process', () => {
  const hits = [];
  for (const path of files(OPEN_CORE)) {
    const rel = relative(OPEN_CORE, path);
    if (rel === 'test/hygiene.test.mjs') continue;
    const content = readFileSync(path, 'utf8');
    for (const [label, re] of MARKERS) {
      if (re.test(content)) hits.push(`${rel}: ${label}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('catalogue incidents carry no editorial ids or research batch sources', () => {
  const catalog = JSON.parse(
    readFileSync(join(OPEN_CORE, 'catalog/riskfant-catalog.json'), 'utf8'),
  );
  for (const threat of catalog.threats) {
    for (const incident of threat.incidents || []) {
      assert.equal(incident.source, undefined, threat.id);
      for (const lang of ['de', 'en']) {
        assert.doesNotMatch(
          incident.what[lang],
          /\([A-Z]-\d+\)|\b[A-Z]-\d+ nur hier|Leitbeleg|lead (evidence|incident)/i,
          `${threat.id} ${lang}`,
        );
      }
    }
  }
  assert.equal(catalog.catalog.referenceEvidence, undefined);
  assert.equal(catalog.catalog.standards.isoMappings, undefined);
});

/**
 * Notes that editors leave for each other while they research a text: instructions what to add or
 * replace, remarks about a check, remarks about an earlier version of the text. A reader of the
 * catalogue sees statements about the subject instead.
 */
const WORKING_NOTES = [
  ['open task', /still to be (added|checked|confirmed|verified)|\b(to be added|tbd|todo)\b|noch (zu ergänzen|zu prüfen|nachzutragen)|quellen? nachziehen|bitte (ergänzen|prüfen, ob die Quelle)/i],
  ['instruction about a source', /stored url|hinterlegte url|enter the .{0,40}url|url .{0,30}eintragen|url before adoption|url vor übernahme|primary source instead|primärquelle statt|law firm (article|newsletter)|kanzlei-?(beitrag|newsletter)/i],
  ['instruction about a title', /as an alias|als alias|page title is now|seitentitel inzwischen|\bblog (now|inzwischen) under|unter \S+-Pfad/i],
  ['remark about an earlier text', /\bis dropped\b|\bund entfällt\b|\b(removed|gestrichen)\)|does not exist as a clause|als klausel nicht vorhanden|marked in the text|im text als|not (named|used) (as|in) |figures .{0,20}not used|zahlen .{0,20}nicht verwendet|keine neue kategorie|\(not a new category\)/i],
  ['remark about a check', /(checked|verified) (in|against) the primary|im primär(dokument|text)|gegen den primärtext|primär-?pdf|primary (pdf|text)\b|not confirmed in|am primär|eur-lex text\b|eur-lex-text|\bpdf (read|am) |evidenced only|nur über .{0,30}belegt|cited analysis|zitierter analyse|only in headlines|nur in schlagzeilen/i],
  ['name of a work step', /\bthe reviewed threat\b|\bdie geprüfte bedrohung\b|\bre-?verified\b|adversarial verification|recorded as (supporting|direct|informative)|(stützend|informativ) geführt|\blead (evidence|incident)\b|leitbeleg|\((?!T-)[A-Z]-\d{1,3}\)/i],
  ['misprint of a title', /\bSI services\b/i],
];

/** Every text of a data file with its place, except the names of the review records. */
function* texts(value, at = '') {
  if (typeof value === 'string') yield [at, value];
  else if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value))
      if (!['reviewPolicy', 'reviewArtifactId', 'reviewArtifactRelationKey', 'reviewedBy'].includes(key))
        yield* texts(child, `${at}/${key}`);
}

function workingNotes(name, value) {
  const hits = [];
  for (const [at, text] of texts(value))
    for (const [label, re] of WORKING_NOTES) if (re.test(text)) hits.push(`${name}${at}: ${label}: ${text}`);
  return hits;
}

const readJson = (...parts) => JSON.parse(readFileSync(join(...parts), 'utf8'));

test('the working notes that were once in the catalogue are recognised', () => {
  for (const text of [
    'evidenced only via an OWASP round-up, primary source still to be added.',
    'The stored URL is a law firm article; enter the Commission URL before adoption.',
    'Hinterlegte URL ist ein Kanzleibeitrag; Kommissions-URL vor Übernahme eintragen.',
    'keep the original title as an alias.',
    'Originaltitel als Alias führen.',
    'is not confirmed in the primary PDF and is dropped.',
    'Careful Adoption of Agentic SI Services',
    'GOVERN 1.1 and MAP 3.3 checked in the primary document.',
    'Neufassung von Art. 72 Abs. 3 gegen den Primärtext geprüft.',
    'Primärquelle nachziehen.',
    'Later diverging figures (06/2026) not used.',
    '(venue information NeurIPS 2025 removed)',
    'primary source instead of a law firm newsletter.',
    'Blog inzwischen unter CAISSI-Pfad.',
    'Die geprüfte Bedrohung und die Primärstelle behandeln',
  ])
    assert.ok(workingNotes('', { text }).length, text);
});

test('the open catalogue carries no working notes', () => {
  assert.deepEqual(
    workingNotes('catalogue', readJson(OPEN_CORE, 'catalog/riskfant-catalog.json')),
    [],
  );
});

test(
  'the catalogue sources of the application carry no working notes',
  { skip: !IN_APP_REPO },
  async () => {
    const hits = [];
    for (const file of [
      'catalog.json',
      'reference-evidence.json',
      'threat-relation-rationales.json',
      'mitigation-info-details.json',
    ])
      hits.push(...workingNotes(file, readJson(REPO, 'src/data/threats', file)));
    for (const lang of ['de', 'en']) {
      const { default: all } = await import(join(REPO, `src/i18n/${lang}.js`));
      const own = Object.entries(all).filter(([key]) => key.startsWith('threat.T-'));
      assert.ok(own.length > 500, `${own.length} catalogue texts in ${lang}.js`);
      hits.push(...workingNotes(`${lang}.js`, Object.fromEntries(own)));
    }
    assert.deepEqual(hits, []);
  },
);

test('German texts of the catalogue name annexes and points in German', { skip: !IN_APP_REPO }, () => {
  const hits = [];
  for (const file of ['catalog.json', 'reference-evidence.json', 'threat-relation-rationales.json'])
    for (const [at, text] of texts(readJson(REPO, 'src/data/threats', file)))
      if (at.endsWith('/de') && /\bAnnex [IVX]+\b/.test(text)) hits.push(`${file}${at}: ${text}`);
  assert.deepEqual(hits, []);
});

test('no record of the catalogue carries a date from which it would count as overdue', { skip: !IN_APP_REPO }, () => {
  for (const file of ['catalog.json', 'reference-evidence.json'])
    assert.doesNotMatch(
      readFileSync(join(REPO, 'src/data/threats', file), 'utf8'),
      /"(nextReviewAt|reviewDue\w*|validUntil|expiresAt)"/,
      file,
    );
});

test('English texts of the catalogue write dates in words', { skip: !IN_APP_REPO }, async () => {
  // Month and year with a slash stay in titles such as "Guidelines 02/2026".
  const german =
    /\b\d{1,2}\.\s?\d{2}\.(\s?\d{4}\b|\s(to|and)\b)|\b\d{2}\.(\/| (to|and) )\d{2}\.|(?<!Guidelines |Opinion )\b(0[1-9]|1[0-2])\/20\d{2}\b/;
  for (const text of ['on 01.05.2026', 'since 11/2025', '08. and 18.08.2025', '19./20.10.2025'])
    assert.match(text, german);
  for (const text of ['EDPB Guidelines 02/2026', 'Opinion 28/2024', 'provision 5.1.2-1', 'v2.0.6'])
    assert.doesNotMatch(text, german);
  const hits = [];
  const check = (name, value) => {
    for (const [at, text] of texts(value))
      if (at.endsWith('/en') && german.test(text)) hits.push(`${name}${at}: ${text}`);
  };
  for (const file of [
    'catalog.json',
    'reference-evidence.json',
    'threat-relation-rationales.json',
    'mitigation-info-details.json',
  ])
    check(file, readJson(REPO, 'src/data/threats', file));
  check('open catalogue', readJson(OPEN_CORE, 'catalog/riskfant-catalog.json'));
  const { default: en } = await import(join(REPO, 'src/i18n/en.js'));
  for (const [key, text] of Object.entries(en))
    if (key.startsWith('threat.T-') && german.test(text)) hits.push(`en.js/${key}: ${text}`);
  assert.deepEqual(hits, []);
});
