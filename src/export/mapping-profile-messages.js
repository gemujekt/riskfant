/**
 * @file export/mapping-profile-messages.js
 * @module export/mapping-profile-messages
 *
 * Translates the TYPED issues of the mapping-profile engine (validation errors,
 * strict render errors, render warnings - {code, params}) into the UI language.
 * Shared by the run layer (toasts) and the manager/editor modal (inline alerts,
 * preview warnings), so an export failure reads the same everywhere and is
 * never an English engine string inside a German UI.
 *
 * i18n families (DE/EN parity, src/i18n/{de,en}.js):
 *   export.mapping.error.<code>      one key per MAPPING_ISSUE_CODES entry
 *   export.mapping.argReason.<code>  one key per MAPPING_ARG_REASON_CODES entry
 */

import { t, hasTranslation } from '../core/i18n.js';

function translate(key, params) {
  try {
    return hasTranslation(key) ? t(key, params) : '';
  } catch {
    return '';
  }
}

/**
 * Localized text of one typed issue. Falls back to the engine's English
 * message (never empty) when a key is unexpectedly missing.
 * @param {{code?: string, params?: object, message?: string}|null|undefined} issue
 * @returns {string}
 */
export function describeMappingIssue(issue) {
  if (!issue || typeof issue !== 'object') return '';
  const params = { ...(issue.params || {}) };
  if (issue.code === 'pipelineArg') {
    params.reasonText = translate(`export.mapping.argReason.${params.reason}`) || '';
  }
  const text = issue.code ? translate(`export.mapping.error.${issue.code}`, params) : '';
  return text || String(issue.message || '');
}

/**
 * First issue of a validation/store result as localized text.
 * @param {{issues?: object[], errors?: string[]}|null|undefined} result
 * @param {string} fallback already localized fallback text
 * @returns {string}
 */
export function describeFirstMappingIssue(result, fallback = '') {
  const issue = Array.isArray(result?.issues) ? result.issues[0] : null;
  if (issue) return describeMappingIssue(issue) || fallback;
  const error = Array.isArray(result?.errors) ? result.errors[0] : '';
  return error || fallback;
}

/**
 * Does a strict render error stem from a profile that maps item.deadlineStatus
 * onto an enum column through an upcoming/due/met map that does not match the
 * app vocabulary? Then the user gets a concrete repair hint.
 * @param {object} profile normalized profile
 * @param {{code?: string, params?: object}} error
 * @returns {boolean}
 */
export function isDeadlineStatusEnumFailure(profile, error) {
  if (!error || error.code !== 'enumDomain') return false;
  const column = error.params?.column;
  const binding = column ? profile?.bindings?.[column] : null;
  return Boolean(binding && binding.from === 'field' && binding.source === 'item.deadlineStatus');
}

/**
 * Localized text of a strict render error (with the deadline-status repair
 * hint where it applies).
 * @param {object} profile normalized profile
 * @param {unknown} error thrown MappingProfileError (or anything else)
 * @param {string} fallback already localized fallback text
 * @returns {string}
 */
export function describeMappingRenderError(profile, error, fallback = '') {
  const typed = error && typeof error === 'object' && error.code ? error : null;
  const base = typed ? describeMappingIssue(typed) : '';
  if (!base) return fallback || String(error?.message || '');
  if (isDeadlineStatusEnumFailure(profile, typed)) {
    const hint = translate('export.mapping.error.deadlineStatusHint', {
      column: typed.params?.column || '',
    });
    return hint ? `${base} ${hint}` : base;
  }
  return base;
}
