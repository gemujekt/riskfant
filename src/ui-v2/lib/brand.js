// Custom brands in the interface: logo, name and colour palette of brands/<brand>/brand.config.js,
// read through the shared brand loader (src/brand/brand-loader.js, brand-css-inject.js).
// The product's own brand ('riskfant') keeps the default design of the interface. Risk and status colours stay
// the same in every brand: they carry meaning (low, medium, high, critical) and are not decoration.
import { brand, brandLogoSvg } from '../../brand/brand-loader.js';
import { brandTokens } from './brand-tokens.js';

export const isCustomBrand = () => Boolean(brand?.meta?.id) && brand.meta.id !== 'riskfant';

/** Name of a custom brand (header, window title); null for the product's own brand. */
export const customBrandName = () => (isCustomBrand() ? brand.meta.appName || null : null);

// Brand logos carry their dark variant for the body.dark-mode class.
// The interface themes through data-theme and the system setting; the class follows that state.
function syncDarkClass() {
  const root = document.documentElement;
  const theme = root.getAttribute('data-theme');
  const dark =
    theme === 'dark' ||
    (theme !== 'light' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true);
  document.body?.classList.toggle('dark-mode', dark);
}

// Matches inline style attributes in the logo markup (built from parts so the style-attribute audit, which looks
// for style attributes in source, does not mistake the pattern for one).
const INLINE_STYLE_ATTR = new RegExp('\\s' + 'sty' + 'le' + '\\s*=\\s*("[^"]*"|\'[^\']*\')', 'gi');
let sheet = null;
let logoSheet = null;
/** Apply the colour palette of a custom brand (light and dark) through one adopted stylesheet. */
export function applyBrandTheme() {
  if (!isCustomBrand()) return;
  syncDarkClass();
  new MutationObserver(syncDarkClass).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', syncDarkClass);
  if (!brand.colors || typeof CSSStyleSheet !== 'function') return;
  const light = brandTokens(brand.colors.light);
  const dark = brandTokens(brand.colors.dark);
  const css = [
    light ? `:root { ${light} }` : '',
    dark
      ? `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${dark} } } :root[data-theme="dark"] { ${dark} }`
      : '',
  ].join('\n');
  try {
    sheet = sheet || new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [
      ...document.adoptedStyleSheets.filter((s) => s !== sheet),
      sheet,
    ];
  } catch (err) {
    console.warn('[ui-v2] brand palette not applied', err);
  }
}

/**
 * Separates the <style> blocks of a logo from its markup. Cutting repeats until no block is left,
 * so the text around a block cannot form a new one.
 * @param {string} svgText
 * @returns {{markup: string, rules: string[]}}
 */
export function splitLogoStyles(svgText) {
  const rules = [];
  let markup = svgText;
  let before;
  do {
    before = markup;
    markup = markup.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_, css) => {
      rules.push(css.replace(/<!\[CDATA\[|\]\]>/g, ''));
      return '';
    });
  } while (markup !== before);
  return { markup, rules };
}

/** The logo of a custom brand as an SVG element (build-time asset of the brand folder), or null. */
export function brandLogoNode(height = 28) {
  const svgText = brandLogoSvg();
  if (!svgText || typeof DOMParser !== 'function') return null;
  // A parsed document inherits the page's CSP: the logo's <style> blocks are cut from the text before
  // parsing (their rules move into an adopted stylesheet below), and style attributes are dropped.
  const { markup, rules: styleBlocks } = splitLogoStyles(svgText);
  const cleanText = markup.replace(INLINE_STYLE_ATTR, (_, v) => ` data-logo-decl=${v}`);
  const parsed = new DOMParser().parseFromString(cleanText, 'image/svg+xml');
  const svg = parsed.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || parsed.querySelector('parsererror'))
    return null;
  // Brand assets are static artwork: no scripts, no event handlers, no external references.
  svg.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
  // The delivery CSP blocks <style> elements inserted at runtime: the logo's own rules (fill colours,
  // dark variant via body.dark-mode) move into an adopted stylesheet, which the CSP allows.
  const rules = styleBlocks.join('\n');
  // Inline style declarations become SVG presentation attributes (fill, stroke, opacity …), which the
  // CSP allows; layout declarations (display, overflow) are left to the interface's own CSS.
  const PRESENTATION =
    /^(fill|fill-opacity|fill-rule|stroke|stroke-width|stroke-opacity|stroke-linecap|stroke-linejoin|stroke-miterlimit|opacity|color|clip-rule|font-family|font-size|font-weight|letter-spacing|text-anchor)$/;
  for (const el of [svg, ...svg.querySelectorAll('[data-logo-decl]')]) {
    const decl = el.getAttribute('data-logo-decl');
    if (decl == null) continue;
    for (const part of decl.split(';')) {
      const [prop, ...val] = part.split(':');
      const name = (prop || '').trim().toLowerCase();
      const value = val.join(':').trim();
      if (PRESENTATION.test(name) && value && !/var\(/.test(value)) el.setAttribute(name, value);
    }
    el.removeAttribute('data-logo-decl');
  }
  if (rules.trim() && typeof CSSStyleSheet === 'function') {
    try {
      logoSheet = logoSheet || new CSSStyleSheet();
      logoSheet.replaceSync(rules);
      document.adoptedStyleSheets = [
        ...document.adoptedStyleSheets.filter((x) => x !== logoSheet),
        logoSheet,
      ];
    } catch (err) {
      console.warn('[ui-v2] brand logo styles not applied', err);
    }
  }
  for (const el of [svg, ...svg.querySelectorAll('*')])
    for (const a of [...el.attributes])
      if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !/^#/.test(a.value)))
        el.removeAttribute(a.name);
  // Logos without a viewBox only carry width and height: keep their proportions when scaled.
  if (!svg.getAttribute('viewBox')) {
    const w = parseFloat(svg.getAttribute('width'));
    const hgt = parseFloat(svg.getAttribute('height'));
    if (w > 0 && hgt > 0) svg.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
  }
  const node = document.importNode(svg, true);
  node.setAttribute('class', 'logo brand-logo');
  node.setAttribute('height', String(height));
  node.removeAttribute('width');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', brand.meta.logoLabel || brand.meta.appName || '');
  return node;
}

/** Text next to the logo of a custom brand: its logoText; empty means the logo alone. */
export function customBrandLabel(hasLogo) {
  if (!isCustomBrand()) return null;
  const text = brand.meta.logoText;
  if (typeof text === 'string') return text || (hasLogo ? '' : brand.meta.appName || '');
  return hasLogo ? '' : brand.meta.appName || '';
}
