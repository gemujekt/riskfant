// Which dialog opens a file. The content decides, never the name; the dialogs check the file completely.
// No DOM: unit-tested.
import {
  APP_FILE_KINDS as KIND,
  detectAppFileKind,
  parseImportText,
} from '../../../core/import/import-error-taxonomy.js';

/** Largest file any of the dialogs reads (backup and restore); smaller limits are checked there. */
export const START_FILE_MAX_BYTES = 64 * 1024 * 1024;

const OPENS = {
  [KIND.RKF_PROJECT]: 'project',
  [KIND.ASSESSMENT_PACKAGE]: 'package',
  [KIND.COMBINED]: 'combined',
  [KIND.RECOVERY_BACKUP]: 'restore',
  [KIND.PORTFOLIO_EXPORT]: 'restore',
  [KIND.AI_PROPOSALS]: 'proposals',
};
const PRIVATE_KEY = 'rkf-assessment-vault-private-key';
const PROFILE = /^riskfant\.customization-profile\./;
const REPORT = /\.(pdf|docx?|xlsx?|csv|html?|svg|png|txt|md)$/i;
const ARCHIVE = /\.zip$/i;

const refuse = (reason, kind) => ({ opens: null, reason, ...(kind ? { kind } : {}) });

/**
 * @param {{ name?: string, size?: number, text?: string|null, proposalsAvailable?: boolean }} file
 *   `text` is null when the file could not be read; `proposalsAvailable` is false when the open
 *   assessment does not use the standard risk model
 * @returns {{ opens: 'project'|'package'|'combined'|'restore'|'proposals' }
 *   | { opens: null, reason: string, kind?: string }} reason: v2.start.file.<reason>, or 'elsewhere'
 *   for a known kind another place of the application reads
 */
export function recognizeFile({ name = '', size = 0, text = null, proposalsAvailable = true } = {}) {
  if (size > START_FILE_MAX_BYTES) return refuse('tooLarge');
  if (typeof text !== 'string') return refuse('readFailed');
  if (!text.trim()) return refuse('empty');
  const parsed = parseImportText(text);
  if (!parsed.ok) return refuse(ARCHIVE.test(name) ? 'archive' : REPORT.test(name) ? 'report' : 'damaged');
  const { value } = parsed;
  if (value?.exportType === PRIVATE_KEY) return refuse('key');
  if (PROFILE.test(value?.schemaVersion)) return refuse('profile');
  const kind = detectAppFileKind(value);
  if (kind === KIND.UNKNOWN) return refuse('unknown');
  if (kind === KIND.AI_PROPOSALS && !proposalsAvailable) return refuse('proposalsModel', kind);
  return OPENS[kind] ? { opens: OPENS[kind] } : refuse('elsewhere', kind);
}
