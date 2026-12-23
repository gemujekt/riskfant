// Element-specific styling without inline styles (strict delivery CSP).
// Values that depend on runtime data (progress widths, popover positions, grid columns) are written as
// class rules into ONE constructed stylesheet adopted by the document. Elements never carry a style
// attribute, and no <style> element is created at runtime.

let sheet = null;
const records = new WeakMap(); // element -> class name
let counter = 0;

function ensureSheet() {
  if (sheet) return sheet;
  sheet = new CSSStyleSheet();
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return sheet;
}

const kebab = (prop) =>
  prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const safeValue = (v) => String(v).replace(/[{};<>]/g, '');
const declarations = (decl) =>
  Object.entries(decl || {})
    .filter(([, v]) => v !== null && v !== undefined && v !== false && v !== '')
    .map(([k, v]) => `${kebab(k)}:${safeValue(v)}`)
    .join(';');

// Rules of elements that left the document are dropped from time to time (popovers, tooltips).
function prune() {
  const s = ensureSheet();
  for (let i = s.cssRules.length - 1; i >= 0; i -= 1) {
    const sel = s.cssRules[i].selectorText || '';
    if (sel.startsWith('.ui-dyn-') && !document.querySelector(sel)) s.deleteRule(i);
  }
}

/** Set (replace) the element-specific declarations of `el`, e.g. css(bar, { width: '40%' }). */
export function css(el, decl) {
  if (!el || typeof document === 'undefined') return el;
  const s = ensureSheet();
  let cls = records.get(el);
  if (!cls) {
    counter += 1;
    cls = `ui-dyn-${counter}`;
    records.set(el, cls);
    el.classList.add(cls);
    if (counter % 400 === 0) queueMicrotask(prune);
  }
  const selector = `.${cls}`;
  const rules = s.cssRules;
  for (let i = 0; i < rules.length; i += 1) {
    if (rules[i].selectorText === selector) {
      s.deleteRule(i);
      break;
    }
  }
  const body = declarations(decl);
  if (body) s.insertRule(`${selector}{${body}}`, rules.length);
  return el;
}
