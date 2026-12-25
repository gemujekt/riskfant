/**
 * @file Kinds of files that "Back up & restore" and the import read, and their names in the interface.
 * @module src/ui-v2/lib/source-kinds
 */
import { t } from './rkf.js';

/** Format of the recovery reader (core/recovery/format-router.js) → kind of the source. */
const KIND_OF_FORMAT = new Map([
  ['full-backup', 'full'],
  ['offline-repository', 'startup'],
  ['rkf-project', 'project'],
  ['portfolio-export', 'portfolio'],
  ['combined-assessment', 'assessment'],
  ['assessment-package', 'package'],
  ['encrypted-vault', 'vault'],
]);
const KINDS = new Set(KIND_OF_FORMAT.values());

export const sourceKindOfFormat = (format) => KIND_OF_FORMAT.get(format) || 'other';

/** Name of a kind in the current language; an unknown kind is described, never shown as identifier. */
export const sourceKindName = (kind) =>
  t(`v2.flows.sourceKind.${KINDS.has(kind) ? kind : 'other'}`);
