/**
 * @file export/measure-report-tabular.js
 * Shared, format-neutral projection for module-scoped measure registers.
 *
 * XLSX and DOCX must report the same canonical measure population. This seam
 * resolves one explicit export snapshot (or falls back to the offline store),
 * delegates membership to measure-report-scope.js and exposes deterministic
 * rows/labels without depending on a workbook or OOXML writer.
 */

import { isProfileMeasure } from '../data/threats/profile-control.js';
import { tFor } from '../core/i18n.js';
import { readMeasures } from '../measures/measure-store.js';
import {
  buildSummary,
  projectAssessmentMeasures,
  projectMeasuresForModule,
} from '../measures/measure-report-scope.js';
import { isOverdue } from '../measures/measure-model.js';
import {
  projectMeasureReportForDisclosure,
  resolvePublicMeasureDisclosure,
} from './measure-public-projection.js';
import { exportModuleName, normalizeTableRows } from './tabular-text.js';

const MODULES = new Set(['threat', 'euAiAct', 'gdpr']);

function text(value) {
  if (value === undefined || value === null) return '';
  return String(value);
}

function translated(key, lang, fallback, params) {
  const value = tFor(key, lang, params);
  return value && value !== key ? value : fallback;
}

function localized(lang, de, en) {
  return lang === 'en' ? en : de;
}

function localeTag(lang) {
  return lang === 'en' ? 'en-GB' : 'de-DE';
}

/**
 * Dates in the export locale: a register reads "31.03.2027" in German
 * and "31/03/2027" in English, never the stored ISO form.
 */
export function formatMeasureDate(value, lang) {
  const raw = text(value).trim();
  if (!raw) return '';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const date = new Date(dateOnly ? `${raw}T00:00:00` : raw);
  if (Number.isNaN(date.getTime())) return raw;
  const options = dateOnly
    ? { day: '2-digit', month: '2-digit', year: 'numeric' }
    : { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  try {
    return new Intl.DateTimeFormat(localeTag(lang), options).format(date);
  } catch {
    return raw;
  }
}

function firstArray(...values) {
  for (const value of values) {
    if (Array.isArray(value)) return value;
  }
  return null;
}

/** Resolve the canonical input exactly once for a report build. */
export function resolveMeasureExportItems(opts = {}) {
  const snapshot =
    opts.measureSnapshot && typeof opts.measureSnapshot === 'object' ? opts.measureSnapshot : null;
  if (snapshot && !Array.isArray(snapshot) && snapshot.complete === false) {
    const reason = text(snapshot.unavailableReason) || 'incomplete';
    const error = new Error(`Canonical measures are unavailable for export (${reason}).`);
    error.name = 'MeasureExportUnavailableError';
    error.code = `measure-snapshot-${reason}`;
    throw error;
  }
  const explicit = firstArray(
    opts.measureItems,
    opts.measureSnapshot,
    snapshot?.items,
    snapshot?.measureItems,
    snapshot?.measures?.items,
  );
  if (explicit) return explicit;
  const stored = readMeasures();
  return Array.isArray(stored) ? stored : [];
}

function snapshotValue(opts, key) {
  const snapshot =
    opts.measureSnapshot && typeof opts.measureSnapshot === 'object' ? opts.measureSnapshot : null;
  return opts[key] ?? snapshot?.[key] ?? snapshot?.scope?.[key] ?? snapshot?.measures?.scope?.[key];
}

function snapshotScopeValue(opts, key) {
  const snapshot =
    opts.measureSnapshot && typeof opts.measureSnapshot === 'object' ? opts.measureSnapshot : null;
  const explicitKey = key === 'assessmentId' ? 'measureAssessmentId' : 'measureSystemId';
  return (
    opts[explicitKey] ??
    snapshot?.[key] ??
    snapshot?.scope?.[key] ??
    snapshot?.measures?.scope?.[key]
  );
}

/**
 * Build one authoritative module projection. `measureItems` can be supplied by
 * a frozen export snapshot; interactive offline exports fall back to the
 * canonical store. `asOf` is always explicit to keep overdue derivation stable.
 */
export function buildModuleMeasureReport(module, opts = {}) {
  if (!MODULES.has(module)) throw new Error(`[rkf export] unsupported measure module: ${module}`);
  const asOf = snapshotValue(opts, 'asOf') ?? opts.now ?? new Date();
  const scopeOptions = {
    module,
    asOf,
    // Formal reports fail closed on conflicting duplicate IDs. Callers may
    // explicitly relax this only for diagnostic/preflight views.
    strict: opts.measureStrict !== false,
  };
  const assessmentId = snapshotScopeValue(opts, 'assessmentId');
  const systemId = snapshotScopeValue(opts, 'systemId');
  if (assessmentId != null && text(assessmentId).trim()) {
    scopeOptions.assessmentId = text(assessmentId).trim();
  }
  if (systemId != null && text(systemId).trim()) scopeOptions.systemId = text(systemId).trim();
  const snapshot =
    opts.measureSnapshot && typeof opts.measureSnapshot === 'object' ? opts.measureSnapshot : null;
  const frozenProjection = snapshot?.byModule?.[module];
  const projection =
    frozenProjection && Array.isArray(frozenProjection.items)
      ? frozenProjection
      : projectMeasuresForModule(resolveMeasureExportItems(opts), scopeOptions);
  return {
    ...projection,
    availability: {
      complete: snapshot?.complete !== false,
      unavailableReason:
        snapshot?.complete === false ? snapshot.unavailableReason || 'unknown' : null,
    },
  };
}

/**
 * Measures of the register without a link to a threat, an obligation or a checkpoint. They belong to no
 * module, so the module registers leave them out; the reports of the AI Risk Check list them in a
 * section of their own. `items` is empty when every measure is linked.
 */
export function buildUnlinkedMeasureReport(opts = {}) {
  const trimmed = (key) => text(snapshotScopeValue(opts, key)).trim() || undefined;
  const projection = projectAssessmentMeasures(resolveMeasureExportItems(opts), {
    asOf: snapshotValue(opts, 'asOf') ?? opts.now ?? new Date(),
    strict: opts.measureStrict !== false,
    assessmentId: trimmed('assessmentId'),
    systemId: trimmed('systemId'),
  });
  const items = projection.unscopedItems;
  return {
    items,
    summary: buildSummary(items),
    diagnostics: [],
    sourceCount: projection.sourceCount,
    projectedCount: items.length,
    scope: projection.scope,
    availability: { complete: true, unavailableReason: null },
  };
}

/** Heading of the section for measures without a link. */
export function unlinkedMeasuresTitle(lang) {
  return translated(
    'export.measures.unlinked',
    lang,
    localized(lang, 'Weitere Maßnahmen ohne Verknüpfung', 'Further measures without a link'),
  );
}

export function measureStatusLabel(status, lang) {
  const raw = text(status).trim();
  return translated(`measures.status.${raw}`, lang, raw);
}

export function measurePriorityLabel(priority, lang) {
  const raw = text(priority).trim();
  return raw ? translated(`measures.priority.${raw}`, lang, raw) : '';
}

export function measureOriginLabel(origin, lang) {
  const raw = isProfileMeasure({ origin }) ? 'profile' : text(origin?.type ?? origin).trim();
  return raw ? translated(`measures.origin.${raw}`, lang, raw) : '';
}

export function measureOwnerRoleLabel(role, lang) {
  const raw = text(role).trim();
  return raw ? translated(`measures.ownerRole.${raw}`, lang, raw) : '';
}

export function measureVerificationResultLabel(result, lang) {
  const raw = text(result).trim();
  return raw ? translated(`measures.verificationResult.${raw}`, lang, raw) : '';
}

export function yesNoLabel(value, lang) {
  return translated(
    value ? 'export.docx.common.yes' : 'export.docx.common.no',
    lang,
    value ? localized(lang, 'Ja', 'Yes') : localized(lang, 'Nein', 'No'),
  );
}

/** The one module name per check, shared with every other export. */
export function measureModuleLabel(module, lang) {
  return exportModuleName(module, lang);
}

/** Measure-reference metadata is intentionally absent from exported files. */
export function measureModuleReferences(item, module, lang = 'de') {
  void item;
  void module;
  void lang;
  return '';
}

function commonColumns(lang) {
  return [
    ['id', translated('export.measures.id', lang, 'ID'), 28],
    ['title', translated('measures.field.title', lang, localized(lang, 'Titel', 'Title')), 36],
    [
      'description',
      translated(
        'measures.field.description',
        lang,
        localized(lang, 'Beschreibung', 'Description'),
      ),
      52,
    ],
    ['status', translated('measures.field.status', lang, 'Status'), 18],
    [
      'priority',
      translated('measures.field.priority', lang, localized(lang, 'Priorität', 'Priority')),
      14,
    ],
    [
      'overdue',
      translated('export.measures.overdue', lang, localized(lang, 'Überfällig', 'Overdue')),
      12,
    ],
    [
      'owner',
      translated('measures.field.owner', lang, localized(lang, 'Verantwortlich', 'Owner')),
      24,
    ],
    [
      'ownerRole',
      translated('export.measures.ownerRole', lang, localized(lang, 'Rolle', 'Role')),
      22,
    ],
    [
      'ownerEmail',
      translated(
        'export.measures.ownerEmail',
        lang,
        localized(lang, 'Owner-E-Mail', 'Owner email'),
      ),
      28,
    ],
    [
      'dueDate',
      translated('measures.field.dueDate', lang, localized(lang, 'Fällig', 'Due date')),
      14,
    ],
    [
      'origin',
      translated('measures.field.origin', lang, localized(lang, 'Herkunft', 'Origin')),
      24,
    ],
  ];
}

function auditColumns(lang) {
  return [
    // Export-own labels: register field names such as "AI inventory object" are not
    // part of the offline vocabulary.
    ['assessmentId', localized(lang, 'Assessment-Kennung', 'Assessment ID'), 28],
    ['systemId', localized(lang, 'System-Kennung', 'System ID'), 24],
    [
      'riskAcceptedBy',
      translated(
        'measures.field.riskAcceptedBy',
        lang,
        localized(lang, 'Akzeptiert von', 'Accepted by'),
      ),
      22,
    ],
    [
      'riskAcceptanceReason',
      translated(
        'measures.field.riskAcceptanceReason',
        lang,
        localized(lang, 'Akzeptanzbegründung', 'Acceptance reason'),
      ),
      44,
    ],
    [
      'riskAcceptedAt',
      translated(
        'export.measures.riskAcceptedAt',
        lang,
        localized(lang, 'Akzeptiert am', 'Accepted at'),
      ),
      24,
    ],
    [
      'createdAt',
      translated('export.measures.createdAt', lang, localized(lang, 'Angelegt am', 'Created at')),
      24,
    ],
    [
      'createdBy',
      translated('export.measures.createdBy', lang, localized(lang, 'Angelegt von', 'Created by')),
      22,
    ],
    [
      'updatedAt',
      translated(
        'export.measures.updatedAt',
        lang,
        localized(lang, 'Aktualisiert am', 'Updated at'),
      ),
      24,
    ],
  ];
}
function valueFor(item, key, lang) {
  switch (key) {
    case 'id':
      return text(item?.id);
    case 'title':
      return text(item?.title);
    case 'description':
      return text(item?.description);
    case 'status':
      return measureStatusLabel(item?.status, lang);
    case 'priority':
      return measurePriorityLabel(item?.priority, lang);
    case 'overdue':
      // An implemented measure past its date still counts as overdue (release
      // rule), but what is due is the effectiveness review, not the
      // implementation; the cell says so instead of a bare "Ja" next to
      // "Umgesetzt" (same reading as the interface).
      if (item?.reportScope?.isOverdue === true && item?.status === 'implemented')
        return translated(
          'export.measures.overdueReviewDue',
          lang,
          localized(lang, 'Ja, Wirksamkeitsprüfung fällig', 'Yes, effectiveness review due'),
        );
      return yesNoLabel(item?.reportScope?.isOverdue === true, lang);
    case 'owner':
      return text(item?.owner?.name || item?.owner?.email || item?.owner?.userId);
    case 'ownerRole':
      return measureOwnerRoleLabel(item?.owner?.role, lang);
    case 'ownerEmail':
      return text(item?.owner?.email);
    case 'dueDate':
      return formatMeasureDate(item?.dueDate, lang);
    case 'origin':
      return measureOriginLabel(item?.origin, lang);
    case 'assessmentId':
      return text(item?.assessmentId);
    case 'systemId':
      return text(item?.systemId);
    case 'riskAcceptedBy':
      return text(item?.riskAcceptance?.acceptedBy);
    case 'riskAcceptanceReason':
      return text(item?.riskAcceptance?.reason);
    case 'riskAcceptedAt':
      return formatMeasureDate(item?.riskAcceptance?.acceptedAt, lang);
    case 'createdAt':
      return formatMeasureDate(item?.createdAt, lang);
    case 'createdBy':
      return text(item?.createdBy);
    case 'updatedAt':
      return formatMeasureDate(item?.updatedAt, lang);
    default:
      return '';
  }
}

/**
 * Plain register matrix used by all three XLSX builders and focused tests. Without `module` it is the
 * register of the measures without a link.
 */
export function buildMeasureRegisterMatrix(
  report,
  { module, lang = 'de', public: publicMode = false } = {},
) {
  const effectivePublic = resolvePublicMeasureDisclosure({ public: publicMode });
  const disclosureReport = projectMeasureReportForDisclosure(report, { public: effectivePublic });
  const allColumns = [...commonColumns(lang), ...auditColumns(lang)];
  const publicKeys = new Set(['id', 'title', 'status', 'priority', 'overdue', 'dueDate', 'origin']);
  const columns = effectivePublic ? allColumns.filter(([key]) => publicKeys.has(key)) : allColumns;
  const items = Array.isArray(disclosureReport?.items) ? disclosureReport.items : [];
  const summary = disclosureReport?.summary || {};
  const title = translated(
    'export.measures.register',
    lang,
    localized(lang, 'Angelegte Maßnahmen', 'Registered measures'),
  );
  const summaryText = translated(
    'export.measures.summary',
    lang,
    localized(
      lang,
      'Gesamt {total}, überfällig {overdue}, abgeschlossen {terminal}',
      'Total {total}, overdue {overdue}, completed {terminal}',
    ),
    {
      total: Number(summary.total) || 0,
      overdue: Number(summary.overdue) || 0,
      terminal: Number(summary.terminal) || 0,
    },
  );
  return {
    columns,
    title: module
      ? `${title} ${localized(lang, 'im', 'in the')} ${measureModuleLabel(module, lang)} (${summaryText})`
      : `${unlinkedMeasuresTitle(lang)} (${summaryText})`,
    headers: columns.map(([, label]) => label),
    rows: items.map((item) => columns.map(([key]) => valueFor(item, key, lang))),
    emptyText:
      disclosureReport?.availability?.complete === false
        ? translated(
            'export.measures.unavailable',
            lang,
            localized(
              lang,
              'Der Maßnahmenbestand konnte nicht vollständig geladen werden.',
              'The measures population could not be loaded completely.',
            ),
          )
        : translated(
            'export.measures.emptyModule',
            lang,
            localized(
              lang,
              'Keine angelegten Maßnahmen für dieses Modul.',
              'No registered measures for this module.',
            ),
          ),
  };
}

export function buildMeasureHistoryMatrix(report, { lang = 'de' } = {}) {
  const headers = [
    translated('export.measures.id', lang, 'ID'),
    translated('export.measures.historyAt', lang, localized(lang, 'Zeitpunkt', 'Timestamp')),
    translated('export.measures.historyType', lang, localized(lang, 'Ereignis', 'Event')),
    translated('export.measures.historyActor', lang, localized(lang, 'Akteur', 'Actor')),
    translated('export.measures.historyFrom', lang, localized(lang, 'Von Status', 'From status')),
    translated('export.measures.historyTo', lang, localized(lang, 'Zu Status', 'To status')),
    translated('export.measures.historyNote', lang, localized(lang, 'Notiz', 'Note')),
  ];
  const rows = [];
  const exportSafe = projectMeasureReportForDisclosure(report, { public: false });
  for (const item of Array.isArray(exportSafe?.items) ? exportSafe.items : []) {
    for (const entry of Array.isArray(item?.history) ? item.history : []) {
      rows.push([
        text(item.id),
        formatMeasureDate(entry.at, lang),
        text(entry.type),
        text(entry.actor),
        measureStatusLabel(entry.from, lang),
        measureStatusLabel(entry.to, lang),
        text(entry.note),
      ]);
    }
  }
  return { headers, rows };
}

export function buildMeasureCommentsMatrix(report, { lang = 'de' } = {}) {
  const headers = [
    translated('export.measures.id', lang, 'ID'),
    translated('export.measures.commentId', lang, localized(lang, 'Kommentar-ID', 'Comment ID')),
    translated('export.measures.commentAuthor', lang, localized(lang, 'Autor', 'Author')),
    translated(
      'export.measures.commentCreatedAt',
      lang,
      localized(lang, 'Erstellt am', 'Created at'),
    ),
    translated('export.measures.commentBody', lang, localized(lang, 'Kommentar', 'Comment')),
  ];
  const rows = [];
  const exportSafe = projectMeasureReportForDisclosure(report, { public: false });
  for (const item of Array.isArray(exportSafe?.items) ? exportSafe.items : []) {
    for (const comment of Array.isArray(item?.comments) ? item.comments : []) {
      rows.push([
        text(item.id),
        text(comment.id),
        text(comment.author),
        formatMeasureDate(comment.createdAt, lang),
        text(comment.body),
      ]);
    }
  }
  return { headers, rows };
}

/**
 * Readable scope block embedded in every standalone human/tabular artifact
 * (XLSX sheet, CSV block, Word key/value list). It answers which measures the
 * file covers, in words a reader can check against the register: the
 * internal policy id, policy version, scope rule token, snapshot hash and raw
 * diagnostics JSON stay in the evidence package and the project file.
 */
export function buildMeasureScopeMetadataRows(
  report,
  { module, lang = 'de', measureSnapshot = null, public: publicMode = false } = {},
) {
  const effectivePublic = resolvePublicMeasureDisclosure({ public: publicMode });
  const disclosureReport = projectMeasureReportForDisclosure(report, { public: effectivePublic });
  const items = Array.isArray(disclosureReport?.items) ? disclosureReport.items : [];
  const scope = disclosureReport?.scope || {};
  const labels = {
    title: localized(lang, 'Umfang der Maßnahmen', 'Scope of the measures'),
    module: localized(lang, 'Modul', 'Module'),
    asOf: localized(lang, 'Stichtag', 'Cut-off date'),
    assessmentId: localized(lang, 'Assessment-Kennung', 'Assessment ID'),
    sourceCount: localized(lang, 'Angelegte Maßnahmen insgesamt', 'Registered measures in total'),
    scopedSourceCount: localized(
      lang,
      'Davon diesem Assessment zugeordnet',
      'Of which assigned to this assessment',
    ),
    excludedCount: localized(
      lang,
      'Nicht diesem Assessment zugeordnet',
      'Not assigned to this assessment',
    ),
    moduleCount: localized(lang, 'In diesem Modul', 'In this module'),
  };
  const sourceCount = effectivePublic
    ? Number(disclosureReport?.sourceCount) || 0
    : Array.isArray(measureSnapshot?.items)
      ? measureSnapshot.items.length
      : Number(disclosureReport?.sourceCount) || 0;
  const counts = [
    [labels.sourceCount, sourceCount],
    [labels.scopedSourceCount, Number(scope.scopedSourceCount) || 0],
    [labels.excludedCount, Number(scope.excludedCount) || 0],
    [labels.moduleCount, items.length],
  ];
  const head = [
    [labels.title, ''],
    [labels.module, measureModuleLabel(module, lang)],
  ];
  if (effectivePublic) return [...head, ...counts];
  const asOf = formatMeasureDate(measureSnapshot?.asOf || scope.asOf || '', lang);
  const assessmentId = text(measureSnapshot?.assessmentId || scope.assessmentId || '');
  return [
    ...head,
    ...(asOf ? [[labels.asOf, asOf]] : []),
    ...(assessmentId ? [[labels.assessmentId, assessmentId]] : []),
    ...counts,
  ];
}

/** A second logical CSV table; the first table keeps its column contract. */
export function buildMeasureCsvRows(
  report,
  { module, lang = 'de', measureSnapshot = null, public: publicMode = false } = {},
) {
  const effectivePublic = resolvePublicMeasureDisclosure({ public: publicMode });
  const disclosureReport = projectMeasureReportForDisclosure(report, { public: effectivePublic });
  const fullRegister = buildMeasureRegisterMatrix(disclosureReport, {
    module,
    lang,
    public: effectivePublic,
  });
  const headers = fullRegister.headers;
  const rows = fullRegister.rows;
  const dataRows = rows.length ? rows : [[fullRegister.emptyText]];
  return normalizeTableRows(
    [
      ...buildMeasureScopeMetadataRows(disclosureReport, {
        module,
        lang,
        measureSnapshot,
        public: effectivePublic,
      }),
      [],
      headers,
      ...dataRows,
    ],
    lang,
  );
}

/** CSV block of the measures without a link; no rows when there are none. */
export function buildUnlinkedMeasureCsvRows(report, { lang = 'de', public: publicMode = false } = {}) {
  if (!report?.items?.length) return [];
  const matrix = buildMeasureRegisterMatrix(report, { lang, public: publicMode });
  return normalizeTableRows([[matrix.title], matrix.headers, ...matrix.rows], lang);
}

/**
 * CSV rows of the measures register view (all measures of the open
 * assessment, across modules). Same labels, status texts and date formats as
 * the module registers above, never field keys as headers or raw status,
 * priority and ISO values. `options.originOf` and `options.linksText` let the
 * interface supply its own origin and link wording.
 */
export function buildMeasureListCsvRows(
  items,
  {
    lang = 'de',
    titleOf,
    originOf,
    linksText,
    assessmentId = '',
    systemId = '',
    asOf = new Date(),
  } = {},
) {
  const L = (de, en) => localized(lang, de, en);
  const headers = [
    translated('export.measures.id', lang, L('Maßnahmen-ID', 'Measure ID')),
    translated('measures.field.title', lang, L('Titel', 'Title')),
    translated('measures.field.status', lang, 'Status'),
    translated('measures.field.origin', lang, L('Herkunft', 'Origin')),
    translated('measures.field.owner', lang, L('Verantwortlich', 'Owner')),
    translated('measures.field.dueDate', lang, L('Fällig', 'Due date')),
    translated('measures.field.priority', lang, L('Priorität', 'Priority')),
    L('Verknüpfungen', 'Links'),
    L('Assessment-Kennung', 'Assessment ID'),
    L('System-Kennung', 'System ID'),
    translated('export.measures.externalNumber', lang, L('Externe Nummer', 'External number')),
    translated('export.measures.updatedAt', lang, L('Aktualisiert am', 'Updated at')),
    translated('export.measures.overdue', lang, L('Überfällig', 'Overdue')),
  ];
  const rows = (Array.isArray(items) ? items : []).map((item) => [
    text(item?.id),
    text(typeof titleOf === 'function' ? titleOf(item) : item?.title),
    measureStatusLabel(item?.status, lang),
    measureOriginLabel(typeof originOf === 'function' ? originOf(item) : item?.origin, lang),
    text(item?.owner?.name || item?.owner?.email || ''),
    formatMeasureDate(item?.dueDate, lang),
    measurePriorityLabel(item?.priority, lang),
    typeof linksText === 'function' ? text(linksText(item)) : '',
    // The offline register stores neither ID on a measure; the open assessment and its
    // system fill the columns (the same assessment ID as the file name and the reports).
    text(item?.assessmentId) || text(assessmentId),
    text(item?.systemId) || text(systemId),
    text(item?.external?.number),
    formatMeasureDate(item?.updatedAt, lang),
    valueFor({ ...item, reportScope: { isOverdue: isOverdue(item, asOf.getTime()) } }, 'overdue', lang),
  ]);
  return normalizeTableRows([headers, ...rows], lang);
}

export function measureReportText(key, lang, fallback, params) {
  return translated(key, lang, fallback, params);
}
