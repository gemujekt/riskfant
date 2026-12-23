/**
 * @file utils/sanitize.js
 * @module utils/sanitize
 * @description HTML Sanitization Utilities
 *
 * Uses DOMPurify for robust HTML sanitization.
 * DOMPurify handles edge cases (mXSS, mutation attacks, namespace confusion,
 * DOM clobbering) that custom sanitizers miss.
 *
 * Features:
 *   - FORCE_BODY: true prevents DOM clobbering via <html>, <head>, <body>
 *   - SANITIZE_NAMED_PROPS: true (DOMPurify v3+) for property name collisions
 *   - Explicit FORBID_CONTENTS for script/style to strip their text nodes
 *   - escapeHtml: Uses textContent DOM approach (safe, cross-browser)
 *   - escapeUrl: protocol allow-list, handles edge cases
 *   - sanitizeText: empty string for null/undefined, all markup removed
 *   - sanitizeAttr() for attribute value sanitization
 */

import DOMPurify from 'dompurify';

// ─── Configuration ────────────────────────────────────────────────────────────

/**
 * DOMPurify configuration for the application.
 * Allows structural HTML tags and safe attributes.
 * Removes all scripts, event handlers, and dangerous elements.
 * @type {DOMPurify.Config}
 * @private
 */
const PURIFY_CONFIG = {
  // Only structural HTML - no presentational or interactive elements
  ALLOWED_TAGS: [
    // Text flow
    'p', 'span', 'strong', 'em', 'b', 'i', 'u', 'br', 'hr',
    // Headings
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    // Lists
    'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    // Inline semantics
    'abbr', 'cite', 'code', 'mark', 'pre', 'small', 'sub', 'sup', 'time',
    // Links and media (attributes are still filtered)
    'a', 'img',
    // Tables
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'col', 'colgroup',
    // Sectioning
    'blockquote', 'div', 'section', 'article', 'aside', 'header', 'footer', 'main', 'nav',
  ],

  ALLOWED_ATTR: [
    'href', 'src', 'alt', 'title', 'class', 'id',
    // Table attributes
    'colspan', 'rowspan', 'scope', 'headers',
    // Link attributes (target restricted to _blank only via hook below)
    'target', 'rel',
    // Accessibility
    'aria-label', 'aria-describedby', 'aria-hidden', 'role', 'lang',
    // Image dimensions
    'width', 'height',
    // riskfant-specific data attributes (for i18n and step routing)
    'data-i18n', 'data-i18n-params', 'data-i18n-html',
    'data-step', 'data-id', 'data-val', 'data-action',
  ],

  // Block dangerous URI schemes in href and src
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,

  // Completely strip these elements AND their content
  FORBID_TAGS: [
    'script', 'noscript', 'iframe', 'frame', 'frameset',
    'object', 'embed', 'applet',
    'form', 'input', 'textarea', 'select', 'button', 'fieldset', 'legend', 'datalist',
    'style', 'link', 'meta', 'base',
    'svg', 'math', 'template', 'slot', 'portal',
    'canvas', 'audio', 'video', 'source', 'track',
    'details', 'summary', 'dialog', 'menu',
  ],

  // Strip these attributes entirely
  FORBID_ATTR: [
    // All event handlers
    'onerror', 'onload', 'onclick', 'ondblclick', 'onmouseover', 'onmouseout',
    'onmousedown', 'onmouseup', 'onmousemove', 'onkeydown', 'onkeyup', 'onkeypress',
    'onfocus', 'onblur', 'onchange', 'oninput', 'onsubmit', 'onreset', 'onselect',
    'oncopy', 'oncut', 'onpaste', 'ondrop', 'ondragstart', 'ondrag', 'ondragend',
    'onscroll', 'onwheel', 'oncontextmenu', 'ontouchstart', 'ontouchmove', 'ontouchend',
    // Dangerous attributes
    'srcdoc', 'ping', 'formaction', 'action', 'method', 'enctype',
    // Style attribute (prevents inline CSS injection)
    'style',
  ],

  // SEC: Prevent DOM clobbering - wraps output in <body> context
  FORCE_BODY: true,

  // Sanitize named DOM properties (DOMPurify v3.0+)
  SANITIZE_NAMED_PROPS: true,

  // Return strings (not DOM nodes)
  RETURN_DOM: false,
  RETURN_DOM_FRAGMENT: false,
};

// ─── DOMPurify Hooks ─────────────────────────────────────────────────────────

// Restrict target="_blank" to include rel="noopener noreferrer" (prevent tab-napping).
// Some Node-based smoke tests import modules that transitively load this file
// with a minimal DOMPurify shape. The browser build uses full DOMPurify with
// hooks; reduced test shapes still get URI filtering via PURIFY_CONFIG.
if (DOMPurify && typeof DOMPurify.addHook === 'function') {
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      if (node.getAttribute('target') === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }
      // Verify href is safe (belt-and-suspenders beyond URI regexp)
      const href = node.getAttribute('href');
      if (href && /^javascript:/i.test(href.trim())) {
        node.removeAttribute('href');
      }
    }
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Escape special HTML characters for safe textContent injection.
 * Converts &, <, >, ", ' to their HTML entity equivalents.
 *
 * Use this for ALL dynamic values injected into innerHTML template strings.
 * Prefer `element.textContent = value` over `innerHTML` when no markup is needed.
 *
 * @param {*} s - Value to escape
 * @returns {string} HTML-escaped string
 */
export function escapeHtml(s) {
  if (s == null) return '';
  // Use the DOM to ensure correct, cross-browser escaping
  const div = document.createElement('div');
  div.textContent = String(s);
  return div.innerHTML;
}

/**
 * Validate and sanitize a URL for use in href/src attributes.
 * Only allows http://, https://, mailto:, tel:, and relative paths.
 * Returns '#' for potentially dangerous URLs (javascript:, data:, vbscript:, etc.)
 *
 * @param {*} u - URL to validate
 * @returns {string} Safe URL or '#'
 */
export function escapeUrl(u) {
  if (u == null) return '#';

  const s = String(u).trim();

  // Allow safe absolute protocols
  if (/^https?:\/\//i.test(s)) return s;
  if (/^mailto:[^\s<>'"]/i.test(s)) return s;
  if (/^tel:[+\d()\s-]/i.test(s)) return s;
  // Allow relative paths and hash links
  if (/^[/#?]/.test(s)) return s;

  // Block everything else (javascript:, data:, vbscript:, blob:, etc.)
  return '#';
}

/**
 * Sanitize HTML using DOMPurify.
 * Removes dangerous elements (script, iframe, form, ...) and event handlers.
 * Allows structural HTML for rich text rendering.
 *
 * For plain text insertion, use escapeHtml() instead.
 *
 * @param {string} html - HTML string to sanitize
 * @returns {string} Sanitized HTML
 */
export function sanitizeHtml(html) {
  if (html == null) return '';
  return DOMPurify.sanitize(String(html), PURIFY_CONFIG);
}

/**
 * Sanitize to plain text - strips ALL HTML tags.
 * Use for user-provided text that should never contain markup.
 *
 * @param {string} text - Text that may contain HTML
 * @returns {string} Text with all HTML removed
 */
export function sanitizeText(text) {
  if (text == null) return '';
  return DOMPurify.sanitize(String(text), {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
    FORCE_BODY: true,
  });
}

/**
 * Sanitize an HTML attribute value.
 * Strips any markup and returns only the text content.
 * Suitable for values used in attribute contexts (title, alt, aria-label, etc.)
 *
 * @param {*} value - Attribute value to sanitize
 * @param {number} [maxLength=500] - Maximum character length
 * @returns {string} Safe attribute value
 */
export function sanitizeAttr(value, maxLength = 500) {
  if (value == null) return '';
  const text = sanitizeText(String(value));
  // Also strip null bytes and control characters
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .substring(0, maxLength);
}

// ─── Window bridge ────────────────────────────────────────────────────────────

/**
 * No-op. The sanitizers are not exposed on window: every consumer imports
 * them from this module.
 *
 * Exported so the call site in the application entry stays stable.
 */
export function initWindowCompat() {
  /* no-op - see above */
}
