/**
 * @file src/portfolio/portfolio-page.js
 * @module portfolio/portfolio-page
 *
 * Portfolio overview page. Rendered as a fixed-position overlay and shown
 * through the body class `is-portfolio-mode`; in project mode the overlay
 * stays in the DOM and is hidden by CSS.
 *
 * Row columns:
 *   Name | Threats | EU AI Act | GDPR | Changed | Package | Actions
 *
 * The page is a pure consumer of the portfolio store. Rows use project meta
 * fields; only the version label is read live from each snapshot
 * (computeVersionFromSnapshot).
 *
 * Every visible string resolves through `pt(key, fallback, params)` from
 * `./i18n-portfolio.js`. The page subscribes to `language-changed` on the
 * core event bus so a language switch redraws the table without a reload.
 * Actions (`data-action="portfolio…"`) are registered in
 * `./portfolio-actions.js`.
 */

import './portfolio-page.css';
import { on } from '../core/events.js';
import { listProjectsStrict, loadSnapshotFor } from './projects-store.js';
import { computeVersionFromSnapshot } from './progress-extract.js';
import { pt } from './i18n-portfolio.js';
import { isPortfolioStorageKey, PACK_STATUS, derivePackStatus } from './constants.js';
// getDefaultCatalog() returns the bundled catalogue version, independent of a
// catalogue uploaded at runtime (getCatalog() vs. getDefaultCatalog() in
// data/threats/index.js).
import { getDefaultCatalog } from '../data/threats/index.js';

const OVERLAY_ID = 'rkf-portfolio-overlay';
const PORTFOLIO_HEALTH_CHANGED_EVENT = 'rkf:portfolio-project-health-changed';
let _languageListenerAttached = false;
let _healthListenerAttached = false;
let _pendingHighlightProjectId = null;
const _strictProfilePresentation = new Map();
let _strictProfileRefreshInFlight = null;
let _strictProfileRefreshPending = false;
let _customizationTemplatePresentation = null;

// ── HTML escape ─────────────────────────────────────────────────────────────
// Local helper; the page imports no sanitizer module.
function escHtml(s) {
  return String(s == null ? '' : s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function workspaceText(de, en) {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? en : de;
  } catch {
    return de;
  }
}

function localisedProfileName(profile) {
  const value = profile?.displayName;
  if (typeof value === 'string') return value.trim();
  if (!value || typeof value !== 'object') return String(profile?.profileId || '').trim();
  const language = window.__RKF_I18N__?.currentLanguage === 'en' ? 'en' : 'de';
  return String(value[language] || value.de || value.en || profile?.profileId || '').trim();
}

function presentationFromStrictInspection(inspection) {
  const sourceProfile = inspection?.pin?.valid
    ? inspection.pin.profile
    : inspection?.embedded?.valid
      ? inspection.embedded.profile
      : null;
  const identity = sourceProfile
    ? {
        name:
          localisedProfileName(sourceProfile) ||
          pt('portfolio.profile.unnamed', 'Unbenanntes Profil'),
        version: String(sourceProfile.profileVersion || '').trim(),
        fingerprint: String(sourceProfile.provenance?.fingerprint || '').trim(),
      }
    : {};
  if (inspection?.state === 'unassigned') {
    return {
      kind: 'standard',
      state: 'unassigned',
      reason: inspection.reason,
      label: pt('portfolio.profile.standard', 'Standardprofil'),
    };
  }
  if (inspection?.state === 'consistent') {
    return sourceProfile
      ? {
          kind: 'assigned',
          state: 'consistent',
          reason: inspection.reason,
          ...identity,
          label: pt('portfolio.profile.fixed', 'Fixierter Profilstand'),
        }
      : {
          kind: 'standard',
          state: 'unassigned',
          reason: inspection.reason,
          label: pt('portfolio.profile.standard', 'Standardprofil'),
        };
  }
  if (inspection?.state === 'repairable') {
    return {
      // Safe, idempotent repairs of the derived copy happen automatically before
      // runtime. Keep the assessment-bound identity visible without asking
      // the user to resolve a technical derived-copy difference.
      kind: 'assigned',
      state: 'repairable',
      reason: inspection.reason,
      ...identity,
      label: pt('portfolio.profile.fixed', 'Fixierter Profilstand'),
    };
  }
  return {
    kind: 'review-required',
    state: inspection?.state === 'invalid' ? 'invalid' : 'needs-resolution',
    reason: inspection?.reason || 'invalid-project-snapshot',
    ...identity,
    label: pt('portfolio.profile.reviewRequired', 'Prüfung erforderlich'),
  };
}

async function refreshStrictProfilePresentations(projects) {
  if (_strictProfileRefreshInFlight) {
    _strictProfileRefreshPending = true;
    return;
  }
  _strictProfileRefreshInFlight = Promise.all([
    import('./customization-project.js'),
    import('../controls/control-library-store.js'),
  ])
    .then(([mod, profileStore]) => {
      if (typeof mod.inspectProjectCustomizationState !== 'function') return false;
      let changed = false;
      for (const project of projects) {
        const next = presentationFromStrictInspection(
          mod.inspectProjectCustomizationState(project.id),
        );
        const before = _strictProfilePresentation.get(project.id);
        if (JSON.stringify(before) !== JSON.stringify(next)) {
          _strictProfilePresentation.set(project.id, next);
          changed = true;
        }
      }
      const templateStatus = profileStore.getCustomizationProfileStatus({ scope: 'portfolio' });
      const nextTemplatePresentation = templateStatus.ok
        ? { state: 'valid' }
        : templateStatus.reason === 'not-configured'
          ? { state: 'empty' }
          : { state: 'review-required', reason: templateStatus.reason };
      if (
        JSON.stringify(_customizationTemplatePresentation) !==
        JSON.stringify(nextTemplatePresentation)
      ) {
        _customizationTemplatePresentation = nextTemplatePresentation;
        changed = true;
      }
      return changed;
    })
    .catch((error) => {
      console.warn('[portfolio] strict profile presentation unavailable:', error);
      return false;
    });
  const changed = await _strictProfileRefreshInFlight;
  _strictProfileRefreshInFlight = null;
  if (changed) renderPortfolio({ strictProfileRefresh: false });
  if (_strictProfileRefreshPending) {
    _strictProfileRefreshPending = false;
    renderPortfolio();
  }
}

function importButtonLabel() {
  return pt('portfolio.importPackage', workspaceText('Assessment-Paket importieren', 'Import package'));
}

function importButtonAria() {
  return pt(
        'portfolio.importPackageAria',
        workspaceText(
          'Assessment-Paket oder klassischen Assessment-Export importieren',
          'Import an assessment package or classic assessment export',
        ),
      );
}

// ── Formatters ──────────────────────────────────────────────────────────────
/**
 * Formats an ISO timestamp as a relative time in the current language
 * (through `pt()`). Plural forms use dedicated keys (`.one` / `.other`) so
 * languages with other plural rules render correctly.
 */
function fmtRelative(iso) {
  if (!iso) return '-';
  try {
    const then = new Date(iso).getTime();
    const now = Date.now();
    const diff = Math.max(0, now - then);
    const m = Math.round(diff / 60000);
    if (m < 1) return pt('portfolio.time.justNow', 'gerade eben');
    if (m < 60) return pt('portfolio.time.minAgo', 'vor {n} Min.', { n: m });
    const h = Math.round(m / 60);
    if (h < 24) {
      return h === 1
        ? pt('portfolio.time.hourAgo.one', 'vor {n} Std.', { n: h })
        : pt('portfolio.time.hourAgo.other', 'vor {n} Std.', { n: h });
    }
    const d = Math.round(h / 24);
    if (d < 7) {
      return d === 1
        ? pt('portfolio.time.dayAgo.one', 'vor {n} Tag', { n: d })
        : pt('portfolio.time.dayAgo.other', 'vor {n} Tagen', { n: d });
    }
    const w = Math.round(d / 7);
    if (w < 5) {
      return w === 1
        ? pt('portfolio.time.weekAgo.one', 'vor {n} Woche', { n: w })
        : pt('portfolio.time.weekAgo.other', 'vor {n} Wochen', { n: w });
    }
    // Entries older than five weeks use the browser's default date format.
    return new Date(iso).toLocaleDateString();
  } catch {
    return '-';
  }
}

// The bundled catalogue version does not change within a session (uploads
// replace only the active catalogue). Called directly instead of cached so a
// test can replace it through a module mock without a reset hook.
function bundledCatalogVersion() {
  return getDefaultCatalog()?.version || null;
}

/**
 * Package status of a portfolio row: compares the catalogue version pinned at
 * the last save (`p.catalogVersion`) with the bundled version. A project
 * without a pin yields `unknown` (neutral, no alarm); see
 * constants.js::derivePackStatus.
 * @param {object} p portfolio project meta
 * @returns {'current'|'outdated'|'unknown'}
 */
function packStatusOf(p) {
  return derivePackStatus(p?.catalogVersion, bundledCatalogVersion());
}

function packLabel(status) {
  if (status === PACK_STATUS.OUTDATED) return pt('portfolio.pack.outdated', 'Veraltet');
  if (status === PACK_STATUS.UNKNOWN) return pt('portfolio.pack.unknown', 'Unbekannt');
  return pt('portfolio.pack.current', 'Aktuell');
}

/** Short tooltip per package status that explains what the status means. */
function packTooltip(status) {
  if (status === PACK_STATUS.OUTDATED) {
    return pt(
      'portfolio.pack.outdatedTooltip',
      'Neuere Bedrohungskatalog-Version verfügbar · Neubewertung der Bedrohungsauswahl empfohlen.',
    );
  }
  if (status === PACK_STATUS.UNKNOWN) {
    return pt(
      'portfolio.pack.unknownTooltip',
      'Katalogstand unbekannt · wird beim nächsten Speichern gesetzt.',
    );
  }
  return pt(
    'portfolio.pack.currentTooltip',
    'Assessment ist gegen die aktuell ausgelieferte Bedrohungskatalog-Version gespeichert.',
  );
}

function statusLabel(s) {
  if (s === 'complete') return pt('portfolio.status.complete', 'Abgeschlossen');
  if (s === 'partial') return pt('portfolio.status.partial', 'Teilweise');
  return pt('portfolio.status.not_started', 'Nicht gestartet');
}

function statusClass(s) {
  if (s === 'complete') return 'status-ok';
  if (s === 'partial') return 'status-partial';
  return 'status-pending';
}

function progressPctClass(pct) {
  const safePct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return `threat-progress-fill threat-progress-${safePct}`;
}

// ── Row rendering ───────────────────────────────────────────────────────────
function renderThreatsCell(p) {
  const pct = Math.max(
    0,
    Math.min(100, p.threatsTotal ? Math.round((p.threatsReviewed / p.threatsTotal) * 100) : 0),
  );
  // 'unknown' (no catalogue pin) uses the neutral 'current' look: no alarm
  // without a reliable signal.
  const cls =
    packStatusOf(p) === PACK_STATUS.OUTDATED ? 'threat-bar outdated' : 'threat-bar current';
  return `
      <div class="cell-threats">
      <div class="threats-count">${escHtml(String(p.threatsReviewed))}<span class="divider">/</span>${escHtml(String(p.threatsTotal))}</div>
      <div class="${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${escHtml(pt('portfolio.threatsProgressAria', 'Threats decided'))}">
        <span class="${progressPctClass(pct)}"></span>
      </div>
    </div>`;
}

function renderStatusCell(s) {
  // Overflow contract: the pill truncates instead of overflowing
  // (components.css); the full text is in the title.
  const label = statusLabel(s);
  return `<span class="status-pill ${statusClass(s)}" title="${escHtml(label)}">${escHtml(label)}</span>`;
}

function renderPackCell(p) {
  const status = packStatusOf(p);
  return `<span class="pack-pill pack-${escHtml(status)}" title="${escHtml(packTooltip(status))}">${escHtml(packLabel(status))}</span>`;
}

function displayProjectName(name) {
  const value = String(name || '').trim();
  if (value === 'Neues Vorhaben' || value === 'New project') {
    return pt('portfolio.untitledProject', 'Neues Assessment');
  }
  return value || pt('portfolio.untitledProject', 'Neues Assessment');
}

function profileBadgeLabel(profile) {
  if (profile.kind === 'standard') return profile.label;
  const version = profile.version
    ? pt('portfolio.profile.version', 'v{version}', { version: profile.version })
    : '';
  return [
    pt('portfolio.profile.prefix', 'Profil:'),
    profile.name || pt('portfolio.profile.unnamed', 'Unbenanntes Profil'),
    version,
    pt('portfolio.profile.fixedShort', 'fixiert'),
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(': ·', ':');
}

function profileStateOf(profile) {
  if (!profile) return '';
  if (profile.state) return profile.state;
  if (profile.kind === 'assigned') return 'consistent';
  if (profile.kind === 'standard') return 'unassigned';
  if (profile.kind === 'update-required') return 'repairable';
  if (
    ['invalid-assessment-autosave', 'invalid-project-snapshot', 'snapshot-json-invalid'].includes(
      profile.reason,
    )
  ) {
    return 'invalid';
  }
  return 'needs-resolution';
}

/**
 * Badges of one row, derived from the project meta: the assessment version,
 * the customization profile, the EU AI Act risk class and GPAI marker (meta
 * fields `riskClass` / `isGPAI`, see `progress-extract.js`) and the storage
 * mode. Free-form `p.tags` are not shown.
 *
 * Returns render records {label, aria, cls} so the ARIA text and the CSS
 * variant are controlled separately.
 *
 * @param {object} p project meta
 * @returns {Array<{label:string, aria:string, cls:string}>}
 */
function deriveProjectBadges(p, profile = null) {
  const out = [];

  // 0) Assessment version (e.g. "v1.2"), a neutral tag below the name.
  //    Default "v1.0" for project records without a `version` field.
  const version = typeof p.version === 'string' && p.version.trim() ? p.version.trim() : 'v1.0';
  out.push({
    label: version,
    aria: pt('portfolio.tag.versionAria', 'Assessment version: {v}', { v: version }),
    cls: 'tag-version',
  });

  if (profile) {
    const hasReadableAssignment =
      profile.kind === 'standard' ||
      profile.kind !== 'review-required' ||
      Boolean(profile.name || profile.version);
    if (hasReadableAssignment) {
      out.push({
        label: profileBadgeLabel(profile),
        aria:
          profile.kind === 'standard'
            ? pt(
                'portfolio.profile.standardAria',
                'Assessment-Profil: ausgeliefertes Standardprofil',
              )
            : pt(
                'portfolio.profile.assignedAria',
                'Assessment-Profil: {name}, Version {version}, als eigener Stand fixiert',
                { name: profile.name || '–', version: profile.version || '–' },
              ),
        cls: profile.kind === 'standard' ? 'profile-standard' : 'profile-assigned',
        dataRole: 'profile-assignment',
      });
    }
    if (profile.kind === 'update-required' || profile.kind === 'review-required') {
      out.push({
        label: profile.label,
        aria:
          profile.kind === 'update-required'
            ? pt(
                'portfolio.profile.updateRequiredAria',
                'Assessment kann erst nach einer sicheren Kompatibilitätsaktualisierung geöffnet werden',
              )
            : pt(
                'portfolio.profile.reviewRequiredAria',
                'Assessment-Profil muss vor dem Öffnen geprüft werden',
              ),
        cls:
          profile.kind === 'update-required'
            ? 'profile-update-required'
            : 'profile-review-required',
        dataRole: 'profile-health',
      });
    }
  }

  const riskClass = p.riskClass === 'unacceptable' ? 'prohibited' : p.riskClass;

  // 1) Risk class (only when the EU AI Act wizard has finished)
  if (riskClass === 'prohibited') {
    out.push({
      label: pt(
        'portfolio.riskClass.prohibited',
        pt('portfolio.riskClass.unacceptable', 'Verboten'),
      ),
      aria: pt(
        'portfolio.riskClass.ariaProhibited',
        pt('portfolio.riskClass.ariaUnacceptable', 'EU-AI-Act-Klassifikation: Verboten (Art. 5)'),
      ),
      cls: 'risk-unacceptable',
    });
  } else if (riskClass === 'high') {
    out.push({
      label: pt('portfolio.riskClass.high', 'Hoch-Risiko'),
      aria: pt('portfolio.riskClass.ariaHigh', 'EU-AI-Act-Klassifikation: Hoch-Risiko'),
      cls: 'risk-high',
    });
  } else if (riskClass === 'limited') {
    out.push({
      label: pt('portfolio.riskClass.limited', 'Begrenztes Risiko'),
      aria: pt('portfolio.riskClass.ariaLimited', 'EU-AI-Act-Klassifikation: Begrenztes Risiko'),
      cls: 'risk-limited',
    });
  } else if (riskClass === 'manufacturerOnly') {
    out.push({
      label: pt('portfolio.riskClass.manufacturerOnly', 'Produkthersteller-Pflichten'),
      aria: pt(
        'portfolio.riskClass.ariaManufacturerOnly',
        'EU-AI-Act-Klassifikation: Produkthersteller-Pflichten',
      ),
      cls: 'risk-manufacturer',
    });
  } else if (riskClass === 'authorisedRepresentative') {
    out.push({
      label: pt('portfolio.riskClass.authorisedRepresentative', 'Bevollmächtigter'),
      aria: pt(
        'portfolio.riskClass.ariaAuthorisedRepresentative',
        'EU-AI-Act-Einordnung: Bevollmächtigten-Mandat',
      ),
      cls: 'risk-authorised',
    });
  } else if (riskClass === 'minimal') {
    out.push({
      label: pt('portfolio.riskClass.minimal', 'Minimales Risiko'),
      aria: pt('portfolio.riskClass.ariaMinimal', 'EU-AI-Act-Klassifikation: Minimales Risiko'),
      cls: 'risk-minimal',
    });
  } else if (riskClass === 'gpaiModel' || riskClass === 'gpaiModelSystemicRisk') {
    const systemic = riskClass === 'gpaiModelSystemicRisk';
    out.push({
      label: systemic
        ? pt('portfolio.riskClass.gpaiModelSystemicRisk', 'KI-Modell mit systemischem Risiko')
        : pt('portfolio.riskClass.gpaiModel', 'KI-Modell mit allgemeinem Verwendungszweck'),
      aria: systemic
        ? pt(
            'portfolio.riskClass.ariaGpaiModelSystemicRisk',
            'EU-AI-Act-Einordnung: KI-Modell mit allgemeinem Verwendungszweck mit systemischem Risiko (Art. 51)',
          )
        : pt(
            'portfolio.riskClass.ariaGpaiModel',
            'EU-AI-Act-Einordnung: KI-Modell mit allgemeinem Verwendungszweck (Art. 53)',
          ),
      cls: 'risk-gpai',
    });
  }

  // 2) GPAI marker (in addition to the class of a system)
  if (p.isGPAI === true && !String(riskClass || '').startsWith('gpaiModel')) {
    out.push({
      label: pt('portfolio.riskClass.gpai', 'GPAI'),
      aria: pt('portfolio.riskClass.ariaGpai', 'General-Purpose-AI-Modell (Art. 51)'),
      cls: 'risk-gpai',
    });
  }

  if (
    (p.workspaceMode === 'local-sync-file' || p.workspaceMode === 'local-encrypted-vault-file')
  ) {
    const encrypted = p.workspaceMode === 'local-encrypted-vault-file';
    const badgeLabel = encrypted
      ? workspaceText('Vault verknüpft', 'Vault linked')
      : workspaceText('Arbeitsdatei verknüpft', 'Working file linked');
    out.push({
      label: badgeLabel,
      aria: p.workspaceFileName ? `${badgeLabel}: ${p.workspaceFileName}` : badgeLabel,
      // Linked working files keep the name stored in the file (no
      // " (Import)" suffix), so equally named entries are told apart by the
      // linked file: shown on hover, announced through the aria label.
      title: p.workspaceFileName ? `${badgeLabel}: ${p.workspaceFileName}` : '',
      cls: encrypted ? 'storage-vault' : 'storage-file',
    });
  } else {
    const badgeLabel = workspaceText('Nur Browser', 'Browser only');
    out.push({
      label: badgeLabel,
      aria: workspaceText(
        'Speichermodus: nur in diesem Browser, keine lokale Arbeitsdatei verknüpft',
        'Storage mode: this browser only, no local working file linked',
      ),
      cls: 'storage-browser',
    });
  }

  return out;
}

function renderRow(p, highlightedProjectId = null) {
  const profile = _strictProfilePresentation.get(p.id) || null;
  const profileState = profileStateOf(profile);
  const profileNeedsAttention =
    profile?.kind === 'update-required' || profile?.kind === 'review-required';
  const pendingOpenId = document.documentElement?.dataset?.portfolioOpenPendingId || '';
  const openingThisProject = pendingOpenId === String(p.id);
  const openingAnyProject = Boolean(pendingOpenId);
  const regularOpenLabel = profileNeedsAttention
    ? pt('portfolio.actions.reviewAndOpen', 'Prüfen und öffnen')
    : pt('portfolio.actions.open', 'Öffnen');
  const openLabel = openingThisProject
    ? pt('portfolio.open.busy', 'Wird geöffnet …')
    : regularOpenLabel;
  const openGuardAttrs = openingAnyProject ? ' disabled data-open-guard-disabled="true"' : '';
  const activeBusyAttr = openingThisProject ? ' aria-busy="true"' : '';
  const moreAria = pt('portfolio.actions.moreAria', 'Assessment-Aktionen');
  const badges = deriveProjectBadges(p, profile);
  const name = displayProjectName(p.name);
  const healthId = profileNeedsAttention ? `portfolio-profile-health-${p.id}` : '';
  // `highlightedProjectId` is a single id or a Set of ids (a bulk import
  // badges every created project).
  const highlighted =
    !!highlightedProjectId &&
    (highlightedProjectId instanceof Set
      ? highlightedProjectId.has(p.id)
      : p.id === highlightedProjectId);
  if (highlighted) {
    const label = workspaceText('Neu importiert', 'Newly imported');
    badges.unshift({
      label,
      aria: label,
      cls: 'tag-new-import',
    });
  }
  return `
    <tr data-project-id="${escHtml(p.id)}"${profileState ? ` data-profile-state="${escHtml(profileState)}"` : ''}${openingThisProject ? ' aria-busy="true"' : ''} class="project-row${highlighted ? ' is-newly-imported' : ''}${profileNeedsAttention ? ' has-profile-attention' : ''}${openingThisProject ? ' is-opening' : ''}">
      <td class="cell-name">
        <button class="name-link" type="button" data-action="portfolioOpen" data-id="${escHtml(p.id)}"${openGuardAttrs}${activeBusyAttr}
                aria-label="${escHtml(`${openLabel}: ${name}`)}"${healthId ? ` aria-describedby="${escHtml(healthId)}"` : ''}>
          ${escHtml(name)}
        </button>
        ${
          badges.length
            ? `<div class="tag-row">${badges.map((b) => `<span class="tag ${escHtml(b.cls)}"${b.dataRole ? ` data-${escHtml(b.dataRole)}` : ''}${b.dataRole === 'profile-health' && healthId ? ` id="${escHtml(healthId)}"` : ''} aria-label="${escHtml(b.aria)}"${b.title ? ` title="${escHtml(b.title)}"` : ''}>${escHtml(b.label)}</span>`).join('')}</div>`
            : ''
        }
      </td>
      ${`<td class="cell-threats-td" data-label="${escHtml(pt('portfolio.col.threats', 'Bedrohungen'))}">${renderThreatsCell(p)}</td>`}
      ${`<td data-label="${escHtml(pt('portfolio.col.eaiAct', 'EU AI Act'))}">${renderStatusCell(p.eaiStatus)}</td>`}
      ${`<td data-label="${escHtml(pt('portfolio.col.gdpr', 'DSGVO-Bearbeitungsstand'))}">${renderStatusCell(p.dsgvoStatus)}</td>`}
      <td class="cell-updated" data-label="${escHtml(pt('portfolio.col.updated', 'Geändert'))}"><time datetime="${escHtml(p.updatedAt || p.createdAt)}">${escHtml(fmtRelative(p.updatedAt || p.createdAt))}</time></td>
      <td data-label="${escHtml(pt('portfolio.col.pack', 'Paket'))}">${renderPackCell(p)}</td>
      <td class="cell-actions">
        <button class="action-btn" type="button" data-action="portfolioOpen" data-id="${escHtml(p.id)}" data-open-label="${escHtml(regularOpenLabel)}"${openGuardAttrs}${activeBusyAttr} title="${escHtml(openLabel)}"${healthId ? ` aria-describedby="${escHtml(healthId)}"` : ''}>${escHtml(openLabel)}</button>
        <button class="action-btn kebab" type="button" data-action="portfolioMenu" data-id="${escHtml(p.id)}"
                aria-haspopup="menu" aria-expanded="false" aria-label="${escHtml(moreAria)}">⋯</button>
      </td>
    </tr>`;
}

function renderEmptyState() {
  const importLabel = importButtonLabel();
  const importAria = importButtonAria();
  // Empty state: the header actions are mirrored here so a first-time user
  // finds them without the header. The primary action creates an
  // assessment; the secondary actions open, import or restore one.
  return `
    <div class="empty-state">
      <div class="empty-state-icon" aria-hidden="true">📋</div>
      <h2>${escHtml(pt('portfolio.empty.title', 'Noch kein Assessment angelegt'))}</h2>
      <p>${escHtml(pt('portfolio.empty.text', 'Legen Sie Ihr erstes AI-Assessment an oder importieren Sie ein bestehendes Assessment.'))}</p>
      <div class="empty-state-actions">
        <button class="primary-btn" type="button" data-action="portfolioNewProject">${escHtml(pt('portfolio.empty.cta', 'Neues Assessment anlegen'))}</button>
        ${
          `<button class="secondary-btn" type="button" data-action="portfolioOpenWorkspaceFile"
                aria-label="${escHtml(workspaceText('Assessment-Arbeitsdatei von einem Laufwerk öffnen', 'Open an assessment working file from a drive'))}">${escHtml(workspaceText('Arbeitsdatei öffnen', 'Open working file'))}</button>`
        }
        <button class="secondary-btn" type="button" data-action="portfolioImport"
                aria-label="${escHtml(importAria)}">${escHtml(importLabel)}</button>
        ${`<button class="secondary-btn" type="button" data-action="portfolioRecoverFile">${escHtml(pt('portfolio.recovery.open', 'Aus Sicherung wiederherstellen'))}</button>`}
        ${
          ''
        }
      </div>
    </div>`;
}

function renderTable(projects, highlightedProjectId = null) {
  return `
    <div class="portfolio-table-wrap" tabindex="0">
    <table class="portfolio-table" role="grid" aria-label="${escHtml(pt('portfolio.pageTitle', 'Übersicht'))}">
      <thead>
        <tr>
          <th scope="col">${escHtml(pt('portfolio.col.name', 'Name'))}</th>
          ${`<th scope="col">${escHtml(pt('portfolio.col.threats', 'Bedrohungen'))}</th>`}
          ${`<th scope="col">${escHtml(pt('portfolio.col.eaiAct', 'EU AI Act'))}</th>`}
          ${`<th scope="col">${escHtml(pt('portfolio.col.gdpr', 'DSGVO-Bearbeitungsstand'))}</th>`}
          <th scope="col">${escHtml(pt('portfolio.col.updated', 'Geändert'))}</th>
          <th scope="col">${escHtml(pt('portfolio.col.pack', 'Paket'))}</th>
          <th scope="col" aria-label="${escHtml(pt('portfolio.col.actions', 'Aktionen'))}"></th>
        </tr>
      </thead>
      <tbody>
        ${projects.map((p) => renderRow(p, highlightedProjectId)).join('')}
      </tbody>
    </table>
    </div>`;
}

function renderPage(projects, highlightedProjectId = null) {
  const total = projects.length;
  const reviewedCount = projects.filter((p) => p.threatsReviewed > 0).length;
  // 'unknown' (no catalogue pin) does not count as outdated: no false alarm
  // without a reliable signal.
  const outdatedCount = projects.filter((p) => packStatusOf(p) === PACK_STATUS.OUTDATED).length;

  // Plural key: one/other variants for "1 assessment" vs "N assessments".
  const subtitleKey = total === 1 ? 'portfolio.subtitle.one' : 'portfolio.subtitle.other';
  const subtitle = pt(
    subtitleKey,
    '{n} Assessments · {reviewed} in Bearbeitung · {outdated} mit Paket-Hinweis',
    { n: total, reviewed: reviewedCount, outdated: outdatedCount },
  );
  const workspaceOpenLabel = workspaceText('Arbeitsdatei öffnen', 'Open working file');
  const workspaceOpenAria = workspaceText(
        'Assessment-Arbeitsdatei von einem Laufwerk öffnen',
        'Open an assessment working file from a drive',
      );
  const importLabel = importButtonLabel();
  const importAria = importButtonAria();
  const customizationTemplateNeedsReview =
    _customizationTemplatePresentation?.state === 'review-required';
  const customizationTemplateAria = customizationTemplateNeedsReview
    ? pt(
        'portfolio.customizationTemplate.reviewRequiredAria',
        'Individualisierungsvorlage öffnen: Der gespeicherte Vorlagenstand ist beschädigt und erfordert eine sichere Klärung',
      )
    : pt(
        'portfolio.customizationTemplate.openAria',
        'Portfolio-Vorlage für neue Assessment-Zuweisungen öffnen',
      );

  return `
    <section class="portfolio-wrap" aria-labelledby="portfolio-title">
      <header class="portfolio-header">
        <div>
          <h1 id="portfolio-title">${escHtml(pt('portfolio.pageTitle', 'Übersicht'))}</h1>
          <p class="subtitle">${escHtml(subtitle)}</p>
        </div>
        <div class="header-actions">
          ${
            `<button class="secondary-btn${customizationTemplateNeedsReview ? ' customization-template-needs-review' : ''}" type="button" data-action="portfolioOpenCustomization"
                  aria-label="${escHtml(customizationTemplateAria)}">
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor"
                 stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 5h12"/><path d="M4 10h12"/><path d="M4 15h12"/>
              <circle cx="8" cy="5" r="1.5"/><circle cx="13" cy="10" r="1.5"/>
              <circle cx="7" cy="15" r="1.5"/>
            </svg>
            <span>${escHtml(pt('portfolio.customizationTemplate.label', 'Individualisierungsvorlage'))}</span>
            ${
              customizationTemplateNeedsReview
                ? `<span class="customization-template-status">${escHtml(pt('portfolio.customizationTemplate.reviewRequired', 'Prüfung erforderlich'))}</span>`
                : ''
            }
          </button>`
          }
          ${
            ''
          }
          ${
            ''
          }
          ${
            `<button class="secondary-btn" type="button" data-action="portfolioOpenWorkspaceFile"
                    aria-label="${escHtml(workspaceOpenAria)}">
                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor"
                     stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 6a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1"/>
                  <path d="M4 9h12l-1 7H5L4 9z"/>
                </svg>
                <span>${escHtml(workspaceOpenLabel)}</span>
              </button>`
          }
          <button class="secondary-btn" type="button" data-action="portfolioImport"
                  aria-label="${escHtml(importAria)}" title="${escHtml(importAria)}">
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor"
                 stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M10 13V3"/>
              <polyline points="6 9 10 13 14 9"/>
              <path d="M3 17h14"/>
            </svg>
            <span>${escHtml(importLabel)}</span>
          </button>
          ${`<button class="secondary-btn" type="button" data-action="portfolioRecoverFile">${escHtml(pt('portfolio.recovery.open', 'Aus Sicherung wiederherstellen'))}</button>`}
          ${
            ''
          }
          <button class="primary-btn" type="button" data-action="portfolioNewProject">
            <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"/></svg>
            <span>${escHtml(pt('portfolio.newProject', 'Neues Assessment'))}</span>
          </button>
        </div>
      </header>

      ${''}

      <div class="portfolio-card">
        ${total === 0 ? renderEmptyState() : renderTable(projects, highlightedProjectId)}
      </div>

      ${
        `<aside class="isolation-note" aria-label="${escHtml(pt('portfolio.isoNote.title', 'Datenisolation:'))}">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M10 2a1 1 0 01.894.553l7 14A1 1 0 0117 18H3a1 1 0 01-.894-1.447l7-14A1 1 0 0110 2zm0 5a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1zm0 8a1 1 0 100 2 1 1 0 000-2z"/></svg>
        <span>
          <strong>${escHtml(pt('portfolio.isoNote.title', 'Datenisolation:'))}</strong>
          ${escHtml(pt('portfolio.isoNote.body', 'Jedes Assessment hält seinen eigenen, unabhängigen Assessment-Zustand. Wechsel zwischen Assessments laden die jeweilige Arbeitskopie.'))}
        </span>
      </aside>`
      }
    </section>`;
}

// ── Mount / render ──────────────────────────────────────────────────────────
//
// No click listener on the overlay. Actions are registered in
// `./portfolio-actions.js` through registerAction() and run through the
// body-wide dispatcher. A local listener would let clicks bubble on to that
// dispatcher as unregistered actions and raise an error toast on every click.
function ensureOverlay() {
  let el = document.getElementById(OVERLAY_ID);
  if (el) return el;
  el = document.createElement('div');
  el.id = OVERLAY_ID;
  el.className = 'rkf-portfolio-overlay';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', pt('portfolio.pageTitle', 'Übersicht'));
  document.body.appendChild(el);
  return el;
}

/** Marks one project (or every project of a bulk import) as newly imported and redraws. */
export function highlightPortfolioProject(projectOrIds) {
  const toId = (v) => (typeof v === 'string' ? v : v && v.id) || null;
  if (Array.isArray(projectOrIds)) {
    // Bulk import: badge every created project, focus the first.
    const ids = projectOrIds.map(toId).filter(Boolean);
    _pendingHighlightProjectId = ids.length > 1 ? new Set(ids) : ids[0] || null;
  } else {
    _pendingHighlightProjectId = toId(projectOrIds);
  }
  renderPortfolio();
}

/**
 * Redraws the portfolio overlay. Called after state changes (rename,
 * duplicate, delete, import) and on `language-changed`, so headings, pills
 * and buttons switch language without a reload.
 */
export function renderPortfolio(options = {}) {
  const el = ensureOverlay();
  // The aria-label may have been set in another language; refresh it.
  el.setAttribute('aria-label', pt('portfolio.pageTitle', 'Übersicht'));
  const highlightedProjectId =
    typeof options === 'string'
      ? options
      : options?.highlightProjectId || _pendingHighlightProjectId;
  const projectRead = listProjectsStrict();
  // An unreadable registry is never shown as an empty list.
  if (!projectRead.ok) {
    console.error('[portfolio] project registry unreadable:', projectRead.reason);
    return;
  }
  const projects = projectRead.projects
    // Most recent change first; stable order on ties.
    .slice()
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    // Version read live from each snapshot so the overview shows the
    // current version without opening the assessment.
    .map((p) => ({ ...p, version: computeVersionFromSnapshot(loadSnapshotFor(p.id)) }));
  el.innerHTML = renderPage(projects, highlightedProjectId);
  if (options?.strictProfileRefresh !== false) {
    refreshStrictProfilePresentations(projects);
  }
  if (highlightedProjectId) {
    // Scroll/focus the PRIMARY row (the single id, or the first of a Set), but
    // clear the badge from ALL highlighted rows after the dwell.
    const primaryId =
      highlightedProjectId instanceof Set
        ? highlightedProjectId.values().next().value
        : highlightedProjectId;
    const row = Array.from(el.querySelectorAll('[data-project-id]')).find(
      (candidate) => candidate.dataset.projectId === String(primaryId),
    );
    const link = row?.querySelector?.('.name-link');
    row?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    link?.focus?.({ preventScroll: true });
    setTimeout(() => {
      el.querySelectorAll('.project-row.is-newly-imported').forEach((r) => {
        r.classList.remove('is-newly-imported');
        r.querySelector('.tag-new-import')?.remove();
      });
    }, 5200);
    _pendingHighlightProjectId = null;
  }
}

export function attachPortfolioPage(options = {}) {
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', () => attachPortfolioPage(options), {
      once: true,
    });
    return;
  }
  renderPortfolio();
  // Redraw on hashchange (history navigation).
  window.addEventListener('hashchange', renderPortfolio);
  // Redraw on storage events (another tab or a DevTools change).
  window.addEventListener('storage', (e) => {
    if (!e.key || isPortfolioStorageKey(e.key)) renderPortfolio();
  });
  // Redraw on language change; every label is in the HTML. Uses the
  // imported event bus: window.__RKF_EVENTS__ exists only in development.
  if (!_languageListenerAttached) {
    _languageListenerAttached = true;
    on('language-changed', renderPortfolio);
  }
  if (!_healthListenerAttached) {
    _healthListenerAttached = true;
    window.addEventListener(PORTFOLIO_HEALTH_CHANGED_EVENT, renderPortfolio);
  }
}
