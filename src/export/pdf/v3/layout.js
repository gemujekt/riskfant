/**
 * @file export/pdf/v3/layout.js
 * Layout and function system of the PDF reports:
 *  - six type sizes (every requested size is rounded to the nearest step,
 *    also in helper and table calls),
 *  - navigation with anchors, deferred internal links and page numbers
 *    (one pass, deterministic), external links,
 *  - catalogue additions (language, DisplayDocTitle, bookmark pane, page
 *    labels, XMP) and pinning of /CreationDate (UTC) and /ID,
 *  - optional layout log for the layout gate. It is active only when the
 *    caller explicitly requests it and costs nothing otherwise.
 *
 * Presentation only: the module reads no application state.
 * @module export/pdf/v3/layout
 */

import { sealUserText } from '../../export-text-rules.js';
import { MIDDLE_DOT_SEPARATOR } from '../../../utils/text-patterns.js';

/** The six permitted type sizes in points. */
export const FONT_SIZES = Object.freeze([7.5, 8, 9, 10.5, 13, 20]);

/** Roles of the type sizes. */
export const TYPE = Object.freeze({ title: 20, h1: 13, h2: 10.5, body: 9, small: 8, tiny: 7.5 });

/** Line spacing per role in millimetres. */
export const LEAD = Object.freeze({ title: 8.2, h1: 6.2, h2: 5.2, body: 4.5, small: 4, tiny: 3.6 });

/**
 * Rounds a requested size to the nearest of the six steps. The thresholds are
 * set so that fine gradations (7.1 to 21 pt) fall onto the system without a
 * jump in the reading hierarchy.
 * @param {number} size
 * @returns {number}
 */
export function snapFontSize(size) {
  const value = Number(size);
  if (!Number.isFinite(value)) return TYPE.body;
  if (value <= 7.7) return 7.5;
  if (value <= 8.5) return 8;
  if (value <= 9.8) return 9;
  if (value <= 12) return 10.5;
  if (value <= 17) return 13;
  return 20;
}

const PT_TO_MM = 25.4 / 72;

/**
 * New A4 document for a PDF report: compression on, type sizes rounded to the
 * system, navigation store created. With `{ layoutLog: true }` the document
 * records every text output and every reported container for the layout gate.
 *
 * @param {Function} jsPDF constructor (with the text guard installed)
 * @param {{ layoutLog?: boolean }} [options]
 * @returns {object} jsPDF document
 */
export function createReportDoc(jsPDF, options = {}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const setFontSize = doc.setFontSize.bind(doc);
  doc.setFontSize = (size) => setFontSize(snapFontSize(size));
  doc.__nav = { anchors: new Map(), links: [], deferred: [], heads: [], pairs: [] };
  installFlowTracking(doc);
  if (options.layoutLog === true) installLayoutLog(doc);
  return doc;
}

/**
 * Remembers per page the bottom edge of the last text line. This lets a
 * short chapter continue on the page of the previous one (`flowBottom`).
 */
function installFlowTracking(doc) {
  const bottoms = new Map();
  doc.__flow = bottoms;
  const text = doc.text.bind(doc);
  doc.text = function trackedText(rawValue, x, y, opts, ...rest) {
    // House style in the document: no middle dot as separator and no dashes.
    // The replacement is never wider than the original, so line breaks measured
    // beforehand stay valid.
    const value = houseStyle(rawValue);
    if (typeof y === 'number' && !(opts && opts.angle)) {
      const lines = Array.isArray(value) ? value.length : String(value ?? '').split('\n').length;
      const fs = doc.getFontSize() * PT_TO_MM;
      const bottom = y + (lines - 1) * fs * doc.getLineHeightFactor() + fs * 0.25;
      const page = doc.getCurrentPageInfo().pageNumber;
      if (!bottoms.has(page) || bottoms.get(page) < bottom) bottoms.set(page, bottom);
    }
    return text(value, x, y, opts, ...rest);
  };
}

/**
 * House style: middle dot becomes a comma, no dashes; input of the user stays as entered.
 * A minus before a digit stays a hyphen-minus: the invisible U+2060 (word
 * joiner) after it keeps the shared text rule (exportText in the text guard)
 * from turning it into the WinAnsi substitute en dash; the text guard removes
 * U+2060 afterwards. This way the shared text guard needs no rule of its own
 * for this case.
 */
function houseStyleLine(line) {
  return typeof line === 'string'
    ? sealUserText(line)
        .replace(MIDDLE_DOT_SEPARATOR, ', ')
        .replace(/[\u2013\u2014\u2212]/g, '-')
        .replace(/(^|[\s(=:/])-(?=\d)/g, '$1-\u2060')
    : line;
}

function houseStyle(value) {
  return Array.isArray(value) ? value.map(houseStyleLine) : houseStyleLine(value);
}

/** Bottom edge of the last text on the current page (0 without text). */
export function flowBottom(doc) {
  const page = doc.getCurrentPageInfo().pageNumber;
  return (doc.__flow && doc.__flow.get(page)) || 0;
}

function installLayoutLog(doc) {
  const log = { texts: [], boxes: [], shapes: [], fontSizes: new Set() };
  doc.__layout = log;
  // Drawing operations for the consistency gate (fills, boxes, circles,
  // lines) with colour and line width; observation only.
  const shape = (op, fn) => {
    const original = doc[fn].bind(doc);
    doc[fn] = function loggedShape(...a) {
      try {
        const page = doc.getCurrentPageInfo().pageNumber;
        const fill = typeof doc.getFillColor === 'function' ? doc.getFillColor() : '';
        const draw = typeof doc.getDrawColor === 'function' ? doc.getDrawColor() : '';
        const lw = typeof doc.getLineWidth === 'function' ? doc.getLineWidth() : 0;
        if (op === 'circle')
          log.shapes.push({
            page,
            op,
            x: round(a[0]),
            y: round(a[1]),
            r: round(a[2]),
            paint: a[3] || 'S',
            fill,
            draw,
          });
        else if (op === 'line')
          log.shapes.push({
            page,
            op,
            x: round(a[0]),
            y: round(a[1]),
            x2: round(a[2]),
            y2: round(a[3]),
            lw: round(lw),
            draw,
          });
        else {
          const paint = op === 'rrect' ? a[6] : a[4];
          log.shapes.push({
            page,
            op,
            x: round(a[0]),
            y: round(a[1]),
            w: round(a[2]),
            h: round(a[3]),
            paint: paint || 'S',
            fill,
            draw,
          });
        }
      } catch {
        // The log must never prevent the output.
      }
      return original(...a);
    };
  };
  shape('rect', 'rect');
  shape('rrect', 'roundedRect');
  shape('circle', 'circle');
  shape('line', 'line');
  const text = doc.text.bind(doc);
  doc.text = function loggedText(value, x, y, opts, ...rest) {
    try {
      recordText(doc, log, value, x, y, opts);
    } catch {
      // The log must never prevent the output.
    }
    return text(value, x, y, opts, ...rest);
  };
}

function recordText(doc, log, value, x, y, opts = {}) {
  if (typeof x !== 'number' || typeof y !== 'number') return;
  const size = doc.getFontSize();
  log.fontSizes.add(size);
  const styled = houseStyle(value);
  const lines = Array.isArray(styled) ? styled.map(String) : String(styled ?? '').split('\n');
  const fs = size * PT_TO_MM;
  const lh = fs * (doc.getLineHeightFactor ? doc.getLineHeightFactor() : 1.15);
  const page = doc.getCurrentPageInfo().pageNumber;
  const rotated = Boolean(opts && opts.angle);
  const baseline = opts && opts.baseline;
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    const width = doc.getTextWidth(line);
    let x0 = x;
    if (opts && opts.align === 'right') x0 = x - width;
    else if (opts && opts.align === 'center') x0 = x - width / 2;
    const base = baseline === 'top' ? y + idx * lh + fs * 0.8 : y + idx * lh;
    log.texts.push({
      page,
      text: line,
      size,
      color: typeof doc.getTextColor === 'function' ? doc.getTextColor() : '',
      rotated,
      x0: round(x0),
      x1: round(x0 + width),
      top: round(base - fs * 0.78),
      bottom: round(base + fs * 0.22),
    });
  });
}

function round(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Reports a container (table cell, tag, card, column) to the layout log.
 * `contain: true` means: text whose centre lies in the container must lie
 * entirely inside it. No effect without an active log.
 */
export function logBox(doc, kind, x, y, w, h, extra = {}) {
  const log = doc && doc.__layout;
  if (!log) return;
  log.boxes.push({
    page: doc.getCurrentPageInfo().pageNumber,
    kind,
    x: round(x),
    y: round(y),
    w: round(w),
    h: round(h),
    contain: extra.contain !== false,
    ...extra,
  });
}

// ── Navigation ───────────────────────────────────────────────────────────────

/** Jump target: current page and height (top edge of the target). */
export function setAnchor(doc, key, y) {
  const nav = doc.__nav;
  if (!nav || nav.anchors.has(key)) return;
  nav.anchors.set(key, { page: doc.getCurrentPageInfo().pageNumber, y });
}

/** Returns a jump target or null. */
export function getAnchor(doc, key) {
  return doc.__nav ? doc.__nav.anchors.get(key) || null : null;
}

/**
 * Internal link to a jump target. The target may also appear later in the
 * document: the annotation is set in `resolveNavigation()`.
 * `pair` describes the cross-reference for the reverse-direction check.
 */
export function linkLater(doc, x, y, w, h, key, pair = null) {
  const nav = doc.__nav;
  if (!nav) return;
  nav.links.push({ page: doc.getCurrentPageInfo().pageNumber, x, y, w, h, key, pair });
}

/** External link (immediate). */
export function linkUrl(doc, x, y, w, h, url) {
  if (!url || typeof doc.link !== 'function') return;
  doc.link(x, y, w, h, { url });
  if (doc.__nav) {
    doc.__nav.links.push({
      page: doc.getCurrentPageInfo().pageNumber,
      x,
      y,
      w,
      h,
      url,
      done: true,
    });
  }
}

/**
 * Deferred output that needs the page of a jump target (e.g. the page number
 * "p. 7" in a table cell). `draw(targetPage)` runs in `resolveNavigation()` on
 * the page where the call was made.
 */
export function drawLater(doc, key, draw) {
  const nav = doc.__nav;
  if (!nav) return;
  nav.deferred.push({ page: doc.getCurrentPageInfo().pageNumber, key, draw });
}

/**
 * Sets all deferred links and outputs. If a target is missing, the function
 * throws: a dead internal link is an error, not a silent loss.
 */
export function resolveNavigation(doc) {
  const nav = doc.__nav;
  if (!nav) return;
  const current = doc.getCurrentPageInfo().pageNumber;
  nav.deferred.forEach((entry) => {
    const target = nav.anchors.get(entry.key);
    if (!target) throw new Error(`PDF navigation target missing: ${entry.key}`);
    doc.setPage(entry.page);
    entry.draw(target.page);
  });
  nav.links.forEach((link) => {
    if (link.done) return;
    const target = nav.anchors.get(link.key);
    if (!target) throw new Error(`PDF link target missing: ${link.key}`);
    doc.setPage(link.page);
    doc.link(link.x, link.y, link.w, link.h, {
      pageNumber: target.page,
      top: Math.max(0, target.y - 6),
    });
    link.toPage = target.page;
    link.toY = target.y;
  });
  doc.setPage(current);
}

/**
 * Two-level outline. `tree` = [{ title, key, children?: [...] }].
 * Entries without a jump target are skipped.
 */
export function applyOutlineTree(doc, tree) {
  const outline = doc.outline;
  if (!outline || typeof outline.add !== 'function') return;
  const nav = doc.__nav;
  const add = (parent, node) => {
    const target = nav && nav.anchors.get(node.key);
    const page = target ? target.page : node.page;
    if (!Number.isFinite(page)) return null;
    return outline.add(parent, String(node.title), { pageNumber: page });
  };
  (tree || []).forEach((node) => {
    const item = add(null, node);
    if (!item) return;
    (node.children || []).forEach((child) => add(item, child));
  });
}

// ── Catalogue and metadata ───────────────────────────────────────────────────

/** PDF date string in UTC ("D:20261114100000+00'00'"), independent of the time zone. */
export function pdfUtcDateString(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date(0);
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}+00'00'`;
}

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Catalogue additions and pinned identity:
 * language, bookmark pane on opening, DisplayDocTitle, page labels
 * (cover page with text instead of a number), XMP with the same values as /Info,
 * /CreationDate in UTC and optionally the file ID.
 *
 * @param {object} doc
 * @param {{ lang: string, title: string, subject?: string, author?: string,
 *   keywords?: string, creator?: string, now: Date, fileId?: string,
 *   coverLabel?: string }} meta
 */
export function finalizeReportDoc(doc, meta) {
  const langTag = meta.lang === 'en' ? 'en-GB' : 'de-DE';
  if (typeof doc.setLanguage === 'function') doc.setLanguage(langTag);
  if (typeof doc.setDisplayMode === 'function') {
    doc.setDisplayMode('fullwidth', 'continuous', 'UseOutlines');
  }
  if (typeof doc.viewerPreferences === 'function') doc.viewerPreferences({ DisplayDocTitle: true });
  const coverLabel = String(meta.coverLabel || '').trim();
  if (coverLabel && doc.internal?.events?.subscribe) {
    const escaped = doc.internal.pdfEscape(coverLabel);
    doc.internal.events.subscribe('putCatalog', () => {
      doc.internal.write(`/PageLabels << /Nums [0 << /P (${escaped}) >> 1 << /S /D /St 2 >>] >>`);
    });
  }
  const created = meta.now instanceof Date ? meta.now : new Date(0);
  const iso = `${created.toISOString().slice(0, 19)}Z`;
  if (typeof doc.addMetadata === 'function') {
    const producer = `jsPDF ${doc.constructor?.version || ''}`.trim();
    const xmp =
      '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>' +
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">' +
      '<dc:format>application/pdf</dc:format>' +
      `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlEscape(meta.title)}</rdf:li></rdf:Alt></dc:title>` +
      (meta.author
        ? `<dc:creator><rdf:Seq><rdf:li>${xmlEscape(meta.author)}</rdf:li></rdf:Seq></dc:creator>`
        : '') +
      (meta.subject
        ? `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xmlEscape(meta.subject)}</rdf:li></rdf:Alt></dc:description>`
        : '') +
      `<dc:language><rdf:Bag><rdf:li>${langTag}</rdf:li></rdf:Bag></dc:language>` +
      `<xmp:CreateDate>${iso}</xmp:CreateDate><xmp:MetadataDate>${iso}</xmp:MetadataDate>` +
      (meta.creator ? `<xmp:CreatorTool>${xmlEscape(meta.creator)}</xmp:CreatorTool>` : '') +
      `<pdf:Producer>${xmlEscape(producer)}</pdf:Producer>` +
      (meta.keywords ? `<pdf:Keywords>${xmlEscape(meta.keywords)}</pdf:Keywords>` : '') +
      '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
    doc.addMetadata(xmp, true);
  }
  doc.setCreationDate(pdfUtcDateString(created));
  if (typeof meta.fileId === 'string' && /^[a-f0-9]{32}$/i.test(meta.fileId)) {
    doc.setFileId(meta.fileId);
  }
}

function readOutline(doc) {
  const walk = (nodes) =>
    (nodes || []).map((node) => ({
      title: String(node.title ?? ''),
      page: node.options?.pageNumber ?? null,
      children: walk(node.children),
    }));
  return walk(doc.outline?.root?.children);
}

/** Log for tests: navigation and layout (only with an active log). */
export function readReportProtocol(doc) {
  const nav = doc.__nav || { anchors: new Map(), links: [], heads: [] };
  return {
    anchors: Object.fromEntries(nav.anchors),
    links: nav.links.map(({ page, x, y, w, h, key, url, pair, toPage, toY }) => ({
      page,
      x,
      y,
      w,
      h,
      key,
      url,
      pair,
      toPage,
      toY,
    })),
    heads: nav.heads.slice(),
    outline: readOutline(doc),
    layout: doc.__layout
      ? {
          texts: doc.__layout.texts,
          boxes: doc.__layout.boxes,
          shapes: doc.__layout.shapes,
          fontSizes: [...doc.__layout.fontSizes].sort((a, b) => a - b),
        }
      : null,
  };
}
