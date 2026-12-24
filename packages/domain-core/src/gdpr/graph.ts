/**
 * @file gdpr/graph.ts — deterministic DSGVO information-graph projection.
 *
 * The graph is derived from the existing DSGVO catalog and runtime state; it is
 * not a second compliance data source.
 *
 * DESIGN, per the isomorphism contract:
 *
 *  1. The static data (SECTIONS, SEC_META, WP248, ACTIONS, getApplicableActions
 *     from src/data/dsgvo/*) stays PHYSICAL in src/data and is INJECTED via
 *     {@link installGdprData} (see ./data.ts). The WP248-derived score breakdown
 *     comes from {@link generateScoreBreakdown} in the scoring context
 *     (core → core import).
 *
 *  2. The `generatedAt` timestamps (export snapshot + graph model) come from an
 *     injectable {@link ClockPort}-style `clock` option (default
 *     `() => new Date()`), so the projection is reproducible in tests / the
 *     backend.
 *
 * The `translate` function is a parameter (`options.translate`); it stays
 * injected, with string-fallback semantics.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { generateScoreBreakdown, visibleAnswers } from '../scoring/index.js';
import { getGdprData } from './data.js';

/** Translate an i18n key with a fallback. */
type TranslateFn = (key: string, fallback?: string) => string;
/** Injectable clock for `generatedAt`; default = system wall-clock. */
type ClockFn = () => Date;

const DEFAULT_CLOCK: ClockFn = () => new Date();

const GRAPH_SCHEMA_VERSION = 'dsgvo-information-graph.v1';
const GRAPH_EXPORT_SCHEMA_VERSION = 'dsgvo-information-graph-export.v1';
const GRAPH_DECISION_TRACE_SCHEMA_VERSION = 'dsgvo-information-graph-decision-trace.v1';
const GRAPH_CONTEXT_CORRIDOR_SCHEMA_VERSION = 'dsgvo-information-graph-context-corridor.v1';

export const DSGVO_GRAPH_DECISION_TRACE_STAGES = Object.freeze([
  'question',
  'answer',
  'trigger',
  'consequence',
]);

export const DSGVO_GRAPH_LAYERS = Object.freeze([
  Object.freeze({ id: 'answers', types: Object.freeze(['question', 'answer']) }),
  Object.freeze({ id: 'legal', types: Object.freeze(['article']) }),
  Object.freeze({ id: 'risk', types: Object.freeze(['impactFlag', 'riskLevel']) }),
  Object.freeze({ id: 'dpia', types: Object.freeze(['wp248Criterion', 'dpiaStatus']) }),
  Object.freeze({ id: 'actions', types: Object.freeze(['action']) }),
  Object.freeze({ id: 'conditional', types: Object.freeze(['question']) }),
]);

function fallbackTranslate(key: string, fallback = ''): string {
  return fallback || key || '';
}

function localized(key: string | undefined, fallback: string | undefined, translate: TranslateFn): string {
  if (!key) return fallback || '';
  const value = translate(key, fallback || '');
  return value && value !== key ? value : (fallback || value || '');
}

function normalizeAnswers(gdprState: any = {}, flatAnswers: any = null): Record<string, any> {
  if (flatAnswers && typeof flatAnswers === 'object' && !Array.isArray(flatAnswers)) {
    return { ...flatAnswers };
  }
  const sectionAnswers = gdprState?.sectionAnswers || {};
  return Object.assign(
    {},
    ...Object.values(sectionAnswers).map((section) =>
      section && typeof section === 'object' && !Array.isArray(section) ? section : {},
    ),
  );
}

export function normalizeDsgvoGraphAnswers(gdprState: any = {}, flatAnswers: any = null): Record<string, any> {
  return normalizeAnswers(gdprState, flatAnswers);
}

function isVisible(question: any, answers: any): boolean {
  if (typeof question?.condition !== 'function') return true;
  try {
    return Boolean(question.condition(answers));
  } catch {
    return false;
  }
}

function hasAnswer(value: any): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null && value !== '';
}

function sectionTitle(sectionKey: string, translate: TranslateFn): string {
  const meta = getGdprData().SEC_META[sectionKey] || {};
  return localized(meta.titleKey, meta.title || sectionKey, translate);
}

function sectionTag(sectionKey: string, translate: TranslateFn): string {
  const meta = getGdprData().SEC_META[sectionKey] || {};
  return localized(meta.tagKey, meta.tag || sectionKey, translate);
}

function questionText(question: any, translate: TranslateFn): string {
  return localized(question?.textKey, question?.text || question?.id || '', translate);
}

function addNode(nodes: Map<string, any>, node: any): void {
  if (!node?.id || nodes.has(node.id)) return;
  nodes.set(node.id, node);
}

function addEdge(edges: any[], seen: Set<string>, edge: any): void {
  if (!edge?.from || !edge?.to || !edge?.type) return;
  const id = edge.id || `${edge.from}->${edge.type}->${edge.to}`;
  if (seen.has(id)) return;
  seen.add(id);
  edges.push({ ...edge, id });
}

function splitArticleRefs(value: any): string[] {
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function normalizeArticleId(articleRef: any): string {
  return String(articleRef || '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/^-+|(?<!-)-+$/g, '');
}

function impactFlagsForAnswer(question: any, answer: any): string[] {
  const impactMap = question?.impact;
  if (!impactMap || answer == null || answer === '') return [];
  const answerValues = Array.isArray(answer) ? answer : [answer];
  return answerValues.flatMap((value) => {
    const impact = impactMap[value];
    if (!impact) return [];
    const list = Array.isArray(impact) ? impact : [impact];
    return list.filter((flag: any) => typeof flag === 'string' && flag);
  });
}

function answerLabel(question: any, answer: any, translate: TranslateFn): string {
  if (!hasAnswer(answer)) return '';
  if (answer === 'yes') return translate('gdpr.yes', 'Ja');
  if (answer === 'no') return translate('gdpr.no', 'Nein');
  if (answer === 'na') return translate('gdpr.notApplicable', 'Nicht anwendbar');

  const values = Array.isArray(answer) ? answer : [answer];
  return values
    .map((value) => {
      const option = (question.options || []).find((item: any) => item.v === value || item.id === value);
      return option ? localized(option.labelKey, option.l || option.label || String(value), translate) : String(value);
    })
    .join(', ');
}

function answerOptions(question: any, translate: TranslateFn): Array<{ value: string; label: string }> {
  const explicitOptions = (question?.options || [])
    .map((option: any) => {
      const value = option.v ?? option.id ?? option.value ?? '';
      if (value === '') return null;
      return {
        value: String(value),
        label: localized(option.labelKey, option.l || option.label || String(value), translate),
      };
    })
    .filter(Boolean);
  if (explicitOptions.length) return explicitOptions;
  if (question?.type === 'yesno') {
    return [
      { value: 'yes', label: translate('gdpr.yes', 'Ja') },
      { value: 'no', label: translate('gdpr.no', 'Nein') },
    ];
  }
  return [];
}

function flagLabel(flagId: string, translate: TranslateFn): string {
  const labels: Record<string, [string, string]> = {
    'gdpr-not-applicable': ['gdpr.flag.notApplicable', 'DSGVO nicht anwendbar'],
    'special-categories': ['gdpr.flag.specialCat', 'Besondere Kategorien'],
    art10: ['gdpr.flag.criminal', 'Art. 10 Daten'],
    vulnerable: ['gdpr.flag.vulnerable', 'Schutzbedürftige Betroffene'],
    'large-scale': ['gdpr.flag.largeScale', 'Großer Umfang'],
    art22: ['gdpr.flag.art22', 'Automatisierte Entscheidung'],
    'third-country': ['gdpr.flag.thirdCountry', 'Drittlandtransfer'],
    'art9-no-exception': ['gdpr.flag.art9NoException', 'Art. 9 ohne Ausnahme'],
    'transfer-no-instrument': ['gdpr.flag.transferNoInstrument', 'Transfer ohne Instrument'],
    'art9-exception-unvalidated': ['gdpr.flag.art9Unvalidated', 'Art. 9-Ausnahme nicht validiert'],
    'art9-category-unclear': ['gdpr.flag.art9CategoryUnclear', 'Art. 9-Kategorie unklar'],
    'art10-no-basis': ['gdpr.flag.art10NoBasis', 'Art. 10-Befugnisnorm fehlt'],
    'art22-no-exception': ['gdpr.flag.art22NoException', 'Art. 22-Ausnahme fehlt'],
    'art22-safeguards-missing': ['gdpr.flag.art22SafeguardsMissing', 'Art. 22-Schutzmaßnahmen fehlen'],
    'art22-special-category-invalid': ['gdpr.flag.art22SpecialCategoryInvalid', 'Art. 22(4)-Spezialprüfung'],
    'consent-quality-gap': ['gdpr.flag.consentQualityGap', 'Einwilligungsqualität offen'],
    'transfer-art49-derogation': ['gdpr.flag.transferArt49', 'Art. 49-Ausnahme'],
    'transfer-art49-invalid': ['gdpr.flag.transferArt49Invalid', 'Art. 49 nicht belastbar'],
    'transfer-assessment-missing': ['gdpr.flag.transferAssessmentMissing', 'Transferprüfung fehlt'],
    'transfer-supplementary-measures-missing': ['gdpr.flag.transferSupplementaryMissing', 'Zusatzmaßnahmen ungeprüft'],
    'processor-role-gap': ['gdpr.flag.processorRoleGap', 'AV-Rolle unklar'],
    'joint-controller-arrangement-missing': ['gdpr.flag.jointControllerGap', 'Art. 26-Vereinbarung fehlt'],
    'rights-19-20-gap': ['gdpr.flag.rights1920Gap', 'Art. 19/20-Lücke'],
    'information-obligations-detail-gap': ['gdpr.flag.infoObligationsGap', 'Art. 13/14-Details fehlen'],
    'privacy-default-gap': ['gdpr.flag.privacyDefaultGap', 'Privacy by Default offen'],
    'tom-32-resilience-gap': ['gdpr.flag.tom32Gap', 'Art. 32-Resilienzlücke'],
    'avv-minimum-clauses-missing': ['gdpr.flag.avvMinimumClauses', 'AVV-Mindestinhalte fehlen'],
    'breach-content-gap': ['gdpr.flag.breachContentGap', 'Breach-Meldeinhalte fehlen'],
    'breach-data-subject-notification-gap': ['gdpr.flag.breachDataSubjectGap', 'Art. 34-Betroffeneninfo fehlt'],
    'art36-prior-consultation-required': ['gdpr.flag.art36Consultation', 'Art. 36-Konsultation'],
    'dpo-appointment-duty-review': ['gdpr.flag.dpoDutyReview', 'DSB-Pflicht prüfen'],
    'retention-deletion-gap': ['gdpr.flag.retentionDeletionGap', 'Löschfristen fehlen'],
    'public-area-monitoring': ['gdpr.flag.publicAreaMonitoring', 'Öffentlich zugänglicher Bereich'],
    'evaluation-based-decision': ['gdpr.flag.evaluationBasedDecision', 'Entscheidung auf Grundlage einer Bewertung'],
  };
  const [key, fallback] = labels[flagId] || ['', flagId];
  return key ? translate(key, fallback) : fallback;
}

function riskLabel(riskLevel: any, translate: TranslateFn): string {
  if (riskLevel === 'high') return translate('risk.high', 'Hoch');
  if (riskLevel === 'medium') return translate('risk.medium', 'Mittel');
  if (riskLevel === 'low') return translate('risk.low', 'Niedrig');
  return translate('risk.notEvaluated', 'Nicht bewertet');
}

function dpiaLabel(status: any, translate: TranslateFn): string {
  if (status === 'required') return translate('gdpr.required', 'Erforderlich');
  if (status === 'presumed-required') return translate('gdpr.presumedRequired', 'Regelmäßig erforderlich – Einzelfall dokumentieren');
  if (status === 'recommended') return translate('gdpr.recommended', 'Empfohlen');
  if (status === 'review-required') {
    return translate('gdpr.dsfaReviewRequiredBadge', 'DSFA-Prüfung offen – DSK-Muss-Liste vollständig prüfen');
  }
  if (status === 'not-required') {
    return translate(
      'gdpr.dsfaNoAutomaticTriggerBadge',
      'Kein Pflichttatbestand aus den geprüften Kriterien – weitere Prüfung dokumentieren',
    );
  }
  if (status === 'not-applicable') {
    return translate('gdpr.dsfaNotApplicableBadge', 'DSGVO nicht anwendbar');
  }
  return translate('gdpr.dsfaNotEvaluated', 'Noch nicht bewertet');
}

function actionReferenceId(action: any): string {
  const idx = getGdprData().ACTIONS.indexOf(action);
  return idx >= 0
    ? `action-${idx + 1}`
    : `action-${String(action.tKey || action.t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function buildSectionProgress(section: any, answers: any): { total: number; answered: number; percent: number } {
  const visible = (section.questions || []).filter((question: any) => isVisible(question, answers));
  const answered = visible.filter((question: any) => hasAnswer(answers[question.id])).length;
  return {
    total: visible.length,
    answered,
    percent: visible.length ? Math.round((answered / visible.length) * 100) : 0,
  };
}

function viewNodes(model: any, view: string): any[] {
  if (view === 'all') return model.nodes;
  if (view === 'dpia') {
    return model.nodes.filter((node: any) =>
      node.type === 'dpiaStatus'
      || node.type === 'riskLevel'
      || node.type === 'wp248Criterion'
      || node.type === 'impactFlag'
      || (node.type === 'section' && node.sectionId === 'dsfa')
      || (node.type === 'question' && node.sectionId === 'dsfa'));
  }
  if (view === 'evidence') {
    return model.nodes.filter((node: any) =>
      node.type === 'section'
      || node.type === 'article'
      || node.type === 'action'
      || node.type === 'answer'
      || (node.type === 'question' && node.answered)
      || node.type === 'riskLevel'
      || node.type === 'dpiaStatus');
  }
  return model.nodes.filter((node: any) =>
    node.type === 'section'
    || node.type === 'riskLevel'
    || node.type === 'dpiaStatus'
    || node.type === 'impactFlag'
    || node.type === 'action'
    || (node.type === 'question' && node.answered));
}

function filteredEdges(edges: any[], nodeIds: Set<string>): any[] {
  return edges.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to));
}

function normalizedSet(value: any): Set<string> {
  if (!value) return new Set();
  if (value instanceof Set) return new Set([...value].map(String).filter(Boolean));
  if (Array.isArray(value)) return new Set(value.map(String).filter(Boolean));
  return new Set(String(value).split(',').map((part) => part.trim()).filter(Boolean));
}

function nodeSearchText(node: any): string {
  const metaText = node?.meta && typeof node.meta === 'object'
    ? Object.values(node.meta).flatMap((value) => (Array.isArray(value) ? value : [value])).join(' ')
    : '';
  return [
    node?.id,
    node?.type,
    node?.label,
    node?.shortLabel,
    node?.description,
    node?.sectionId,
    node?.status,
    node?.group,
    metaText,
  ].filter(Boolean).join(' ').toLowerCase();
}

function nodeMatchesSearch(node: any, query: string): boolean {
  const normalizedQuery = String(query || '').trim().toLowerCase();
  if (!normalizedQuery) return true;
  return normalizedQuery
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => nodeSearchText(node).includes(term));
}

function nodeMatchesStatus(node: any, status: string): boolean {
  if (status === 'answered') return node.type === 'question' && node.answered === true;
  if (status === 'open') return node.type === 'question' && node.visible !== false && node.answered !== true;
  if (status === 'conditional') return node.type === 'question' && node.visible === false;
  if (status === 'active') return node.active === true || node.type === 'impactFlag' || node.type === 'action';
  if (status === 'critical') {
    return ['danger', 'red', 'critical'].includes(node.tone)
      || ['high', 'required'].includes(node.status)
      || node.active === true
      || node.type === 'impactFlag'
      || node.type === 'action';
  }
  return true;
}

function expandNodeIds(edges: any[], nodeIds: Set<string>): Set<string> {
  const expanded = new Set(nodeIds);
  for (const edge of edges) {
    if (nodeIds.has(edge.from)) expanded.add(edge.to);
    if (nodeIds.has(edge.to)) expanded.add(edge.from);
  }
  return expanded;
}

function edgeId(edge: any): string {
  return edge?.id || `${edge?.from || ''}->${edge?.type || ''}->${edge?.to || ''}`;
}

function addExistingNodeId(target: Set<string>, nodeMap: Map<string, any>, id: any): void {
  if (id && nodeMap.has(id)) target.add(id);
}

function edgeRef(edge: any): any {
  if (!edge) return null;
  return {
    id: edgeId(edge),
    from: edge.from,
    to: edge.to,
    type: edge.type,
    label: edge.label || '',
  };
}

function directEdgesFor(edges: any[], nodeId: any): any[] {
  if (!nodeId) return [];
  return edges.filter((edge) => edge.from === nodeId || edge.to === nodeId);
}

function childQuestionNodesForSection(model: any, sectionNode: any, edges: any[], nodeMap: Map<string, any>): any[] {
  if (!sectionNode?.sectionId) return [];
  const direct = edges
    .filter((edge) => edge.from === sectionNode.id && edge.type === 'contains')
    .map((edge) => nodeMap.get(edge.to))
    .filter((node) => node?.type === 'question' && node.visible !== false);
  if (direct.length) return direct;
  return (model?.nodes || []).filter(
    (node: any) => node.type === 'question' && node.sectionId === sectionNode.sectionId && node.visible !== false,
  );
}

function answerNodeForQuestion(questionNode: any, edges: any[], nodeMap: Map<string, any>): any {
  if (!questionNode) return null;
  const answerEdge = edges.find((edge) => edge.from === questionNode.id && edge.type === 'answeredWith');
  return nodeMap.get(answerEdge?.to) || (questionNode.questionId ? nodeMap.get(`answer:${questionNode.questionId}`) : null);
}

function contextEdgeIdsBetween(edges: any[], nodeIds: Set<string>): Set<string> {
  const ids = new Set<string>();
  for (const edge of edges) {
    if (nodeIds.has(edge.from) && nodeIds.has(edge.to)) ids.add(edgeId(edge));
  }
  return ids;
}

function criticalSeedIds(nodes: any[]): Set<string> {
  const seedIds = new Set<string>();
  for (const node of nodes) {
    if (
      (node.type === 'riskLevel' && node.status && node.status !== 'low' && node.status !== 'not-evaluated')
      || (node.type === 'dpiaStatus' && ['required', 'recommended'].includes(node.status))
      || node.type === 'action'
      || node.type === 'impactFlag'
      || node.active === true
      || ['danger', 'red', 'critical'].includes(node.tone)
      || node.status === 'high'
      || node.status === 'required'
    ) {
      seedIds.add(node.id);
    }
  }
  return seedIds;
}

function countByType(nodes: any[]): Record<string, number> {
  return nodes.reduce((acc: Record<string, number>, node: any) => {
    acc[node.type] = (acc[node.type] || 0) + 1;
    return acc;
  }, {});
}

function countStatuses(nodes: any[]): { answered: number; open: number; conditional: number; active: number; critical: number } {
  return nodes.reduce(
    (acc: any, node: any) => {
      if (node.type === 'question' && node.answered === true) acc.answered += 1;
      if (node.type === 'question' && node.visible !== false && node.answered !== true) acc.open += 1;
      if (node.type === 'question' && node.visible === false) acc.conditional += 1;
      if (node.active === true || node.type === 'impactFlag' || node.type === 'action') acc.active += 1;
      if (nodeMatchesStatus(node, 'critical')) acc.critical += 1;
      return acc;
    },
    { answered: 0, open: 0, conditional: 0, active: 0, critical: 0 },
  );
}

function nodeHiddenByLayer(node: any, hiddenLayers: Set<string>): boolean {
  if (!node || !hiddenLayers?.size) return false;
  if (hiddenLayers.has('answers') && ['question', 'answer'].includes(node.type)) return true;
  if (hiddenLayers.has('legal') && node.type === 'article') return true;
  if (hiddenLayers.has('risk') && ['impactFlag', 'riskLevel'].includes(node.type)) return true;
  if (hiddenLayers.has('dpia') && ['wp248Criterion', 'dpiaStatus'].includes(node.type)) return true;
  if (hiddenLayers.has('actions') && node.type === 'action') return true;
  if (hiddenLayers.has('conditional') && node.type === 'question' && node.visible === false) return true;
  return false;
}

function countLayers(nodes: any[]): { answers: number; legal: number; risk: number; dpia: number; actions: number; conditional: number } {
  return nodes.reduce(
    (acc: any, node: any) => {
      if (['question', 'answer'].includes(node.type)) acc.answers += 1;
      if (node.type === 'article') acc.legal += 1;
      if (['impactFlag', 'riskLevel'].includes(node.type)) acc.risk += 1;
      if (['wp248Criterion', 'dpiaStatus'].includes(node.type)) acc.dpia += 1;
      if (node.type === 'action') acc.actions += 1;
      if (node.type === 'question' && node.visible === false) acc.conditional += 1;
      return acc;
    },
    { answers: 0, legal: 0, risk: 0, dpia: 0, actions: 0, conditional: 0 },
  );
}

function graphNodeMap(model: any): Map<string, any> {
  return new Map((model?.nodes || []).map((node: any) => [node.id, node]));
}

function graphEdges(model: any): any[] {
  return Array.isArray(model?.edges) ? model.edges : [];
}

function traceNodeRef(node: any): any {
  if (!node) return null;
  return {
    id: node.id,
    type: node.type,
    label: node.label || node.shortLabel || node.id,
    shortLabel: node.shortLabel || '',
    sectionId: node.sectionId || '',
    questionId: node.questionId || '',
    status: node.status || '',
    active: node.active === true,
    visible: node.visible !== false,
    answered: node.answered === true,
    tone: node.tone || 'neutral',
    meta: node.meta || {},
  };
}

function firstByIds(nodeMap: Map<string, any>, ids: any[]): any {
  for (const id of ids) {
    const node = nodeMap.get(id);
    if (node) return node;
  }
  return null;
}

function uniqueNodeIds(ids: any[]): string[] {
  return [...new Set((ids || []).map(String).filter(Boolean))];
}

function candidateQuestionFromNode(node: any, nodeMap: Map<string, any>): any {
  if (!node) return null;
  if (node.type === 'question') return node;
  if (node.questionId) return nodeMap.get(`question:${node.questionId}`) || null;
  return null;
}

function findQuestionByReverseRelations(model: any, selectedId: string, nodeMap: Map<string, any>): any {
  const edges = graphEdges(model);
  const queue = [{ id: selectedId, depth: 0 }];
  const visited = new Set([selectedId]);

  while (queue.length) {
    const current = queue.shift();
    if (!current || current.depth > 4) continue;
    const node = nodeMap.get(current.id);
    if (node?.type === 'question') return node;

    for (const edge of edges) {
      if (edge.to !== current.id || visited.has(edge.from)) continue;
      visited.add(edge.from);
      queue.push({ id: edge.from, depth: current.depth + 1 });
    }
  }

  return null;
}

function findFallbackTraceQuestion(model: any, selectedNode: any, nodeMap: Map<string, any>): any {
  if (selectedNode?.type === 'section') {
    return (
      (model?.nodes || []).find(
        (node: any) =>
          node.type === 'question'
          && node.sectionId === selectedNode.sectionId
          && node.visible !== false
          && node.answered === true,
      )
      || (model?.nodes || []).find(
        (node: any) => node.type === 'question' && node.sectionId === selectedNode.sectionId && node.visible !== false,
      )
      || null
    );
  }

  return (
    (model?.nodes || []).find((node: any) => node.type === 'question' && node.answered === true && node.visible !== false)
    || (model?.nodes || []).find((node: any) => node.type === 'question' && node.visible !== false)
    || nodeMap.get('question:scope-1')
    || null
  );
}

function resolveTraceQuestion(model: any, selectedId: string, nodeMap: Map<string, any>): any {
  const selectedNode = nodeMap.get(selectedId) || null;
  return (
    candidateQuestionFromNode(selectedNode, nodeMap)
    || findQuestionByReverseRelations(model, selectedId, nodeMap)
    || findFallbackTraceQuestion(model, selectedNode, nodeMap)
  );
}

function traceStatusForQuestion(question: any): string {
  if (!question) return 'missing';
  if (question.meta?.staleAnswer) return 'stale';
  if (question.visible === false) return 'conditional';
  if (question.answered === true) return 'answered';
  return 'open';
}

function traceAnswerText(question: any, answerNode: any): string {
  if (!question) return '';
  if (question.meta?.staleAnswer) return question.meta?.answerLabel || '';
  if (question.meta?.answerLabel) return question.meta.answerLabel;
  if (answerNode?.label) return answerNode.label;
  return '';
}

function buildTraceStage(id: string, nodes: any[], detail: any = {}): any {
  const nodeIds = uniqueNodeIds(nodes.map((node) => node?.id));
  const primary = nodes.find(Boolean) || null;
  return {
    id,
    nodeIds,
    primaryNodeId: primary?.id || '',
    title: detail.title || primary?.label || '',
    subtitle: detail.subtitle || '',
    status: detail.status || '',
    summary: detail.summary || '',
    count: nodeIds.length,
    nodes: nodes.filter(Boolean).map(traceNodeRef),
  };
}

/**
 * Build a question-to-decision trace for the currently selected graph node. The
 * trace explains the deterministic chain behind a GDPR assessment outcome:
 * question → answer → trigger → consequence/evidence. Derived from the graph
 * model; not a separate legal source.
 */
export function buildDsgvoGraphDecisionTrace(model: any, selectedId = '', options: any = {}): any {
  const nodeMap = graphNodeMap(model);
  const edges = graphEdges(model);
  const selectedNode = nodeMap.get(selectedId) || null;
  const question = resolveTraceQuestion(model, selectedId, nodeMap);
  const questionId = question?.questionId || '';
  const questionNodeId = question?.id || '';
  const questionOutgoing = edges.filter((edge) => edge.from === questionNodeId);
  const answerNode =
    firstByIds(
      nodeMap,
      questionOutgoing.filter((edge) => edge.type === 'answeredWith').map((edge) => edge.to),
    ) || (questionId ? nodeMap.get(`answer:${questionId}`) : null);
  const legalNodes = questionOutgoing
    .filter((edge) => edge.type === 'cites')
    .map((edge) => nodeMap.get(edge.to))
    .filter(Boolean);
  const triggerNodes = questionOutgoing
    .filter((edge) => ['triggersFlag', 'contributesToDpia'].includes(edge.type))
    .map((edge) => nodeMap.get(edge.to))
    .filter(Boolean);
  const consequenceSeedIds = new Set<string>();
  for (const trigger of triggerNodes) {
    for (const edge of edges) {
      if (edge.from === trigger.id && ['contributesToRisk', 'contributesToDpia'].includes(edge.type)) {
        consequenceSeedIds.add(edge.to);
      }
    }
  }
  if (triggerNodes.some((node: any) => node.type === 'impactFlag')) consequenceSeedIds.add('risk:processing');
  if (triggerNodes.some((node: any) => node.type === 'wp248Criterion')) consequenceSeedIds.add('dpia:status');
  for (const edge of edges) {
    if (edge.from === 'risk:processing' && edge.type === 'recommendsAction') {
      consequenceSeedIds.add(edge.to);
    }
  }
  const consequenceNodes = [...consequenceSeedIds].map((id) => nodeMap.get(id)).filter(Boolean);
  const evidenceNodes = uniqueNodeIds([answerNode?.id, ...legalNodes.map((node: any) => node.id)])
    .map((id) => nodeMap.get(id))
    .filter(Boolean);
  const answerStatus = traceStatusForQuestion(question);
  const answerText = traceAnswerText(question, answerNode);
  const stages = [
    buildTraceStage('question', [question], {
      title: question?.label || '',
      subtitle: question?.sectionId || '',
      status: question?.visible === false ? 'conditional' : 'visible',
      summary: question?.meta?.help || question?.meta?.conditionHint || '',
    }),
    buildTraceStage('answer', answerNode ? [answerNode] : [], {
      title: answerText || '',
      subtitle: question?.meta?.article || '',
      status: answerStatus,
      summary: question?.meta?.staleAnswer ? 'inactive-stale-answer' : '',
    }),
    buildTraceStage('trigger', triggerNodes.length ? triggerNodes : legalNodes, {
      title: triggerNodes[0]?.label || legalNodes[0]?.label || '',
      subtitle: triggerNodes.length ? 'impact-or-dpia' : 'legal-reference',
      status: triggerNodes.some((node: any) => node.active === true) ? 'active' : (triggerNodes.length ? 'derived' : 'context'),
      summary: '',
    }),
    buildTraceStage('consequence', consequenceNodes.length ? consequenceNodes : legalNodes, {
      title: consequenceNodes[0]?.label || legalNodes[0]?.label || '',
      subtitle: consequenceNodes.length ? 'risk-dpia-action' : 'evidence',
      status: consequenceNodes.some((node: any) => node.status === 'required' || node.status === 'high') ? 'critical' : 'derived',
      summary: '',
    }),
  ];

  return {
    schemaVersion: GRAPH_DECISION_TRACE_SCHEMA_VERSION,
    selectedId: selectedId || '',
    role: options.role || 'privacy',
    selectedNode: traceNodeRef(selectedNode),
    questionNode: traceNodeRef(question),
    answerNode: traceNodeRef(answerNode),
    stages,
    focusNodeIds: uniqueNodeIds([
      selectedNode?.id,
      question?.sectionId ? `section:${question.sectionId}` : '',
      questionNodeId,
      answerNode?.id,
      ...triggerNodes.map((node: any) => node.id),
      ...consequenceNodes.map((node: any) => node.id),
      ...legalNodes.map((node: any) => node.id),
    ]),
    triggerNodeIds: triggerNodes.map((node: any) => node.id),
    consequenceNodeIds: consequenceNodes.map((node: any) => node.id),
    evidenceNodeIds: evidenceNodes.map((node: any) => node.id),
  };
}

/**
 * Build the focused corridor around the selected graph node — a compact
 * "what led here / what follows from here" structure anchored on the selection,
 * without replacing the complete graph model.
 */
export function buildDsgvoGraphContextCorridor(model: any, selectedId = '', options: any = {}): any {
  const nodeMap = graphNodeMap(model);
  const edges = graphEdges(model);
  const selectedNode = nodeMap.get(selectedId) || null;
  const decisionTrace = buildDsgvoGraphDecisionTrace(model, selectedId, options);
  const anchorId = selectedNode?.id || decisionTrace.questionNode?.id || '';
  const anchorNode = nodeMap.get(anchorId) || selectedNode || null;
  const questionNode = nodeMap.get(decisionTrace.questionNode?.id) || null;
  const beforeIds = new Set<string>();
  const afterIds = new Set<string>();
  const neighborIds = new Set<string>();
  const pathIds = new Set<string>();
  const primaryEdgeIds = new Set<string>();
  const secondaryEdgeIds = new Set<string>();

  addExistingNodeId(pathIds, nodeMap, anchorNode?.id);
  for (const id of decisionTrace.focusNodeIds || []) addExistingNodeId(pathIds, nodeMap, id);

  const directEdges = directEdgesFor(edges, anchorNode?.id || selectedId);
  for (const edge of directEdges) {
    const otherId = edge.from === (anchorNode?.id || selectedId) ? edge.to : edge.from;
    addExistingNodeId(neighborIds, nodeMap, otherId);
    secondaryEdgeIds.add(edgeId(edge));
  }

  if (anchorNode?.type === 'section') {
    const childQuestions = childQuestionNodesForSection(model, anchorNode, edges, nodeMap);
    for (const question of childQuestions) {
      addExistingNodeId(pathIds, nodeMap, question.id);
      addExistingNodeId(afterIds, nodeMap, question.id);
      const answerNode = answerNodeForQuestion(question, edges, nodeMap);
      addExistingNodeId(pathIds, nodeMap, answerNode?.id);
      if (answerNode) addExistingNodeId(afterIds, nodeMap, answerNode.id);
    }
  }

  if (questionNode) {
    addExistingNodeId(pathIds, nodeMap, questionNode.id);
    addExistingNodeId(beforeIds, nodeMap, questionNode.sectionId ? `section:${questionNode.sectionId}` : '');
    const answerNode = answerNodeForQuestion(questionNode, edges, nodeMap);
    addExistingNodeId(pathIds, nodeMap, answerNode?.id);
    addExistingNodeId(afterIds, nodeMap, answerNode?.id);
  }

  for (const stage of decisionTrace.stages || []) {
    const target = stage.id === 'question' && anchorNode?.type !== 'section' ? beforeIds : afterIds;
    for (const id of stage.nodeIds || []) addExistingNodeId(target, nodeMap, id);
  }

  beforeIds.delete(anchorNode?.id);
  afterIds.delete(anchorNode?.id);
  neighborIds.delete(anchorNode?.id);

  for (const id of beforeIds) addExistingNodeId(pathIds, nodeMap, id);
  for (const id of afterIds) addExistingNodeId(pathIds, nodeMap, id);

  for (const id of contextEdgeIdsBetween(edges, pathIds)) primaryEdgeIds.add(id);
  for (const id of primaryEdgeIds) secondaryEdgeIds.delete(id);
  const allEdgeIds = new Set([...primaryEdgeIds, ...secondaryEdgeIds]);

  const fitNodeIds = uniqueNodeIds([
    anchorNode?.id,
    questionNode?.sectionId ? `section:${questionNode.sectionId}` : '',
    questionNode?.id,
    ...beforeIds,
    ...afterIds,
  ]).filter((id) => pathIds.has(id));

  const edgeById = new Map(edges.map((edge) => [edgeId(edge), edge]));
  return {
    schemaVersion: GRAPH_CONTEXT_CORRIDOR_SCHEMA_VERSION,
    selectedId: selectedId || '',
    role: options.role || 'privacy',
    mode: 'decision',
    anchorNode: traceNodeRef(anchorNode),
    questionNode: traceNodeRef(questionNode),
    pathNodeIds: uniqueNodeIds([...pathIds]),
    beforeNodeIds: uniqueNodeIds([...beforeIds].filter((id) => pathIds.has(id))),
    afterNodeIds: uniqueNodeIds([...afterIds].filter((id) => pathIds.has(id))),
    neighborNodeIds: uniqueNodeIds([...neighborIds]),
    primaryEdgeIds: uniqueNodeIds([...primaryEdgeIds]),
    secondaryEdgeIds: uniqueNodeIds([...secondaryEdgeIds]),
    edgeIds: uniqueNodeIds([...allEdgeIds]),
    fitNodeIds: fitNodeIds.length ? fitNodeIds : uniqueNodeIds([...pathIds]),
    directEdges: directEdges.map(edgeRef).filter(Boolean),
    primaryEdges: [...primaryEdgeIds].map((id) => edgeRef(edgeById.get(id))).filter(Boolean),
    secondaryEdges: [...secondaryEdgeIds].map((id) => edgeRef(edgeById.get(id))).filter(Boolean),
  };
}

/** Return the graph nodes that belong to a logical view. */
export function getDsgvoGraphViewNodes(model: any, view = 'overview'): any[] {
  return viewNodes(model || { nodes: [] }, view);
}

/** Derive a visible graph projection from the full model and UI filter state. */
export function filterDsgvoGraph(model: any, options: any = {}): any {
  const source = model || { nodes: [], edges: [] };
  const view = options.view || 'overview';
  const hiddenTypes = normalizedSet(options.hiddenTypes);
  const hiddenLayers = normalizedSet(options.hiddenLayers);
  const statusFilters = normalizedSet(options.statusFilters);
  const traceNodeIds = normalizedSet(options.traceNodeIds);
  const contextNodeIds = normalizedSet(options.contextNodeIds);
  const contextEdgeIds = normalizedSet(options.contextEdgeIds);
  const query = String(options.query || '').trim();
  const baseNodes = viewNodes(source, view);
  const baseNodeIds = new Set(baseNodes.map((node: any) => node.id));
  const baseEdges = filteredEdges(source.edges || [], baseNodeIds);
  let nodes = baseNodes.filter((node: any) => !hiddenTypes.has(node.type) && !nodeHiddenByLayer(node, hiddenLayers));

  if (statusFilters.size > 0) {
    nodes = nodes.filter((node: any) => [...statusFilters].some((status) => nodeMatchesStatus(node, status)));
  }

  if (query) {
    nodes = nodes.filter((node: any) => nodeMatchesSearch(node, query));
  }

  if (options.criticalOnly) {
    const seedIds = criticalSeedIds(nodes);
    const expanded = expandNodeIds(baseEdges, seedIds);
    nodes = nodes.filter((node: any) => expanded.has(node.id));
  }

  if (options.contextOnly && options.selectedId) {
    const contextSeed = new Set([String(options.selectedId)]);
    const expanded = expandNodeIds(baseEdges, contextSeed);
    nodes = nodes.filter((node: any) => expanded.has(node.id));
  }

  if (traceNodeIds.size > 0) {
    nodes = nodes.filter((node: any) => traceNodeIds.has(node.id));
  }

  if (contextNodeIds.size > 0) {
    nodes = nodes.filter((node: any) => contextNodeIds.has(node.id));
  }

  const nodeIds = new Set(nodes.map((node: any) => node.id));
  let edges = filteredEdges(source.edges || [], nodeIds);
  if (contextEdgeIds.size > 0) {
    edges = edges.filter((edge: any) => contextEdgeIds.has(edgeId(edge)));
  }

  return {
    nodes,
    edges,
    nodeIds,
    counts: {
      baseNodeCount: baseNodes.length,
      baseEdgeCount: baseEdges.length,
      visibleNodeCount: nodes.length,
      visibleEdgeCount: edges.length,
      byType: countByType(baseNodes),
      visibleByType: countByType(nodes),
      byLayer: countLayers(baseNodes),
      visibleByLayer: countLayers(nodes),
      status: countStatuses(baseNodes),
    },
    filters: {
      view,
      hiddenTypes: [...hiddenTypes],
      hiddenLayers: [...hiddenLayers],
      statusFilters: [...statusFilters],
      traceNodeIds: [...traceNodeIds],
      contextNodeIds: [...contextNodeIds],
      contextEdgeIds: [...contextEdgeIds],
      query,
      criticalOnly: Boolean(options.criticalOnly),
      contextOnly: Boolean(options.contextOnly),
      selectedId: options.selectedId || '',
    },
  };
}

/**
 * Build an auditable JSON snapshot for graph exports. The `generatedAt`
 * timestamp comes from the injectable `clock` (default = system clock).
 */
export function buildDsgvoGraphExportSnapshot(model: any, projection: any, options: any = {}): any {
  const clock: ClockFn = typeof options.clock === 'function' ? options.clock : DEFAULT_CLOCK;
  const visible = projection || filterDsgvoGraph(model, options);
  const exportNodes = options.scope === 'visible' ? (visible.nodes || []) : (model?.nodes || []);
  const exportEdges = options.scope === 'visible' ? (visible.edges || []) : (model?.edges || []);
  const edgeDisplayLabel = typeof options.edgeDisplayLabel === 'function' ? options.edgeDisplayLabel : null;
  const edgeGroupLabel = typeof options.edgeGroupLabel === 'function' ? options.edgeGroupLabel : null;
  const edges = exportEdges.map((edge: any) => {
    const displayLabel = edgeDisplayLabel ? edgeDisplayLabel(edge) : '';
    const relationGroup = edgeGroupLabel ? edgeGroupLabel(edge) : '';
    return {
      ...edge,
      ...(displayLabel ? { displayLabel } : {}),
      ...(relationGroup ? { relationGroup } : {}),
    };
  });
  return {
    schemaVersion: GRAPH_EXPORT_SCHEMA_VERSION,
    sourceSchemaVersion: model?.schemaVersion || GRAPH_SCHEMA_VERSION,
    generatedAt: clock().toISOString(),
    scope: options.scope === 'visible' ? 'visible-view' : 'full-graph',
    notice: {
      feature: 'dsgvoGraph',
      internalOnly: true,
      disclaimer: 'Internal analysis snapshot. Derived from assessment answers; not legal advice and not a customer release artefact.',
    },
    filters: visible.filters || {},
    roleView: options.roleView || '',
    decisionTrace: options.decisionTrace || null,
    summary: model?.summary || {},
    visibleSummary: {
      nodeCount: visible.nodes?.length || 0,
      edgeCount: visible.edges?.length || 0,
    },
    nodes: exportNodes,
    edges,
  };
}

function comparableNodeSet(model: any, predicate: (node: any) => boolean): Map<string, any> {
  const map = new Map<string, any>();
  for (const node of model?.nodes || []) {
    if (predicate(node)) map.set(node.id, { id: node.id, label: node.label || node.id });
  }
  return map;
}

function diffNodeSets(before: Map<string, any>, after: Map<string, any>): { added: any[]; removed: any[] } {
  return {
    added: [...after.values()].filter((node) => !before.has(node.id)),
    removed: [...before.values()].filter((node) => !after.has(node.id)),
  };
}

function buildSimulationDelta(
  baseModel: any,
  simulatedModel: any,
  answerPatch: any,
  baseAnswers: any,
  simulatedAnswers: any,
): any {
  const flags = diffNodeSets(
    comparableNodeSet(baseModel, (node) => node.type === 'impactFlag'),
    comparableNodeSet(simulatedModel, (node) => node.type === 'impactFlag'),
  );
  const wp248 = diffNodeSets(
    comparableNodeSet(baseModel, (node) => node.type === 'wp248Criterion' && node.active === true),
    comparableNodeSet(simulatedModel, (node) => node.type === 'wp248Criterion' && node.active === true),
  );
  const actions = diffNodeSets(
    comparableNodeSet(baseModel, (node) => node.type === 'action'),
    comparableNodeSet(simulatedModel, (node) => node.type === 'action'),
  );
  const changedAnswers = Object.keys(answerPatch || {}).map((questionId) => ({
    questionId,
    before: baseAnswers?.[questionId] ?? '',
    after: simulatedAnswers?.[questionId] ?? '',
  }));

  return {
    changedAnswers,
    summary: {
      riskLevel: {
        before: baseModel?.summary?.riskLevel || 'not-evaluated',
        after: simulatedModel?.summary?.riskLevel || 'not-evaluated',
      },
      dpiaStatus: {
        before: baseModel?.summary?.dpiaStatus || 'not-required',
        after: simulatedModel?.summary?.dpiaStatus || 'not-required',
      },
      answeredCount: {
        before: baseModel?.summary?.answeredCount || 0,
        after: simulatedModel?.summary?.answeredCount || 0,
      },
      impactFlagCount: {
        before: baseModel?.summary?.impactFlagCount || 0,
        after: simulatedModel?.summary?.impactFlagCount || 0,
      },
      wp248ActiveCount: {
        before: baseModel?.summary?.wp248ActiveCount || 0,
        after: simulatedModel?.summary?.wp248ActiveCount || 0,
      },
      actionCount: {
        before: baseModel?.summary?.actionCount || 0,
        after: simulatedModel?.summary?.actionCount || 0,
      },
    },
    flags,
    wp248,
    actions,
  };
}

/** Build a non-persistent what-if graph simulation from an answer patch. */
export function buildDsgvoGraphSimulation(options: any = {}): any {
  const translate: TranslateFn = typeof options.translate === 'function' ? options.translate : fallbackTranslate;
  const baseAnswers = normalizeAnswers(options.gdprState || {}, options.flatAnswers);
  const answerPatch =
    options.answerPatch && typeof options.answerPatch === 'object' && !Array.isArray(options.answerPatch)
      ? { ...options.answerPatch }
      : {};
  const simulatedAnswers = { ...baseAnswers, ...answerPatch };
  const industryCode = options.industryCode || simulatedAnswers['scope-industry'] || baseAnswers['scope-industry'] || 'none';
  const baseModel = buildDsgvoGraphModel({
    gdprState: {},
    flatAnswers: baseAnswers,
    industryCode,
    translate,
    clock: options.clock,
  });
  const simulatedModel = buildDsgvoGraphModel({
    gdprState: {},
    flatAnswers: simulatedAnswers,
    industryCode,
    translate,
    clock: options.clock,
  });

  return {
    active: Object.keys(answerPatch).length > 0,
    answerPatch,
    baseAnswers,
    simulatedAnswers,
    baseModel,
    simulatedModel,
    delta: buildSimulationDelta(baseModel, simulatedModel, answerPatch, baseAnswers, simulatedAnswers),
  };
}

/**
 * Build the DSGVO information graph. The `generatedAt` timestamp comes from the
 * injectable `clock` (default = system clock); the regulatory tables come from
 * the installed data bundle; `translate` is injected (string-fallback default).
 */
export function buildDsgvoGraphModel(options: any = {}): any {
  const data = getGdprData();
  const clock: ClockFn = typeof options.clock === 'function' ? options.clock : DEFAULT_CLOCK;
  const translate: TranslateFn = typeof options.translate === 'function' ? options.translate : fallbackTranslate;
  const answers = visibleAnswers(normalizeAnswers(options.gdprState || {}, options.flatAnswers));
  const industryCode = options.industryCode || answers['scope-industry'] || 'none';
  const breakdown = generateScoreBreakdown(answers, industryCode);
  const flags = new Set<string>(breakdown.impactFlags || []);
  const nodes = new Map<string, any>();
  const edges: any[] = [];
  const seenEdges = new Set<string>();

  addNode(nodes, {
    id: 'risk:processing',
    type: 'riskLevel',
    label: riskLabel(breakdown.effectiveRiskLevel || breakdown.processingRiskLevel, translate),
    status: breakdown.effectiveRiskLevel || breakdown.processingRiskLevel,
    tone: breakdown.riskTrafficLight || 'grey',
    group: 'assessment',
    description: localized(
      'gdpr.graph.riskDescription',
      'Privacy risk signal derived from answers, DPIA result and risk signals.',
      translate,
    ),
  });
  addNode(nodes, {
    id: 'dpia:status',
    type: 'dpiaStatus',
    label: dpiaLabel(breakdown.dpia?.status, translate),
    status: breakdown.dpia?.status || 'not-required',
    tone: breakdown.dpia?.status === 'required'
      ? 'danger'
      : ['presumed-required', 'recommended', 'review-required'].includes(breakdown.dpia?.status)
        ? 'warning'
        : 'neutral',
    group: 'assessment',
    description: breakdown.dpia?.explanation || '',
    meta: {
      reason: breakdown.dpia?.reason || '',
      article: breakdown.dpia?.article || 'Art. 35 DSGVO',
      wpScore: breakdown.dpia?.wpScore || 0,
    },
  });
  addEdge(edges, seenEdges, {
    from: 'dpia:status',
    to: 'risk:processing',
    type: 'informsRisk',
    label: 'informsRisk',
  });

  for (const section of data.SECTIONS) {
    const sectionId = `section:${section.key}`;
    const progress = buildSectionProgress(section, answers);
    addNode(nodes, {
      id: sectionId,
      type: 'section',
      label: sectionTitle(section.key, translate),
      shortLabel: sectionTag(section.key, translate),
      sectionId: section.key,
      tone: progress.percent === 100 ? 'success' : progress.answered > 0 ? 'warning' : 'neutral',
      group: 'sections',
      meta: {
        ...progress,
        intro: localized(section.introKey, section.intro || '', translate),
      },
    });
    addEdge(edges, seenEdges, {
      from: sectionId,
      to: 'risk:processing',
      type: 'contributesToRisk',
      label: 'contributesToRisk',
    });

    for (const question of section.questions || []) {
      const questionId = `question:${question.id}`;
      const answer = answers[question.id];
      const visible = isVisible(question, answers);
      const answered = hasAnswer(answer);
      const effectiveAnswered = visible && answered;
      const optionsList = answerOptions(question, translate);
      addNode(nodes, {
        id: questionId,
        type: 'question',
        label: questionText(question, translate),
        shortLabel: question.id,
        sectionId: section.key,
        questionId: question.id,
        visible,
        answered: effectiveAnswered,
        tone: !visible ? 'neutral' : effectiveAnswered ? 'success' : 'warning',
        group: 'questions',
        meta: {
          article: question.article || '',
          source: question.source || '',
          answer: effectiveAnswered ? answer : '',
          answerLabel: effectiveAnswered ? answerLabel(question, answer, translate) : '',
          options: optionsList,
          staleAnswer: answered && !visible,
          conditionDeps: question.conditionDeps || [],
          conditionHint: localized(question.conditionHintKey, question.conditionHint || '', translate),
          help: localized(question.helpKey, question.help || '', translate),
        },
      });
      addEdge(edges, seenEdges, {
        from: sectionId,
        to: questionId,
        type: 'contains',
        label: 'contains',
      });

      for (const depId of question.conditionDeps || []) {
        addEdge(edges, seenEdges, {
          from: `question:${depId}`,
          to: questionId,
          type: 'conditionalOn',
          label: 'conditionalOn',
        });
      }

      if (effectiveAnswered) {
        const answerId = `answer:${question.id}`;
        addNode(nodes, {
          id: answerId,
          type: 'answer',
          label: answerLabel(question, answer, translate),
          shortLabel: String(answer),
          sectionId: section.key,
          questionId: question.id,
          tone: 'info',
          group: 'answers',
          meta: { value: answer },
        });
        addEdge(edges, seenEdges, {
          from: questionId,
          to: answerId,
          type: 'answeredWith',
          label: 'answeredWith',
        });
      }

      for (const articleRef of splitArticleRefs(question.article)) {
        const articleId = `article:${normalizeArticleId(articleRef)}`;
        addNode(nodes, {
          id: articleId,
          type: 'article',
          label: articleRef,
          tone: 'article',
          group: 'articles',
          meta: { articleRef, source: 'DSGVO' },
        });
        addEdge(edges, seenEdges, {
          from: questionId,
          to: articleId,
          type: 'cites',
          label: 'cites',
        });
      }

      for (const flag of visible ? impactFlagsForAnswer(question, answer) : []) {
        const cleanFlag = flag.startsWith('wp248:') ? flag.replace('wp248:', '') : flag;
        const flagId = flag.startsWith('wp248:') ? `wp248:${cleanFlag}` : `flag:${cleanFlag}`;
        addEdge(edges, seenEdges, {
          from: questionId,
          to: flagId,
          type: flag.startsWith('wp248:') ? 'contributesToDpia' : 'triggersFlag',
          label: flag.startsWith('wp248:') ? 'contributesToDpia' : 'triggersFlag',
        });
      }
    }
  }

  for (const flag of flags) {
    const flagId = `flag:${flag}`;
    const dangerFlags = [
      'art9-no-exception',
      'art9-exception-unvalidated',
      'art10-no-basis',
      'art22-no-exception',
      'art22-safeguards-missing',
      'art22-special-category-invalid',
      'transfer-no-instrument',
      'transfer-art49-invalid',
      'transfer-assessment-missing',
      'breach-data-subject-notification-gap',
      'art36-prior-consultation-required',
      'dpo-appointment-duty-review',
      'art10',
      'art22',
      'special-categories',
    ];
    addNode(nodes, {
      id: flagId,
      type: 'impactFlag',
      label: flagLabel(flag, translate),
      shortLabel: flag,
      tone: dangerFlags.includes(flag) ? 'danger' : 'warning',
      group: 'risk',
    });
    addEdge(edges, seenEdges, {
      from: flagId,
      to: 'risk:processing',
      type: 'contributesToRisk',
      label: 'contributesToRisk',
    });
  }

  for (const criterion of data.WP248) {
    const active = (breakdown.dpia?.criteria || []).includes(criterion.id);
    const criterionId = `wp248:${criterion.id}`;
    addNode(nodes, {
      id: criterionId,
      type: 'wp248Criterion',
      label: `${criterion.id} - ${localized(criterion.labelKey, criterion.label, translate)}`,
      shortLabel: criterion.id,
      tone: active ? 'warning' : 'neutral',
      active,
      group: 'dpia',
      meta: {
        article: 'Art. 35 DSGVO',
        source: 'EDSA WP248 rev.01',
        reason: active
          ? localized('gdpr.graph.wp248ActiveReason', 'This DPIA criterion is supported by the current assessment answers.', translate)
          : localized('gdpr.graph.wp248InactiveReason', 'This DPIA criterion is not triggered in the current assessment.', translate),
      },
    });
    if (active) {
      addEdge(edges, seenEdges, {
        from: criterionId,
        to: 'dpia:status',
        type: 'contributesToDpia',
        label: 'contributesToDpia',
      });
    }
  }

  const actions = data.getApplicableActions(answers, flags);
  for (const action of actions) {
    const actionId = actionReferenceId(action);
    addNode(nodes, {
      id: actionId,
      type: 'action',
      label: localized(action.tKey, action.t || actionId, translate),
      tone: action.p === 'high' ? 'danger' : action.p === 'medium' ? 'warning' : 'success',
      group: 'actions',
      meta: {
        priority: action.p,
        description: localized(action.dKey, action.d || '', translate),
        reference: action.r || '',
      },
    });
    addEdge(edges, seenEdges, {
      from: 'risk:processing',
      to: actionId,
      type: 'recommendsAction',
      label: 'recommendsAction',
    });
  }

  const nodeList = [...nodes.values()];

  return {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    generatedAt: clock().toISOString(),
    nodes: nodeList,
    edges,
    summary: {
      nodeCount: nodes.size,
      edgeCount: edges.length,
      sectionCount: data.SECTIONS.length,
      questionCount: data.SECTIONS.reduce((sum, section) => sum + (section.questions || []).length, 0),
      answeredCount: nodeList.filter((node) => node.type === 'question' && node.answered === true).length,
      impactFlagCount: flags.size,
      wp248ActiveCount: breakdown.dpia?.criteria?.length || 0,
      actionCount: actions.length,
      riskLevel: breakdown.effectiveRiskLevel || breakdown.processingRiskLevel || 'not-evaluated',
      dpiaStatus: breakdown.dpia?.status || 'not-required',
      industry: industryCode,
    },
  };
}
