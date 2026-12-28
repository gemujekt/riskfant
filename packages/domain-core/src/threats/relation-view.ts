/**
 * @file threats/relation-view.ts
 *
 * Read-side view of threat-to-threat relations (catalogue schema 3.x).
 *
 * The catalogue stores a directed relation (`specializes`, `enables`,
 * `split-from`) only at its source threat, and an undirected relation
 * (`overlaps`, `see-also`, `shares-mitigation`) at both ends. For display both
 * ends of a directed relation should show it: the target reads it in reverse
 * ("Has specialization", "Enabled by", "Split into"). This module derives that
 * reverse reading at read time. It never writes into the catalogue, so
 * catalog.json, its canonical hash, the content-assurance binding and every
 * machine-readable export keep the stored edges only.
 *
 * Rules:
 * - retired threats never appear, neither as holder nor as target;
 * - an undirected edge is shown once per threat, even when the catalogue
 *   stores it at both ends or only at the other end;
 * - a directed edge that both threats store towards each other has two
 *   meanings: each threat shows both, with the reason of the stored edge.
 *   deriveInverseThreatRelations leaves such a pair out, it is stored twice.
 *
 * Pure data operations: no DOM, globals or i18n. Rationale and boundary texts
 * are passed in by the adapter (threat-relation-notes.json).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { isRetiredThreat, type ThreatCatalog } from './catalog-queries.js';

export const DIRECTED_THREAT_RELATION_TYPES = Object.freeze([
  'specializes',
  'enables',
  'split-from',
]) as readonly string[];

export const UNDIRECTED_THREAT_RELATION_TYPES = Object.freeze([
  'overlaps',
  'see-also',
  'shares-mitigation',
]) as readonly string[];

/** True for a relation type that is read differently at its target. */
export function isDirectedThreatRelation(type: unknown): boolean {
  return DIRECTED_THREAT_RELATION_TYPES.includes(String(type || '').trim());
}

/** Bilingual text as stored in threat-relation-notes.json. */
export interface RelationText {
  de?: string;
  en?: string;
}

/** Notes per stored edge: rationale and boundary of `source -type-> target`. */
export interface RelationNote {
  rationale?: RelationText;
  boundary?: RelationText;
}

/** `{ [threatId]: { relations: [{ type, targetId, rationale?, boundary? }] } }` */
export type RelationNotesByThreat = Record<string, { relations?: any[] } | undefined>;

export interface ThreatRelationDisplayRow {
  /** Stored relation type. */
  type: string;
  /** The other threat. */
  targetId: string;
  /** `outgoing`: stored here; `incoming`: reverse reading of a directed edge
   * stored at the other threat; `mutual`: undirected edge. */
  direction: 'outgoing' | 'incoming' | 'mutual';
  /** True when the row is derived at read time (not stored at this threat). */
  derived: boolean;
  strength: number | null;
  /** i18n key of the label for this reading. */
  labelKey: string;
  /** The stored edge the row comes from. */
  storedEdge: { sourceId: string; type: string; targetId: string };
  rationale?: RelationText;
  boundary?: RelationText;
}

/** i18n key of a relation label; `inverse` for the reverse reading. */
export function threatRelationLabelKey(type: string, inverse = false): string {
  const base = `threat.relation.${String(type || '').trim()}`;
  return inverse && isDirectedThreatRelation(type) ? `${base}.inverse` : base;
}

function activeThreatMap(catalog: ThreatCatalog): Map<string, any> {
  const map = new Map<string, any>();
  const threats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  for (const threat of threats) {
    if (!threat || typeof threat !== 'object' || isRetiredThreat(threat)) continue;
    const id = String(threat.id || '').trim();
    if (id) map.set(id, threat);
  }
  return map;
}

function relationsOf(threat: any): any[] {
  return Array.isArray(threat?.relations) ? threat.relations.filter(Boolean) : [];
}

function noteFor(
  notes: RelationNotesByThreat | undefined,
  sourceId: string,
  type: string,
  targetId: string,
): RelationNote {
  const rows = notes?.[sourceId]?.relations;
  if (!Array.isArray(rows)) return {};
  const row = rows.find(
    (item: any) => item && item.type === type && String(item.targetId || '').trim() === targetId,
  );
  if (!row) return {};
  const out: RelationNote = {};
  if (row.rationale) out.rationale = row.rationale;
  if (row.boundary) out.boundary = row.boundary;
  return out;
}

function strengthOf(relation: any): number | null {
  const value = Number(relation?.strength);
  return Number.isFinite(value) ? value : null;
}

/**
 * Reverse readings of all directed edges between active threats whose target
 * does not store the same edge back. Each entry is held by the target
 * (`holderId`) and points back to the source.
 */
export function deriveInverseThreatRelations(
  catalog: ThreatCatalog,
): Array<{ holderId: string; type: string; targetId: string; strength: number | null }> {
  const active = activeThreatMap(catalog);
  const out: Array<{ holderId: string; type: string; targetId: string; strength: number | null }> =
    [];
  const seen = new Set<string>();
  for (const [sourceId, threat] of active) {
    for (const relation of relationsOf(threat)) {
      const type = String(relation.type || '').trim();
      const targetId = String(relation.targetId || '').trim();
      if (!isDirectedThreatRelation(type) || !active.has(targetId) || targetId === sourceId)
        continue;
      const storedBack = relationsOf(active.get(targetId)).some(
        (back: any) => back.type === type && String(back.targetId || '').trim() === sourceId,
      );
      if (storedBack) continue;
      const key = `${targetId}|${type}|${sourceId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ holderId: targetId, type, targetId: sourceId, strength: strengthOf(relation) });
    }
  }
  return out;
}

/**
 * All relations to show for one threat: its stored edges plus the reverse
 * reading of directed edges stored at other threats. Empty for a retired or
 * unknown threat.
 */
export function listThreatRelationsForDisplay(
  catalog: ThreatCatalog,
  threatId: string,
  notes?: RelationNotesByThreat,
): ThreatRelationDisplayRow[] {
  const active = activeThreatMap(catalog);
  const id = String(threatId || '').trim();
  const threat = active.get(id);
  if (!threat) return [];
  const rows: ThreatRelationDisplayRow[] = [];
  const seen = new Set<string>();
  const push = (row: ThreatRelationDisplayRow) => {
    const key = `${row.direction === 'incoming' ? 'in' : 'out'}|${row.type}|${row.targetId}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(row);
  };

  for (const relation of relationsOf(threat)) {
    const type = String(relation.type || '').trim();
    const targetId = String(relation.targetId || '').trim();
    if (!type || !active.has(targetId) || targetId === id) continue;
    const directed = isDirectedThreatRelation(type);
    push({
      type,
      targetId,
      direction: directed ? 'outgoing' : 'mutual',
      derived: false,
      strength: strengthOf(relation),
      labelKey: threatRelationLabelKey(type),
      storedEdge: { sourceId: id, type, targetId },
      ...noteFor(notes, id, type, targetId),
    });
  }

  for (const [otherId, other] of active) {
    if (otherId === id) continue;
    for (const relation of relationsOf(other)) {
      const type = String(relation.type || '').trim();
      if (String(relation.targetId || '').trim() !== id || !type) continue;
      const directed = isDirectedThreatRelation(type);
      const own = noteFor(notes, otherId, type, id);
      push({
        type,
        targetId: otherId,
        direction: directed ? 'incoming' : 'mutual',
        derived: true,
        strength: strengthOf(relation),
        labelKey: threatRelationLabelKey(type, directed),
        storedEdge: { sourceId: otherId, type, targetId: id },
        ...own,
      });
    }
  }
  return rows;
}
