/**
 * Command line interface. Exit codes:
 *   0 passed · 1 policy violated (threshold, unassessed …) · 2 invalid input or usage · 3 tool error
 */
import {
  writeFileSync,
  mkdirSync,
  existsSync,
  readFileSync,
  lstatSync,
  realpathSync,
  rmSync,
} from 'node:fs';
import { dirname, relative, resolve, isAbsolute, sep } from 'node:path';
import { parseArgs } from 'node:util';
import {
  CatalogError,
  DEFAULT_CATALOG_PATH,
  loadCatalog,
  searchThreats,
  threatDetail,
  threatSummary,
  validateCatalog,
  recommend,
} from './catalog.js';
import { assess, EXIT, policyValues, unreadableReport } from './assess.js';
import {
  FORMATS,
  MAX_SARIF_RUNS,
  render,
  renderSet,
  TOOL_VERSION,
  toText,
} from './reporters.js';
import { forLog, plain } from './safe-text.js';
import { isCalendarDate } from './schema.js';
import { InputError, readSystemFile } from './system-file.js';
import { systemTemplate } from './template.js';
import { fsReason, inputErrorMessage, message } from './messages.js';

const HELP = `riskfant ${TOOL_VERSION}

Usage
  riskfant assess [file ...]        assess system descriptions (default: riskfant.yaml);
                                    with several files the worst result counts
      --fail-on <band>              low|medium|high|critical|none (overrides policy.failOn)
      --max-score <n>               fail when a residual score exceeds n
      --unassessed <mode>           fail|warn|ignore (overrides policy.unassessed)
      --format <fmt>                text|json|markdown|sarif for standard output (default text)
      --output <fmt>=<path>         also write a report file; repeatable
      --lang <en|de>                language of messages (default: language of the file, else en)
      --date <YYYY-MM-DD>           evaluation date for risk acceptances (default today)
  riskfant init [--profile axis=a,b;axis=c] [--id id] [--name name] [--out riskfant.yaml] [--force]
  riskfant validate [file ...]      check system descriptions without a verdict
  riskfant profile [--format text|json]   list the profile questions and option ids
  riskfant recommend --profile axis=a,b;axis=c [--format text|json]
  riskfant catalog list [--group G] [--framework fw] [--query text] [--format text|json]
  riskfant catalog show <T-NNN> [--format text|json]
  riskfant catalog validate [path]
  riskfant catalog export [--out path]   write the bundled catalogue JSON
  riskfant mcp [--modern-only]      start the read-only MCP server on stdio (MCP 2026-07-28;
                                    --modern-only refuses initialize of 2025-11-25 clients)
Common
  --catalog <path>                  use another catalogue file (same format)
  --lang <en|de>                    language of messages and generated files (default en)
Exit codes: 0 passed, 1 policy violated, 2 invalid input or usage, 3 tool error.
`;

class UsageError extends Error {}

function parseProfile(spec, t) {
  const profile = {};
  if (!spec) return profile;
  for (const part of spec.split(/[;\s]+/).filter(Boolean)) {
    const [axis, list] = part.split('=');
    if (!axis || list === undefined) throw new UsageError(t('cli.profile-format', { part }));
    profile[axis] = list.split(',').filter(Boolean);
  }
  return profile;
}

function parseOutputs(specs = [], cwd, t) {
  return specs.map((spec) => {
    const i = spec.indexOf('=');
    const format = spec.slice(0, i);
    if (i < 1 || !FORMATS.includes(format))
      throw new UsageError(t('cli.output-spec', { formats: FORMATS.join('|') }));
    return { format, path: resolve(cwd, spec.slice(i + 1)) };
  });
}

/** Options and number of positional arguments per command; --lang and --catalog fit everywhere. */
const COMMON_OPTIONS = ['lang', 'catalog', 'help', 'version'];
const ASSESS_OPTIONS = ['fail-on', 'max-score', 'unassessed', 'format', 'output', 'date'];
const COMMANDS = {
  assess: { max: Infinity, options: ASSESS_OPTIONS },
  validate: { max: Infinity, options: ASSESS_OPTIONS },
  init: { max: 0, options: ['profile', 'id', 'name', 'out', 'force'] },
  profile: { max: 0, options: ['format'] },
  recommend: { max: 0, options: ['profile', 'format'] },
  mcp: { max: 0, options: ['modern-only'] },
  'catalog list': { max: 0, options: ['group', 'framework', 'query', 'format'] },
  'catalog show': { max: 1, options: ['format'] },
  'catalog validate': { max: 1, options: [] },
  'catalog export': { max: 0, options: ['out'] },
};

/** Refuses what a command would otherwise ignore, so a typo cannot pass as a result. */
function checkUsage(positionals, options, t) {
  const words = positionals[0] === 'catalog' ? 2 : 1;
  const command = positionals.slice(0, words).join(' ');
  const rule = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : null;
  if (!rule) return;
  const extra = positionals.slice(words + rule.max);
  if (extra.length)
    throw new UsageError(t('cli.too-many-arguments', { command, extra: extra.join(' ') }));
  for (const name of Object.keys(options))
    if (!COMMON_OPTIONS.includes(name) && !rule.options.includes(name))
      throw new UsageError(t('cli.option-not-for-command', { command, option: `--${name}` }));
}

const inside = (parent, path) => path === parent || path.startsWith(parent + sep);

/**
 * A checkout may contain symbolic links from someone else. A report never overwrites the target of
 * a link, and a path inside the working directory never leads out of it.
 */
function leadsThroughLink(path, cwd) {
  try {
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) return true;
    if (!inside(cwd, path)) return false;
    let folder = dirname(path);
    while (!existsSync(folder)) folder = dirname(folder);
    return !inside(realpathSync(cwd), realpathSync(folder));
  } catch (e) {
    // ENOTDIR: the write itself reports it. ERR_ACCESS_DENIED: Node runs with its permission model,
    // which limits where files can be written.
    if (e.code === 'ENOTDIR' || e.code === 'ERR_ACCESS_DENIED') return false;
    throw e;
  }
}

/** Writes a file; a target that is a directory or cannot be created is a usage error (exit 2). */
function write(path, content, lang, cwd) {
  if (leadsThroughLink(resolve(path), resolve(cwd)))
    throw new UsageError(message('cli.target-is-link', lang, { path }));
  try {
    mkdirSync(dirname(resolve(path)), { recursive: true });
    writeFileSync(path, content);
  } catch (e) {
    throw new UsageError(message('cli.write-failed', lang, { path, reason: fsReason(e, lang) }));
  }
}

function removeOldReport(path, lang, cwd) {
  if (leadsThroughLink(path, resolve(cwd)))
    throw new UsageError(message('cli.target-is-link', lang, { path }));
  try {
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return;
    try {
      rmSync(path);
    } catch {
      // A file that is mounted into a container cannot be removed, only emptied.
      writeFileSync(path, '');
    }
  } catch (e) {
    // As in leadsThroughLink: without read access the old report cannot be seen, only overwritten.
    if (e.code === 'ERR_ACCESS_DENIED') return;
    throw new UsageError(message('cli.write-failed', lang, { path, reason: fsReason(e, lang) }));
  }
}

/**
 * Takes away the reports of an earlier run before anything else is checked: a run that ends early
 * must not leave a report behind that is taken for its own, for example one that a pull request
 * brought along. A problem with one of them does not keep the others.
 */
function removeOldReports(paths, lang, cwd) {
  const problems = [];
  for (const path of paths)
    try {
      removeOldReport(path, lang, cwd);
    } catch (e) {
      problems.push(e);
    }
  if (problems.length) throw problems[0];
}

function toPosix(p) {
  return p.split('\\').join('/');
}

export async function main(
  argv,
  io = { stdout: process.stdout, stderr: process.stderr, cwd: process.cwd() },
) {
  const out = (s) => io.stdout.write(s);
  const err = (s) => io.stderr.write(forLog(s));
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        catalog: { type: 'string' },
        lang: { type: 'string' },
        format: { type: 'string' },
        output: { type: 'string', multiple: true },
        'fail-on': { type: 'string' },
        'max-score': { type: 'string' },
        unassessed: { type: 'string' },
        date: { type: 'string' },
        profile: { type: 'string' },
        id: { type: 'string' },
        name: { type: 'string' },
        out: { type: 'string' },
        force: { type: 'boolean' },
        'modern-only': { type: 'boolean' },
        group: { type: 'string' },
        framework: { type: 'string' },
        query: { type: 'string' },
      },
    });
  } catch (e) {
    err(`riskfant: ${e.message}\n\n${HELP}`);
    return EXIT.invalid;
  }
  const { values: o, positionals: pos } = parsed;
  if (o.version) {
    out(`${TOOL_VERSION}\n`);
    return 0;
  }
  const [cmd, sub, arg] = pos;
  if (o.help || !cmd) {
    out(HELP);
    return o.help ? 0 : EXIT.invalid;
  }
  // Language of the messages of the command line itself: --lang, else English. Reports follow
  // --lang, else the language of the file (assess.js).
  const ui = o.lang === 'de' ? 'de' : 'en';
  const t = (id, params) => message(id, ui, params);
  try {
    const cwd = io.cwd || process.cwd();
    const abs = (p) => (isAbsolute(p) ? p : resolve(cwd, p));
    const catalogPath = o.catalog ? abs(o.catalog) : DEFAULT_CATALOG_PATH;
    const files = pos.length > 1 ? pos.slice(1) : ['riskfant.yaml'];
    const outputs = cmd === 'assess' || cmd === 'validate' ? parseOutputs(o.output, cwd, t) : [];
    if (cmd === 'assess') {
      const inputs = [...files, o.catalog].filter(Boolean).map((p) => resolve(cwd, p));
      const reports = outputs.map((target) => target.path);
      removeOldReports(reports.filter((path) => !inputs.includes(path)), ui, cwd);
    }
    if (o.lang && !['de', 'en'].includes(o.lang)) throw new UsageError('--lang must be de or en');
    checkUsage(pos, o, t);
    if (cmd === 'mcp') {
      const { runStdioServer } = await import('./mcp/server.js');
      await runStdioServer({ catalogPath: o.catalog, sessions: !o['modern-only'] });
      return 0;
    }
    const lang = o.lang;

    if (cmd === 'catalog' && sub === 'validate') {
      const target = arg ? abs(arg) : catalogPath;
      let data;
      try {
        data = JSON.parse(readFileSync(target, 'utf8'));
      } catch (e) {
        throw new InputError(t('cli.catalog-unreadable', { path: target, reason: fsReason(e, ui) }));
      }
      const res = validateCatalog(data);
      if (res.valid) {
        const n = data.threats.length;
        out(`${t('cli.catalog-valid', { id: data.catalog.id, version: data.catalog.version, n })}\n`);
        return 0;
      }
      for (const e of res.errors) err(`${plain(e.path)}: ${plain(e.message)}\n`);
      return EXIT.invalid;
    }

    const idx = loadCatalog(catalogPath);
    const fmt = o.format || 'text';

    if (cmd === 'assess' || cmd === 'validate') {
      // Digits only: parseInt would silently cut "3.5" or "4abc" down to an integer.
      const maxScoreArg = o['max-score'];
      if (maxScoreArg !== undefined && !/^\d+$/.test(maxScoreArg))
        throw new UsageError(t('cli.max-score'));
      const policy = {
        failOn: o['fail-on'],
        maxScore: maxScoreArg !== undefined ? Number.parseInt(maxScoreArg, 10) : undefined,
        unassessed: o.unassessed,
      };
      if (policy.failOn !== undefined && !policyValues('failOn').includes(policy.failOn))
        throw new UsageError(t('cli.fail-on'));
      if (policy.maxScore !== undefined && !Number.isSafeInteger(policy.maxScore))
        throw new UsageError(t('cli.max-score'));
      if (policy.unassessed !== undefined && !policyValues('unassessed').includes(policy.unassessed))
        throw new UsageError(t('cli.unassessed'));
      if (o.date !== undefined && !isCalendarDate(o.date)) throw new UsageError(t('cli.date'));
      if (!FORMATS.includes(fmt))
        throw new UsageError(t('cli.format', { formats: FORMATS.join(', ') }));
      const several = files.length > 1;
      const entries = files.map((name) => {
        const file = abs(name);
        const artifactUri = toPosix(relative(cwd, file) || file);
        try {
          const { data, lines } = readSystemFile(file);
          return { artifactUri, lines, report: assess(idx, data, { lang, policy, date: o.date }) };
        } catch (e) {
          // One broken file must not hide the results of the others, and its report says so too.
          if (!(e instanceof InputError)) throw e;
          const text = inputErrorMessage(e, ui);
          if (!several) err(`riskfant: ${plain(text)}\n`);
          return { artifactUri, report: unreadableReport(idx, text, ui) };
        }
      });
      const exitCode = Math.max(...entries.map((e) => e.report.exitCode));
      if (cmd === 'validate') {
        for (const e of entries) {
          if (e.report.status === 'invalid')
            out(forLog(toText(e.report, several ? { file: e.artifactUri } : {})));
          else out(forLog(`${t('cli.file-valid', { file: plain(e.artifactUri) })}\n`));
        }
        return exitCode === EXIT.invalid ? EXIT.invalid : 0;
      }
      const print = (format) =>
        several
          ? renderSet(format, entries, idx)
          : render(format, entries[0].report, { idx, ...entries[0] });
      for (const target of outputs) write(target.path, print(target.format), ui, cwd);
      if (entries.length > MAX_SARIF_RUNS && [fmt, ...outputs.map((x) => x.format)].includes('sarif'))
        err(`riskfant: ${t('cli.sarif-runs', { n: entries.length, max: MAX_SARIF_RUNS })}\n`);
      const shown = print(fmt);
      out(fmt === 'text' || fmt === 'markdown' ? forLog(shown) : shown);
      return exitCode;
    }

    if (cmd === 'init') {
      const target = abs(o.out || 'riskfant.yaml');
      if (existsSync(target) && !o.force)
        throw new UsageError(t('cli.file-exists', { path: target }));
      const profile = parseProfile(o.profile, t);
      const rec = recommend(idx, profile);
      if (rec.unknown.length)
        throw new UsageError(t('cli.unknown-options', { options: rec.unknown.join(', ') }));
      write(
        target,
        systemTemplate(idx, { id: o.id, name: o.name, profile, lang: lang || 'en' }),
        ui,
        cwd,
      );
      const n = rec.levels.recommended.length;
      out(`${t('cli.init-written', { file: relative(cwd, target), n })}\n`);
      return 0;
    }

    if (cmd === 'profile') {
      const axes = Object.fromEntries(
        ['arch', 'purpose', 'users', 'roles', 'phase'].map((axis) => [
          axis,
          idx.data.profile.axes[axis].map((opt) => ({
            id: opt.id,
            label: opt.label[lang || 'en'],
          })),
        ]),
      );
      if (fmt === 'json') out(`${JSON.stringify(axes, null, 2)}\n`);
      else
        for (const [axis, opts] of Object.entries(axes)) {
          out(`${axis}\n`);
          for (const opt of opts) out(`  ${opt.id.padEnd(26)} ${opt.label}\n`);
        }
      return 0;
    }

    if (cmd === 'recommend') {
      // Without a profile every list is empty; that is a usage error, not a result.
      if (!o.profile?.trim()) throw new UsageError(t('cli.profile-required'));
      const rec = recommend(idx, parseProfile(o.profile, t));
      if (rec.unknown.length)
        throw new UsageError(t('cli.unknown-options', { options: rec.unknown.join(', ') }));
      if (fmt === 'json') out(`${JSON.stringify(rec, null, 2)}\n`);
      else
        for (const level of ['recommended', 'optional', 'notRelevant']) {
          out(`${t(`cli.level.${level}`)} (${rec.levels[level].length})\n`);
          if (level === 'recommended') {
            for (const id of rec.levels[level])
              out(`  ${id} ${threatSummary(idx, idx.threats.get(id), lang || 'en').name}\n`);
          }
        }
      return 0;
    }

    if (cmd === 'catalog') {
      if (sub === 'list') {
        const list = searchThreats(idx, {
          group: o.group,
          framework: o.framework,
          query: o.query,
        }).map((t) => threatSummary(idx, t, lang || 'en'));
        if (fmt === 'json') out(`${JSON.stringify(list, null, 2)}\n`);
        else for (const t of list) out(forLog(`${t.id}  ${plain(t.name)}\n`));
        return 0;
      }
      if (sub === 'show') {
        if (!arg) throw new UsageError(t('cli.show-id-required'));
        const threat = idx.threats.get(String(arg).toUpperCase());
        if (!threat) throw new UsageError(t('cli.unknown-threat', { id: arg }));
        const d = threatDetail(idx, threat, lang || 'en');
        if (fmt === 'json') out(`${JSON.stringify(d, null, 2)}\n`);
        else {
          // A retired threat says so in its head (with its successors), not only at its mitigations.
          const successors = d.successors?.length
            ? `, ${t('cli.successors', { ids: d.successors.join(', ') })}`
            : '';
          const retired = d.status === 'retired' ? ` [${t('cli.retired')}${successors}]` : '';
          out(`${d.id}  ${d.name}${retired}\n${d.groupName}\n\n${d.description}\n\n`);
          for (const m of d.mitigations)
            out(
              `  ${m.id} [${m.type}${m.status === 'retired' ? `, ${t('cli.retired')}` : ''}] ${m.label}\n`,
            );
          for (const a of d.legalApplicability || []) {
            out(`\n  ${a.framework} ${a.clause} (${a.scope}): ${a.appliesWhen}\n`);
          }
        }
        return 0;
      }
      if (sub === 'export') {
        const content = readFileSync(catalogPath, 'utf8');
        if (o.out) {
          write(abs(o.out), content, ui, cwd);
          out(`${t('cli.written', { file: relative(cwd, abs(o.out)) })}\n`);
        } else out(content);
        return 0;
      }
    }
    throw new UsageError(t('cli.unknown-command', { command: pos.join(' ') }));
  } catch (e) {
    if (e instanceof UsageError) {
      err(`riskfant: ${plain(e.message)}\n`);
      return EXIT.invalid;
    }
    if (e instanceof InputError) {
      err(`riskfant: ${plain(inputErrorMessage(e, ui))}\n`);
      return EXIT.invalid;
    }
    if (e instanceof CatalogError) {
      err(`riskfant: ${plain(e.message)}\n`);
      for (const x of e.errors.slice(0, 20)) err(`  ${plain(x.path)}: ${plain(x.message)}\n`);
      return EXIT.error;
    }
    if (e instanceof SyntaxError) {
      err(`riskfant: ${e.message}\n`);
      return EXIT.invalid;
    }
    err(`riskfant: unexpected error: ${e.stack || e}\n`);
    return EXIT.error;
  }
}
