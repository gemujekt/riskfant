// Interface tokens of a custom brand (pure, no DOM, testable in Node): brands/<brand>/brand.config.js
// palettes mapped onto the tokens of styles/tokens.css.
import { contrast, readableText } from './contrast.js';

// Interface tokens (styles/tokens.css) from the brand palette.
export function brandTokens(c) {
  if (!c?.accent) return '';
  const ink = c.textPrimary || '#1a1a18';
  const card = c.bgCard || c.bgPrimary || '#ffffff';
  const onAccent = contrast('#ffffff', c.accent) >= 4.5 ? '#ffffff' : ink;
  // Hint and secondary text must stay readable (4.5:1) on every surface the interface puts them on;
  // a brand hint colour below that falls back to the next stronger text colour of the same palette.
  const surfaces = [card, c.bgPrimary, c.bgSecondary, c.bgHover];
  const secondary = c.textSecondary ? readableText([c.textSecondary, ink], surfaces) : null;
  const tertiary = c.textTertiary
    ? readableText([c.textTertiary, secondary || ink], surfaces)
    : null;
  const entries = {
    '--accent': c.accent,
    '--accent-hover': `color-mix(in srgb, ${c.accent} 85%, ${ink})`,
    '--accent-ink': onAccent,
    '--accent-soft': `color-mix(in srgb, ${c.accent} 12%, ${card})`,
    '--accent-line': `color-mix(in srgb, ${c.accent} 38%, ${card})`,
    '--bg': c.bgSecondary,
    '--surface': card,
    '--surface-2': c.bgPrimary,
    '--sunken': c.bgHover,
    '--ink': c.textPrimary,
    '--ink-2': secondary,
    '--muted': secondary,
    '--faint': tertiary,
    '--line': c.borderLight,
    '--line-strong': c.borderMed,
    '--line-soft': c.borderLight ? `color-mix(in srgb, ${c.borderLight} 60%, ${card})` : null,
  };
  return Object.entries(entries)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ');
}
