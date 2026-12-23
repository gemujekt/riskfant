// WCAG contrast helpers of the interface (pure, no DOM): the design tokens and the colour palettes
// of custom brands are checked with the same rule.

/** Minimum contrast of body and hint text (WCAG 2.1 AA, 1.4.3). */
export const TEXT_CONTRAST_MIN = 4.5;

/** Relative luminance of a #rgb or #rrggbb colour; null for anything else. */
export function luminance(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const v = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Contrast ratio of two colours (1 to 21); 0 when one of them is not a plain hex colour. */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)];
  if (x == null || y == null) return 0;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Lowest contrast of a text colour over every given background (unset or non-hex ones are skipped). */
export function minContrast(fg, backgrounds) {
  const bgs = backgrounds.filter((bg) => luminance(bg) != null);
  return bgs.length ? Math.min(...bgs.map((bg) => contrast(fg, bg))) : 0;
}

/**
 * First text colour of `candidates` that stays readable on every background; the last given candidate
 * when none does. Brand palettes keep their own hint colour wherever it is readable.
 */
export function readableText(candidates, backgrounds, min = TEXT_CONTRAST_MIN) {
  const list = candidates.filter(Boolean);
  return list.find((c) => minContrast(c, backgrounds) >= min) || list.at(-1) || null;
}
