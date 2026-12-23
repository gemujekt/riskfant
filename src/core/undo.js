/**
 * @file core/undo.js
 * @module core/undo
 *
 * Small shared undo runtime for user-visible reversible actions.
 */

import { toast, toastWithAction } from '../components/toast.js';
import { resolveRuntimeText, runtimeText } from './runtime-i18n.js';

let lastUndo = null;

function tr(key, fallback = '', params = {}) {
  return runtimeText(key, fallback, params);
}

export function setLastUndo(fn, message = 'Action changed', label = 'Undo') {
  if (typeof fn !== 'function') return false;
  lastUndo = fn;
  const messageValue =
    message === 'Action changed'
      ? { key: 'toast.actionChanged', fallback: { de: 'Aktion geändert', en: 'Action changed' } }
      : message;
  const labelValue =
    label === 'Undo' ? { key: 'toast.undo', fallback: { de: 'Rückgängig', en: 'Undo' } } : label;
  const toastMessage = resolveRuntimeText(messageValue, 'toast.actionChanged', {
    de: 'Änderung übernommen',
    en: 'Change applied',
  });
  const actionLabel = resolveRuntimeText(labelValue, 'toast.undo', {
    de: 'Rückgängig',
    en: 'Undo',
  });
  toastWithAction(toastMessage, actionLabel, 'executeLastUndo', 'info', 6000);
  return true;
}

export function clearLastUndo() {
  lastUndo = null;
}

export function hasLastUndo() {
  return typeof lastUndo === 'function';
}

export function executeLastUndo() {
  if (typeof lastUndo !== 'function') return false;
  const fn = lastUndo;
  lastUndo = null;
  fn();
  toast(
    tr('toast.actionUndone', { de: 'Aktion rückgängig gemacht', en: 'Action undone' }),
    'success',
  );
  return true;
}

if (typeof window !== 'undefined') {
  window.__RKF_UNDO__ = {
    clearLastUndo,
    executeLastUndo,
    hasLastUndo,
    setLastUndo,
  };
}
