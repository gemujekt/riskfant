/**
 * @file gdpr/data.ts — injected DSGVO data bundle for the gdpr context.
 *
 * The gdpr calc + graph modules depend on regulatory data tables and a few pure
 * data-layer helpers that stay PHYSICAL in src/data/dsgvo/ (the core never
 * imports SPA data — that would re-couple the package to src/). The adapter /
 * bridge installs the live tables once via {@link installGdprData};
 * the core reads the installed bundle.
 *
 * Until installed, a fail-closed empty bundle is used so the modules yield
 * neutral/empty results rather than throwing.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import type { Lang } from '../ports/index.js';

/** A DSGVO questionnaire section (the subset the graph reads). */
export interface GdprSection {
  key: string;
  intro?: string;
  introKey?: string;
  questions?: any[];
}

/** A WP248 criterion descriptor (the subset the graph reads). */
export interface Wp248Criterion {
  id: string;
  label?: string;
  labelKey?: string;
}

/** Per-section metadata keyed by section key. */
export type SecMeta = Record<
  string,
  { title?: string; titleKey?: string; tag?: string; tagKey?: string } | undefined
>;

/**
 * The complete data surface the gdpr context needs injected (the tables of
 * src/data/dsgvo/*).
 */
export interface GdprData {
  /** Section metadata (src/data/dsgvo/sections.js SEC_META). */
  SEC_META: SecMeta;
  /** Full questionnaire sections (src/data/dsgvo/questions.js SECTIONS). */
  SECTIONS: GdprSection[];
  /** WP248 criterion list (src/data/dsgvo/wp248-criteria.js WP248). */
  WP248: Wp248Criterion[];
  /** Action catalog array, used for stable action reference indices (ACTIONS). */
  ACTIONS: any[];
  /** Resolve applicable actions for answers+flags (src/data/dsgvo/actions.js). */
  getApplicableActions: (answers: any, flags: Set<string> | any) => any[];
  /** Typed third-country transfer check (src/data/dsgvo/questions.js). */
  isUnsafeThirdCountryTransfer: (answers: any) => boolean;
  /** Locale-aware legal-reference formatter (src/data/dsgvo/article-ref-i18n.js). */
  localizeDsgvoArticleRef: (articleRef: string, lang?: Lang) => string;
  /** Title and description of an action in the requested language, by its fixed key. */
  localizeAction: (action: any, lang: Lang) => { title: string; description: string };
}

const EMPTY_DATA: GdprData = {
  SEC_META: {},
  SECTIONS: [],
  WP248: [],
  ACTIONS: [],
  getApplicableActions: () => [],
  isUnsafeThirdCountryTransfer: () => false,
  localizeDsgvoArticleRef: (ref) => String(ref || ''),
  localizeAction: (action) => ({ title: action?.t || '', description: action?.d || '' }),
};

let DATA: GdprData = EMPTY_DATA;

/**
 * Install the DSGVO data tables + pure data-layer helpers (adapter/bridge use).
 * Idempotent. The core reads the installed bundle so it never imports SPA data.
 */
export function installGdprData(data: GdprData): void {
  if (!data || typeof data !== 'object') return;
  DATA = data;
}

/** Read the currently installed data bundle (fail-closed empty until installed). */
export function getGdprData(): GdprData {
  return DATA;
}
