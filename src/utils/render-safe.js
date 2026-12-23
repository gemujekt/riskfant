/**
 * Safe DOM rendering helpers for new UI code.
 *
 * New UI should use these helpers instead of assigning event handler
 * attributes or writing raw HTML directly. Existing renderers that still do
 * so are tracked by a repository check and should shrink over time.
 */

import { sanitizeAttr, sanitizeHtml } from './sanitize.js';

export function clearChildren(el) {
  if (!el) return null;
  el.replaceChildren();
  return el;
}

export function setText(el, value) {
  if (!el) return null;
  el.textContent = value == null ? '' : String(value);
  return el;
}

export function setSafeHtml(el, html) {
  if (!el) return null;
  el.innerHTML = sanitizeHtml(html);
  return el;
}

export function setAttr(el, name, value) {
  if (!el || !name) return null;
  if (value == null || value === false) {
    el.removeAttribute(name);
    return el;
  }
  el.setAttribute(name, sanitizeAttr(value));
  return el;
}

export function setAction(el, actionName, data = {}) {
  if (!el) return null;
  setAttr(el, 'data-action', actionName);
  for (const [key, value] of Object.entries(data)) {
    if (!/^[a-z][a-z0-9-]*$/i.test(key)) {
      throw new Error(`Invalid data-action attribute key: ${key}`);
    }
    setAttr(el, `data-${key}`, value);
  }
  return el;
}

export function buttonWithAction({ label, action, className = 'btn', data = {}, title = '' }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  setText(btn, label);
  setAction(btn, action, data);
  if (title) setAttr(btn, 'title', title);
  return btn;
}
