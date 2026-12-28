/**
 * Output formats of an assessment report: json, sarif (2.1.0), markdown, text.
 * All formats are deterministic for the same input.
 */
import { lineFor } from './system-file.js';
import { pick } from './catalog.js';
import { markdown as md, markdownCode as code, plain, sarifText } from './safe-text.js';

export const FORMATS = Object.freeze(['json', 'sarif', 'markdown', 'text']);
export const TOOL_VERSION = '1.1.0';

const L = {
  de: {
    title: 'riskfant Bewertung',
    status: { passed: 'bestanden', failed: 'nicht bestanden', invalid: 'Eingabe fehlerhaft' },
    system: 'System',
    file: 'Datei',
    files: '{n} Dateien geprüft',
    catalog: 'Katalog',
    policy: 'Schwelle',
    noThreshold: 'keine',
    result: 'Ergebnis',
    summary: 'Übersicht',
    recommended: 'Empfohlen',
    assessed: 'Bewertet',
    notRelevant: 'Nicht relevant',
    unassessed: 'Nicht bewertet',
    findings: 'Befunde',
    threats: 'Bewertete Bedrohungen',
    none: 'Keine Befunde.',
    cols: ['Kennung', 'Bedrohung', 'Inhärent', 'Restrisiko', 'Status'],
    level: { error: 'Fehler', warning: 'Warnung', note: 'Hinweis' },
    statusRow: {
      assessed: 'bewertet',
      'not-relevant': 'nicht relevant',
      unassessed: 'nicht bewertet',
    },
    bands: 'Restrisiko je Stufe',
    failOn: 'ab',
    maxScore: 'Höchstwert',
    unassessedMany: '{n} empfohlene Bedrohungen sind nicht bewertet',
    placeholderMany:
      '{n} Bedrohungen haben nur Werte von 0 und keine Begründung; bitte prüfen, ob sie bewertet wurden',
    legal: 'Rechtsstand geprüft am',
  },
  en: {
    title: 'riskfant assessment',
    status: { passed: 'passed', failed: 'failed', invalid: 'invalid input' },
    system: 'System',
    file: 'File',
    files: '{n} files checked',
    catalog: 'Catalogue',
    policy: 'Threshold',
    noThreshold: 'none',
    result: 'Result',
    summary: 'Summary',
    recommended: 'Recommended',
    assessed: 'Assessed',
    notRelevant: 'Not relevant',
    unassessed: 'Not assessed',
    findings: 'Findings',
    threats: 'Evaluated threats',
    none: 'No findings.',
    cols: ['ID', 'Threat', 'Inherent', 'Residual', 'Status'],
    level: { error: 'Error', warning: 'Warning', note: 'Note' },
    statusRow: { assessed: 'assessed', 'not-relevant': 'not relevant', unassessed: 'not assessed' },
    bands: 'Residual risk per band',
    failOn: 'from',
    maxScore: 'maximum',
    unassessedMany: '{n} recommended threats are not assessed',
    placeholderMany:
      '{n} threats have only values of 0 and no justification; check whether they were assessed',
    legal: 'legal status verified on',
  },
};

/** Findings of these rules are folded into one line each for human-readable formats. */
const FOLDED = { unassessed: 'unassessedMany', 'placeholder-values': 'placeholderMany' };

function foldFindings(report, t) {
  const out = [];
  const done = new Set();
  for (const f of report.findings) {
    const many = FOLDED[f.ruleId];
    const same = many ? report.findings.filter((g) => g.ruleId === f.ruleId) : [];
    if (same.length < 2) {
      out.push({ level: f.level, message: f.message });
    } else if (!done.has(f.ruleId)) {
      done.add(f.ruleId);
      out.push({
        level: f.level,
        folded: true,
        message: `${t[many].replace('{n}', same.length)}: ${same.map((g) => g.threatId).join(', ')}`,
      });
    }
  }
  // Within one level the folded lines come last, after the findings that name a single threat.
  const rank = { error: 0, warning: 1, note: 2 };
  return out
    .map((f, i) => ({ ...f, i }))
    .sort(
      (x, y) =>
        rank[x.level] - rank[y.level] || Number(!!x.folded) - Number(!!y.folded) || x.i - y.i,
    );
}

export function toJson(report) {
  return toJsonText(report);
}

/** "##[" would be a command in the log of some CI systems; inside JSON it can be written escaped. */
function toJsonText(value) {
  return `${JSON.stringify(value, null, 2).replace(/##(\w*)\[/g, '##$1\\u005b')}\n`;
}

export function toMarkdown(report, idx, { file } = {}) {
  const t = L[report.language === 'en' ? 'en' : 'de'];
  const out = [];
  out.push(`## ${t.title}: ${t.status[report.status]}`, '');
  if (file) out.push(`- ${t.file}: ${code(file)}`);
  if (report.system)
    out.push(`- ${t.system}: ${md(report.system.name)} (${code(report.system.id)})`);
  out.push(
    `- ${t.catalog}: ${code(report.catalog.id)} ${md(report.catalog.version)}${report.catalog.legalStatusVerifiedAt ? `, ${t.legal} ${md(report.catalog.legalStatusVerifiedAt)}` : ''}`,
  );
  if (report.policy) {
    const parts = [];
    if (report.policy.failOn !== 'none')
      parts.push(
        `${t.failOn} ${report.language === 'de' ? '„' : '"'}${pick(idx.data.scoring.bands.find((b) => b.id === report.policy.failOn)?.label, report.language)}${report.language === 'de' ? '“' : '"'}`,
      );
    if (Number.isInteger(report.policy.maxScore))
      parts.push(`${t.maxScore} ${report.policy.maxScore}`);
    out.push(`- ${t.policy}: ${parts.join(', ') || t.noThreshold}`);
  }
  out.push('');
  if (report.summary) {
    const s = report.summary;
    out.push(`### ${t.summary}`, '');
    out.push(
      `| ${t.recommended} | ${t.assessed} | ${t.notRelevant} | ${t.unassessed} |`,
      '|---:|---:|---:|---:|',
    );
    out.push(`| ${s.recommended} | ${s.assessed} | ${s.notRelevant} | ${s.unassessed} |`, '');
    const bandLabels = idx.data.scoring.bands.map(
      (b) => `${pick(b.label, report.language)}: ${s.residualBands[b.id]}`,
    );
    out.push(`${t.bands}: ${bandLabels.join(', ')}`, '');
  }
  out.push(`### ${t.findings}`, '');
  if (!report.findings.length) out.push(t.none, '');
  for (const f of foldFindings(report, t)) out.push(`- **${t.level[f.level]}**: ${md(f.message)}`);
  if (report.findings.length) out.push('');
  if (report.threats?.length) {
    out.push(`### ${t.threats}`, '');
    out.push(`| ${t.cols.join(' | ')} |`, '|---|---|---|---|---|');
    for (const r of report.threats) {
      const inh = r.inherent
        ? `${r.inherent.score} ${pick(idx.data.scoring.bands.find((b) => b.id === r.inherent.band).label, report.language)}`
        : '';
      const res = r.residual
        ? `${r.residual.score} ${pick(idx.data.scoring.bands.find((b) => b.id === r.residual.band).label, report.language)}`
        : '';
      out.push(`| ${r.threatId} | ${md(r.name)} | ${inh} | ${res} | ${t.statusRow[r.status]} |`);
    }
    out.push('');
  }
  return `${out.join('\n')}\n`;
}

export function toText(report, { file } = {}) {
  const t = L[report.language === 'en' ? 'en' : 'de'];
  const lines = [`${t.title}: ${t.status[report.status]}`];
  if (file) lines.push(`${t.file}: ${plain(file)}`);
  if (report.system)
    lines.push(`${t.system}: ${plain(report.system.name)} (${plain(report.system.id)})`);
  lines.push(`${t.catalog}: ${plain(report.catalog.id)} ${plain(report.catalog.version)}`);
  if (report.summary) {
    const s = report.summary;
    lines.push(
      `${t.recommended} ${s.recommended}, ${t.assessed} ${s.assessed}, ${t.notRelevant} ${s.notRelevant}, ${t.unassessed} ${s.unassessed}`,
    );
  }
  for (const f of foldFindings(report, t))
    lines.push(`  ${t.level[f.level].padEnd(8)} ${plain(f.message)}`);
  return `${lines.join('\n')}\n`;
}

const RULE_TEXT = {
  'threshold-exceeded': 'Residual risk reaches the configured band threshold',
  'score-exceeded': 'Residual score exceeds the configured maximum',
  unassessed: 'Recommended threat is not assessed',
  'missing-justification': 'Threat marked as not relevant without justification',
  'risk-accepted': 'Risk above the threshold is formally accepted',
  'acceptance-expired': 'Risk acceptance has expired',
  'placeholder-values': 'All values are 0 without a justification',
  'residual-above-inherent': 'Residual risk is above the inherent risk',
  'residual-reduced-only-planned': 'Residual risk is reduced by planned mitigations only',
  'residual-reduced-without-mitigation':
    'Residual risk is reduced without an implemented mitigation or a justification',
  'not-relevant-with-values': 'Threat marked as not relevant carries risk values',
  'acceptance-over-a-year': 'Risk acceptance runs for more than a year',
  'residual-missing': 'No residual risk given; inherent risk is used',
  'retired-threat': 'Assessment refers to a retired catalogue threat',
  'retired-mitigation': 'Assessment refers to a retired catalogue mitigation',
  'schema-violation': 'System description does not conform to the schema',
  'unknown-profile-option': 'Unknown profile option',
  'unknown-threat': 'Unknown threat id',
  'unknown-mitigation': 'Unknown mitigation id',
  'foreign-mitigation': 'Mitigation belongs to another threat',
  'missing-inherent': 'Residual risk without inherent risk',
  'missing-protection-need': 'Protection need missing',
  'catalog-too-old': 'Catalogue older than required',
  'no-profile': 'System profile is empty',
  'input-unreadable': 'System description cannot be read',
  'more-errors': 'Further errors of the same file',
};

/**
 * SARIF 2.1.0. One rule per check, one result per finding; the location is the
 * line of the threat (or the field) in the system description.
 * @param {string} artifactUri path of the system description relative to the repository root
 */
export function toSarif(report, ctx = {}) {
  return sarifLog([sarifRun(report, ctx)]);
}

function sarifLog(runs) {
  return toJsonText({
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs,
  });
}

/** GitHub code scanning refuses a SARIF file with more runs. */
export const MAX_SARIF_RUNS = 20;

function sarifRun(report, { artifactUri = 'riskfant.yaml', lines = new Map() } = {}) {
  // The location is a URI, so a space, an umlaut or "#" in the path is written escaped.
  const uri = artifactUri.split('/').map(encodeURIComponent).join('/');
  const ruleIds = [...new Set(report.findings.map((f) => f.ruleId))].sort();
  const sarifLevel = { error: 'error', warning: 'warning', note: 'note' };
  return {
    tool: {
      driver: {
        name: 'riskfant',
        version: TOOL_VERSION,
        informationUri: 'https://www.riskfant.com',
        rules: ruleIds.map((id) => ({
          id: `riskfant/${id}`,
          name: id.replace(/(^|-)(\w)/g, (m, a, c) => c.toUpperCase()),
          shortDescription: { text: RULE_TEXT[id] || id },
        })),
      },
    },
    // Code scanning tells runs apart by this id. It comes from the path, which is known for a file
    // that cannot be read as well, so the next readable state replaces its findings.
    automationDetails: { id: `riskfant/${artifactUri}/` },
    properties: { catalog: report.catalog, status: report.status },
    results: report.findings.map((f) => {
      const pointer = f.path || (f.threatId ? `/threats/${f.threatId}` : '');
      const line = lineFor(lines, pointer);
      return {
        ruleId: `riskfant/${f.ruleId}`,
        ruleIndex: ruleIds.indexOf(f.ruleId),
        level: sarifLevel[f.level],
        message: { text: sarifText(f.message) },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri },
              region: { startLine: line },
            },
          },
        ],
        partialFingerprints: {
          riskfantFinding: `${report.system?.id || '-'}/${f.ruleId}/${f.threatId || pointer}`,
        },
        ...(f.threatId ? { properties: { threatId: f.threatId } } : {}),
      };
    }),
  };
}

export function render(format, report, ctx) {
  switch (format) {
    case 'json':
      return toJson(report);
    case 'sarif':
      return toSarif(report, ctx);
    case 'markdown':
      return toMarkdown(report, ctx.idx);
    case 'text':
      return toText(report);
    default:
      throw new Error(`unknown format ${format}`);
  }
}

export const REPORT_SET_FORMAT = 'riskfant-report-set';
const STATUS_BY_EXIT = ['passed', 'failed', 'invalid'];

/**
 * One result for several system descriptions. The worst single result counts.
 * @param {string} format
 * @param {Array<{report: object, artifactUri: string, lines?: Map<string, number>}>} entries
 */
export function renderSet(format, entries, idx) {
  const exitCode = Math.max(...entries.map((e) => e.report.exitCode));
  const status = STATUS_BY_EXIT[exitCode];
  switch (format) {
    case 'json':
      return toJsonText({
        format: REPORT_SET_FORMAT,
        formatVersion: '1.0.0',
        status,
        exitCode,
        reports: entries.map((e) => ({ file: e.artifactUri, report: e.report })),
      });
    case 'sarif': {
      // A file named twice gets a run id of its own each time.
      const times = new Map();
      return sarifLog(
        entries.map((e) => {
          const run = sarifRun(e.report, e);
          const n = (times.get(e.artifactUri) || 0) + 1;
          times.set(e.artifactUri, n);
          if (n > 1) run.automationDetails.id += `${n}/`;
          return run;
        }),
      );
    }
    case 'markdown':
    case 'text': {
      const t = L[entries[0].report.language === 'en' ? 'en' : 'de'];
      const md = format === 'markdown';
      const head = `${t.files.replace('{n}', entries.length)}: ${t.status[status]}`;
      return [
        md ? `# ${t.title}: ${head}\n` : `${head}\n`,
        ...entries.map((e) =>
          md
            ? toMarkdown(e.report, idx, { file: e.artifactUri })
            : toText(e.report, { file: e.artifactUri }),
        ),
      ].join('\n');
    }
    default:
      throw new Error(`unknown format ${format}`);
  }
}
