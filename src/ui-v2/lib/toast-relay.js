// Shared modules report through components/toast.js, whose layer has no place in the interface. Their
// messages are relayed 1:1 into the interface's toasts (same text, same kind) from the start on; the
// shared layer stays hidden.
import { toast } from '../shell/services.js';

const KINDS = ['success', 'error', 'warning', 'info'];

function relay(node) {
  if (!(node instanceof HTMLElement) || !node.classList.contains('rkf-toast')) return;
  const message = node.querySelector('.rkf-toast__body')?.textContent || node.textContent || '';
  const kind = KINDS.find((k) => node.classList.contains(`rkf-toast--${k}`)) || 'info';
  if (message.trim()) toast(message, { kind, ms: kind === 'error' ? 8000 : 5500 });
}

/** Called once, before the interface is mounted. */
export function installToastRelay() {
  // components/toast.js reuses an existing #rkf-toast-container.
  let host = document.getElementById('rkf-toast-container');
  if (!host) {
    host = document.createElement('div');
    host.id = 'rkf-toast-container';
    document.body.append(host);
  }
  host.hidden = true;
  host.setAttribute('aria-hidden', 'true');
  for (const node of host.children) relay(node);
  new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(relay);
  }).observe(host, { childList: true });
  // Callers without an import of components/toast.js (export/utils.js safeToast) use this hook.
  window.__RKF_APP_TOAST__ = (message, kind = 'info', ms) =>
    toast(String(message || ''), { kind, ms: ms || 5500 });
}
