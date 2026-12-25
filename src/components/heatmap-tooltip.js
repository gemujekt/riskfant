/**
 * @file components/heatmap-tooltip.js
 * @module components/heatmap-tooltip
 *
 * Modern tooltip display for delegated heatmap/help hover actions.
 */

import { listEntries } from '../utils/text-patterns.js';

let hideTimer = null;

function tooltipElement() {
  if (typeof document === 'undefined') return null;
  let tip = document.getElementById('tt');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'tt';
    document.body?.appendChild(tip);
  }
  return tip;
}

function formatTooltip(rawText) {
  const raw = String(rawText || '').trim();
  const firstNumber = raw.search(/#\d+\s/);
  const isThreatScoreTip = firstNumber >= 0 && /\([^:()]+:\s*\d+\)/.test(raw.slice(firstNumber));
  const rows = listEntries(raw, '|');

  if (isThreatScoreTip) {
    return {
      kind: 'threat-list',
      rows: rows.slice(0, 10),
      truncated: rows.length > 10,
    };
  }

  if (rows.length > 1) {
    return {
      kind: 'help-list',
      rows,
      truncated: false,
    };
  }

  return {
    kind: 'plain',
    rows: raw ? [raw] : [],
    truncated: false,
  };
}

function clearTooltip(tip) {
  tip.textContent = '';
  if (Array.isArray(tip.children)) {
    tip.children.length = 0;
    return;
  }
  while (tip.firstChild) {
    tip.removeChild(tip.firstChild);
  }
}

function splitRow(row) {
  const text = String(row || '').trim();
  const match = text.match(/^([A-Za-z]{1,5}\d{0,2}|\d{1,2})\s*(?:[-:\u2013]\s*)?(\S.*)$/);
  if (!match) return { badge: '', text };
  return { badge: match[1], text: match[2].trim() };
}

function appendHelpRow(parent, row, forcePlain = false) {
  const item = document.createElement('div');
  item.className = forcePlain ? 'tt-help-row tt-help-row-plain' : 'tt-help-row';
  const { badge, text } = forcePlain ? { badge: '', text: row } : splitRow(row);

  if (badge) {
    const badgeEl = document.createElement('span');
    badgeEl.className = 'tt-help-badge';
    badgeEl.textContent = badge;
    item.appendChild(badgeEl);
  }

  const textEl = document.createElement('span');
  textEl.className = 'tt-help-text';
  textEl.textContent = text;
  item.appendChild(textEl);
  parent.appendChild(item);
}

function renderTooltipContent(tip, formatted) {
  clearTooltip(tip);

  if (!formatted.rows.length) return;

  if (formatted.kind === 'threat-list') {
    const list = document.createElement('div');
    list.className = 'tt-threat-list';
    formatted.rows.forEach((row) => {
      const item = document.createElement('div');
      item.className = 'tt-threat-row';
      item.textContent = row;
      list.appendChild(item);
    });
    if (formatted.truncated) {
      const more = document.createElement('div');
      more.className = 'tt-threat-more';
      more.textContent = '...';
      list.appendChild(more);
    }
    tip.appendChild(list);
    return;
  }

  const body = document.createElement('div');
  body.className = 'tt-help-body';
  formatted.rows.forEach((row) => appendHelpRow(body, row, formatted.kind === 'plain'));
  tip.appendChild(body);
}

function rootZoom() {
  if (typeof document === 'undefined') return 1;
  const raw = document.documentElement?.style?.zoom
    || (typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement).zoom : '');
  const parsed = Number.parseFloat(raw || '1');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function positionTooltip(tip, anchor, layoutKind) {
  if (!anchor || typeof anchor.getBoundingClientRect !== 'function') return;
  const rect = anchor.getBoundingClientRect();
  const viewportWidth = window.innerWidth || document.documentElement?.clientWidth || 1024;
  const viewportHeight = window.innerHeight || document.documentElement?.clientHeight || 768;
  const zoom = rootZoom();
  const viewportCss = {
    width: viewportWidth / zoom,
    height: viewportHeight / zoom,
  };
  const rectCss = {
    left: rect.left / zoom,
    right: rect.right / zoom,
    top: rect.top / zoom,
    bottom: rect.bottom / zoom,
    width: rect.width / zoom,
    height: rect.height / zoom,
  };
  const margin = 8 / zoom;
  const gap = 10 / zoom;
  const maxVisualWidth = layoutKind === 'threat-list' ? 520 : 300;
  const maxWidth = Math.min(maxVisualWidth / zoom, viewportCss.width - margin * 2);

  tip.style.maxWidth = `${maxWidth}px`;
  tip.style.whiteSpace = 'normal';
  if (layoutKind === 'threat-list') {
    tip.style.width = 'max-content';
    tip.style.wordBreak = 'normal';
    tip.style.overflowWrap = 'normal';
  } else {
    tip.style.whiteSpace = 'normal';
    tip.style.width = '';
    tip.style.wordBreak = 'break-word';
    tip.style.overflowWrap = 'break-word';
  }

  const width = Math.min(tip.offsetWidth || maxWidth, maxWidth);
  const height = tip.offsetHeight || 0;
  const anchorCenter = rectCss.left + rectCss.width / 2;
  const left = Math.max(
    margin,
    Math.min(anchorCenter - width / 2, viewportCss.width - width - margin),
  );
  const spaceAbove = rectCss.top - margin;
  const spaceBelow = viewportCss.height - rectCss.bottom - margin;
  const canFitAbove = spaceAbove >= height + gap;
  const canFitBelow = spaceBelow >= height + gap;
  const placeAbove = canFitAbove && (!canFitBelow || spaceAbove >= spaceBelow);
  let top = placeAbove ? rectCss.top - height - gap : rectCss.bottom + gap;

  tip.classList.remove('pos-above', 'pos-below');
  if (top < margin) {
    top = canFitBelow ? rectCss.bottom + gap : margin;
    tip.classList.add('pos-below');
  } else {
    tip.classList.add(placeAbove ? 'pos-above' : 'pos-below');
  }
  if (top + height > viewportCss.height - margin) {
    top = Math.max(margin, viewportCss.height - height - margin);
  }

  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  const arrowLeft = Math.max(12, Math.min(width - 12, anchorCenter - left));
  tip.style.setProperty('--tt-arrow-left', `${arrowLeft}px`);
}

/**
 * Show a delegated tooltip.
 *
 * @param {HTMLElement} anchor
 * @param {string} rawText
 */
export function showAppTip(anchor, rawText) {
  if (hideTimer) clearTimeout(hideTimer);
  const tip = tooltipElement();
  if (!tip) return;

  const formatted = formatTooltip(rawText);
  tip.className = `show tt-${formatted.kind}`;
  renderTooltipContent(tip, formatted);
  tip.style.visibility = 'hidden';

  requestAnimationFrame(() => {
    positionTooltip(tip, anchor, formatted.kind);
    tip.style.visibility = 'visible';
  });
}

/**
 * Hide the delegated tooltip.
 */
export function hideAppTip() {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    const tip = tooltipElement();
    if (tip) tip.className = '';
  }, 120);
}
