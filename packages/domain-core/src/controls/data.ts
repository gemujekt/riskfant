/**
 * @file controls/data.ts — injected obligation data for the control graph.
 *
 * The control graph normalises EU-AI-Act obligations (OBLIGATIONS_CATALOG) AND
 * DSGVO obligations (articles / Muss-Liste) into one uniform `obligation` node
 * type through a single obligation-node adapter. Those tables stay PHYSICAL in
 * src/data and are INJECTED via {@link installControlObligationData}; the core
 * imports no SPA data. Until installed, an empty bundle yields a graph with no
 * obligation nodes/edges rather than throwing.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/** An EU-AI-Act obligation entry (the subset the graph reads). */
export interface AiActObligation {
  id?: string;
  title?: string;
  article?: string;
  appliesTo?: string[];
  summary?: string;
  requirements?: Array<{ text?: string; article?: string }>;
  sections?: Array<{ title?: string; article?: string; requirements?: Array<{ text?: string; article?: string }> }>;
  [key: string]: any;
}

/** A DSGVO article/criterion record (src/data/dsgvo/articles.js ARTICLE_DB). */
export interface DsgvoArticleEntry {
  t?: { de?: string; en?: string };
  d?: { de?: string; en?: string };
  [key: string]: any;
}

/** A DSGVO Muss-Liste entry (src/data/dsgvo/muss-liste.js MUSS_LISTE). */
export interface DsgvoMussListeEntry {
  id?: string;
  authority?: string;
  scope?: string;
  listNo?: number;
  version?: string;
  sourceRef?: string;
  titleKey?: string;
  title?: string;
  citation?: string;
  [key: string]: any;
}

/**
 * The complete obligation-source surface the control graph normalises (the
 * tables of src/data/eu-ai-act/* and src/data/dsgvo/*).
 */
export interface ControlObligationData {
  /** EU-AI-Act obligation catalogue keyed by obligation id. */
  OBLIGATIONS_CATALOG: Record<string, AiActObligation>;
  /** DSGVO article/criterion DB keyed by article citation string. */
  ARTICLE_DB: Record<string, DsgvoArticleEntry>;
  /** DSGVO Muss-Liste rows (DPIA must-do criteria). */
  MUSS_LISTE: DsgvoMussListeEntry[];
}

const EMPTY_DATA: ControlObligationData = {
  OBLIGATIONS_CATALOG: {},
  ARTICLE_DB: {},
  MUSS_LISTE: [],
};

let DATA: ControlObligationData = EMPTY_DATA;

/**
 * Install the obligation source tables (adapter/bridge use). Idempotent. The
 * core reads the installed bundle so it never imports SPA data.
 */
export function installControlObligationData(data: Partial<ControlObligationData>): void {
  if (!data || typeof data !== 'object') return;
  DATA = { ...EMPTY_DATA, ...data };
}

/** Read the currently installed obligation data (fail-closed empty until set). */
export function getControlObligationData(): ControlObligationData {
  return DATA;
}
