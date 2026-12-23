/**
 * @file controls/graph.ts — Threat↔Control↔Obligation↔Evidence graph.
 *
 * Materialises the cross-module GRC graph as a navigable, queryable structure
 * (contract `control-graph.v1`). The graph is DERIVED from the active catalogue,
 * the derived Control-Library and the injected obligation tables; it is not a
 * second data source.
 *
 * Nodes:
 *   - `threat:<id>`     — one per catalogue threat
 *   - `control:<id>`    — one per derived control (a recommendedMitigation)
 *   - `obligation:<id>` — EU-AI-Act obligations (OBLIGATIONS_CATALOG) AND DSGVO
 *                         obligations (articles / Muss-Liste), normalised by a
 *                         single obligation-node adapter
 *   - `evidence:<type>` — one per distinct control evidenceType
 *
 * Edges:
 *   - control  —mitigates→   threat       (from recommendedMitigations)
 *   - threat   —mapsTo→       obligation   (from threat.mappings.euAiAct/.gdpr,
 *                                           carrying the mappingRationale seed)
 *   - obligation —requires→   control      (transitive: obligation ← threat ← control)
 *   - control  —evidencedBy→  evidence     (from evidenceType)
 *
 * `queryGraph(graph, { from, edge, to })` walks the edge set: e.g.
 * "all obligations a threat touches" or "all controls a class of obligations
 * requires". The `mappingRationales` seed (needs-framework-review) rides on the
 * mapsTo edges so curators can promote it to `reviewed` in the overlay.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { getCatalog } from '../threats/catalog-queries.js';
import { threatStableId, threatDisplayName, buildMappingRationales } from '../threats/audit-model.js';
import { buildControlLibrary, type Control } from './library.js';
import { getControlObligationData } from './data.js';

/** Contract version of the graph entity (contracts/control-graph.v1). */
export const CONTROL_GRAPH_SCHEMA_VERSION = 'control-graph.v1';

/** Node kinds in the control graph. */
export type ControlGraphNodeType = 'threat' | 'control' | 'obligation' | 'evidence';

/** Edge kinds in the control graph. */
export type ControlGraphEdgeType = 'mitigates' | 'mapsTo' | 'requires' | 'evidencedBy';

/** A graph node. `id` is namespaced (`<type>:<rawId>`). */
export interface ControlGraphNode {
  id: string;
  type: ControlGraphNodeType;
  label: string;
  /** Obligation provenance: 'eu-ai-act' | 'gdpr' (obligation nodes only). */
  source?: string;
  meta?: Record<string, unknown>;
}

/** A graph edge between two namespaced node ids. */
export interface ControlGraphEdge {
  from: string;
  edge: ControlGraphEdgeType;
  to: string;
  rationaleId?: string;
  confidence?: string;
  reviewStatus?: string;
}

/** The materialised graph (contract `control-graph.v1`). */
export interface ControlGraph {
  schemaVersion: 'control-graph.v1';
  nodes: ControlGraphNode[];
  edges: ControlGraphEdge[];
}

/** Options for {@link buildControlGraph}. */
export interface BuildControlGraphOptions {
  translate?: (key: string) => string;
  reviews?: any;
}

function threatNodeId(threatId: string): string {
  return `threat:${threatId}`;
}
function controlNodeId(controlId: string): string {
  return `control:${controlId}`;
}
function obligationNodeId(obligationId: string): string {
  return `obligation:${obligationId}`;
}
function evidenceNodeId(evidenceType: string): string {
  return `evidence:${evidenceType}`;
}

/**
 * Normalise an EU-AI-Act mapping clause to an obligation id. EU-AI-Act mappings
 * in the catalogue are article references (e.g. "Art. 5"); we key the obligation
 * node on a slugified article token so repeated references collapse onto one
 * node. The first matching catalogue obligation (by `article`) supplies the
 * label/title.
 */
function euAiActObligationId(clause: string): string {
  const text = String(clause || '').trim();
  const article = text.match(/Art\.\s*\d+(?:\(\d+\))?(?:\([a-z]\))?/i)?.[0] || text;
  return `euaiact:${article.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9.()]+/g, '')}`;
}

/** Normalise a DSGVO mapping clause to an obligation id (slugified article). */
function gdprObligationId(clause: string): string {
  const text = String(clause || '').trim();
  const article = text.match(/Art\.\s*\d+(?:\(\d+\))?(?:\([a-z]\))?/i)?.[0] || text;
  return `gdpr:${article.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9.()]+/g, '')}`;
}

/** First EU-AI-Act catalogue obligation whose `article` mentions the clause. */
function findAiActObligationLabel(clause: string): string | null {
  const data = getControlObligationData();
  const article = String(clause || '').match(/Art\.\s*\d+/i)?.[0];
  if (!article) return null;
  for (const entry of Object.values(data.OBLIGATIONS_CATALOG)) {
    if (typeof entry?.article === 'string' && entry.article.includes(article)) {
      return entry.title || article;
    }
  }
  return null;
}

/** Resolve a DSGVO article label from ARTICLE_DB (DE preferred), else the clause. */
function findGdprArticleLabel(clause: string): string | null {
  const data = getControlObligationData();
  const article = String(clause || '').match(/Art\.\s*\d+/i)?.[0];
  if (!article) return null;
  const entry = data.ARTICLE_DB[article] || data.ARTICLE_DB[`${article} DSGVO`];
  if (entry?.t) return entry.t.de || entry.t.en || article;
  return article;
}

function addNode(nodes: Map<string, ControlGraphNode>, node: ControlGraphNode): void {
  if (!node?.id || nodes.has(node.id)) return;
  nodes.set(node.id, node);
}

function addEdge(edges: ControlGraphEdge[], seen: Set<string>, edge: ControlGraphEdge): void {
  if (!edge?.from || !edge?.to || !edge?.edge) return;
  const id = `${edge.from}|${edge.edge}|${edge.to}`;
  if (seen.has(id)) return;
  seen.add(id);
  edges.push(edge);
}

/**
 * Build the control graph from a catalogue (default: active), the derived
 * library and the injected obligation tables.
 *
 * @param catalog the threat catalogue (active catalogue default)
 * @param options `{ translate, reviews }`
 */
export function buildControlGraph(catalog: any = getCatalog(), options: BuildControlGraphOptions = {}): ControlGraph {
  const translate = options.translate;
  const nodes = new Map<string, ControlGraphNode>();
  const edges: ControlGraphEdge[] = [];
  const seenEdges = new Set<string>();

  const threats = catalog.threats || [];
  const library: Control[] = buildControlLibrary(catalog, { translate, reviews: options.reviews });
  const rationales = buildMappingRationales(catalog, { language: 'en', translate, reviews: options.reviews });

  // ── Threat nodes ───────────────────────────────────────────────────────────
  threats.forEach((threat: any, index: number) => {
    const threatId = threatStableId(threat, index);
    addNode(nodes, {
      id: threatNodeId(threatId),
      type: 'threat',
      label: threatDisplayName(threat, translate),
      meta: { phaseId: threat.phaseId || '', riskType: threat.riskType || '' },
    });
  });

  // ── Control nodes + control—mitigates→threat + control—evidencedBy→evidence ──
  for (const control of library) {
    addNode(nodes, {
      id: controlNodeId(control.id),
      type: 'control',
      label: control.title.en || control.title.de,
      meta: { evidenceType: control.evidenceType, ownerRole: control.ownerRole, reviewStatus: control.reviewStatus },
    });
    for (const threatId of control.sourceThreatIds || []) {
      addEdge(edges, seenEdges, { from: controlNodeId(control.id), edge: 'mitigates', to: threatNodeId(threatId) });
    }
    if (control.evidenceType) {
      addNode(nodes, {
        id: evidenceNodeId(control.evidenceType),
        type: 'evidence',
        label: control.evidenceType,
        meta: { evidenceType: control.evidenceType },
      });
      addEdge(edges, seenEdges, { from: controlNodeId(control.id), edge: 'evidencedBy', to: evidenceNodeId(control.evidenceType) });
    }
  }

  // ── Obligation nodes + threat—mapsTo→obligation (carrying rationale seed) ─────
  // The rationale seed (needs-framework-review) is keyed by threat+framework+clause
  // so a curator can later promote the matching mapsTo edge to `reviewed`.
  const rationaleByKey = new Map<string, any>();
  for (const r of rationales) {
    rationaleByKey.set(`${r.threatId}|${r.frameworkId}|${r.clause}`, r);
  }

  threats.forEach((threat: any, index: number) => {
    const threatId = threatStableId(threat, index);
    const euAiActClauses: string[] = Array.isArray(threat?.mappings?.euAiAct) ? threat.mappings.euAiAct : [];
    const gdprClauses: string[] = Array.isArray(threat?.mappings?.gdpr) ? threat.mappings.gdpr : [];

    for (const clause of euAiActClauses) {
      const obId = euAiActObligationId(clause);
      addNode(nodes, {
        id: obligationNodeId(obId),
        type: 'obligation',
        label: findAiActObligationLabel(clause) || clause,
        source: 'eu-ai-act',
        meta: { clause, framework: 'euAiAct' },
      });
      const seed = rationaleByKey.get(`${threatId}|euAiAct|${clause}`);
      addEdge(edges, seenEdges, {
        from: threatNodeId(threatId),
        edge: 'mapsTo',
        to: obligationNodeId(obId),
        rationaleId: seed?.mappingId,
        confidence: seed?.confidence,
        reviewStatus: seed?.reviewStatus || 'needs-framework-review',
      });
    }

    for (const clause of gdprClauses) {
      const obId = gdprObligationId(clause);
      addNode(nodes, {
        id: obligationNodeId(obId),
        type: 'obligation',
        label: findGdprArticleLabel(clause) || clause,
        source: 'gdpr',
        meta: { clause, framework: 'gdpr' },
      });
      const seed = rationaleByKey.get(`${threatId}|gdpr|${clause}`);
      addEdge(edges, seenEdges, {
        from: threatNodeId(threatId),
        edge: 'mapsTo',
        to: obligationNodeId(obId),
        rationaleId: seed?.mappingId,
        confidence: seed?.confidence,
        reviewStatus: seed?.reviewStatus || 'needs-framework-review',
      });
    }
  });

  // ── obligation—requires→control (transitive: obligation ← threat ← control) ──
  // For each mapsTo (threat→obligation), every control that mitigates that threat
  // is a control the obligation requires. Curators may prune this in the overlay.
  const mapsToByThreat = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (edge.edge !== 'mapsTo') continue;
    const set = mapsToByThreat.get(edge.from) || new Set<string>();
    set.add(edge.to);
    mapsToByThreat.set(edge.from, set);
  }
  for (const edge of edges.slice()) {
    if (edge.edge !== 'mitigates') continue;
    const obligations = mapsToByThreat.get(edge.to); // edge.to is the threat node
    if (!obligations) continue;
    for (const obligationId of obligations) {
      addEdge(edges, seenEdges, { from: obligationId, edge: 'requires', to: edge.from }); // edge.from is the control node
    }
  }

  return {
    schemaVersion: CONTROL_GRAPH_SCHEMA_VERSION,
    nodes: [...nodes.values()],
    edges,
  };
}

/**
 * Resolve a `from` selector to a set of concrete node ids. Accepts a concrete
 * node id (`threat:T-009`) or a TYPE selector (`threat`, `obligation`,
 * `control`, `evidence`) meaning "every node of that type".
 */
function resolveFromIds(graph: ControlGraph, from: string): Set<string> {
  if (!from) return new Set(graph.nodes.map((n) => n.id));
  if (from.includes(':')) return new Set([from]);
  return new Set(graph.nodes.filter((n) => n.type === from).map((n) => n.id));
}

/** Whether a node satisfies a `to` selector (type name, concrete id, or absent). */
function matchesTo(node: ControlGraphNode | undefined, to?: string): boolean {
  if (!node) return false;
  if (!to) return true;
  if (to.includes(':')) return node.id === to;
  return node.type === to;
}

/**
 * Navigate the graph. Returns the set of nodes reachable from `from` via `edge`,
 * optionally filtered to a `to` type/id. `from` may be a concrete node id
 * (`threat:T-009`) or a type selector (`obligation`); `to` may be a type
 * (`control`), a concrete id, or omitted (any).
 *
 * Examples:
 *   queryGraph(g, { from: 'threat:T-009', edge: 'mapsTo', to: 'obligation' })
 *   queryGraph(g, { from: 'obligation', edge: 'requires', to: 'control' })
 *
 * @returns the matching target {@link ControlGraphNode}s (de-duplicated, stable order)
 */
export function queryGraph(
  graph: ControlGraph,
  selector: { from?: string; edge: ControlGraphEdgeType; to?: string },
): ControlGraphNode[] {
  if (!graph || !Array.isArray(graph.edges)) return [];
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const fromIds = resolveFromIds(graph, selector.from || '');
  const seen = new Set<string>();
  const out: ControlGraphNode[] = [];
  for (const edge of graph.edges) {
    if (edge.edge !== selector.edge) continue;
    if (!fromIds.has(edge.from)) continue;
    const target = nodeById.get(edge.to);
    if (!matchesTo(target, selector.to)) continue;
    if (target && !seen.has(target.id)) {
      seen.add(target.id);
      out.push(target);
    }
  }
  return out;
}
