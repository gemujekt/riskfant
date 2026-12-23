/**
 * @file export/pdf/report-gdpr.js
 * Checkpoint labels of the GDPR report.
 *
 * The GDPR report itself is rendered by ./v3/gdpr.js. This module keeps the one
 * label helper that the renderer and its data model (./report-gdpr-v2.js)
 * share, so view and report name a checkpoint the same way.
 *
 * @module export/pdf/report-gdpr
 */

import { gdprCheckpointLabelKey } from '../gdpr-findings.js';
import { tPdf } from './report-shared.js';

export function privacyCheckpointLabel(flagId) {
  // One checkpoint set for view and reports (export/gdpr-findings.js).
  const key = gdprCheckpointLabelKey(flagId);
  if (!key) return '';
  const translated = tPdf(key);
  return translated && translated !== key ? translated : flagId;
}
