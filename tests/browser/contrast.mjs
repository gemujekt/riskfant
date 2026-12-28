// Contrast of what is on the page (WCAG 2.2): text against everything painted behind it, 4.5:1 or 3:1 for
// large text, and the outline of input fields, 3:1. Switched off controls are left out, as in WCAG.

/** Texts and field outlines of the visible page below their limit, one line for each kind of element. */
export const contrastProblems = (page) =>
  page.evaluate(() => {
    const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const known = new Map();
    const parse = (color) => {
      if (!known.has(color)) {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = color === 'none' ? 'transparent' : color;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
        known.set(color, [r, g, b, a / 255]);
      }
      return known.get(color);
    };
    const over = (a, b) => {
      const alpha = a[3] + b[3] * (1 - a[3]);
      return alpha ? [...[0, 1, 2].map((i) => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / alpha), alpha] : [0, 0, 0, 0];
    };
    const light = (color) => {
      const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const css = (e) => getComputedStyle(e);
    const isShape = (e) => e instanceof SVGGeometryElement;
    const surface = (e) => parse(isShape(e) ? css(e).fill : css(e).backgroundColor);
    /** Ratio of a colour at a point; `from` is the element whose surface is the first one behind it. */
    const ratio = (from, x, y, color) => {
      const stack = document.elementsFromPoint(x, y);
      const start = stack.findIndex((e) => e === from || e.contains(from));
      if (start < 0) return null;
      let [front, back] = [parse(color), [0, 0, 0, 0]];
      for (const e of stack.slice(start)) {
        front = over(front, surface(e));
        back = over(back, surface(e));
        const opacity = e.contains(from) ? Number(css(e).opacity) : 1;
        front = [...front.slice(0, 3), front[3] * opacity];
        back = [...back.slice(0, 3), back[3] * opacity];
      }
      const [a, b] = [light(over(front, [255, 255, 255, 1])), light(over(back, [255, 255, 255, 1]))];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const shown = (e, x, y) => {
      for (let p = e; p; p = p.parentElement) {
        const r = p.getBoundingClientRect();
        if (css(p).overflow !== 'visible' && (x < r.left || x > r.right || y < r.top || y > r.bottom)) return false;
      }
      return x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
    };
    const skip = ':disabled, [aria-disabled=true], [hidden], .sr-only, .visually-hidden, option, title, .skip';
    const out = new Map();
    const check = (e, x, y, color, limit, text) => {
      if (e.closest(skip) || !e.checkVisibility({ visibilityProperty: true }) || !shown(e, x, y)) return;
      const value = ratio(e, x, y, color);
      const name = `${e.tagName.toLowerCase()}.${e.getAttribute('class') || ''}`;
      if (value !== null && value < limit) out.set(`${name}${limit}`, `${value.toFixed(2)} of ${limit}: ${name} "${text.trim().slice(0, 40)}"`);
    };
    const root = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
    // Tooltips let the pointer through and would be missing in the stack of a point.
    const solid = new CSSStyleSheet();
    solid.replaceSync('* { pointer-events: auto !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, solid];
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = texts.nextNode(); n; n = texts.nextNode()) {
      const e = n.parentElement;
      if (!n.nodeValue.trim() || ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(e.tagName)) continue;
      range.selectNodeContents(n);
      const box = range.getClientRects()[0];
      if (!box?.width) continue;
      const style = css(e);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      check(e, box.left + Math.min(box.width / 2, 30), box.top + box.height / 2, e instanceof SVGElement ? style.fill : style.color, large ? 3 : 4.5, n.nodeValue);
    }
    for (const e of root.querySelectorAll('input:not([type=checkbox], [type=radio], [type=file]), select, textarea')) {
      const box = e.getBoundingClientRect();
      const [x, y] = [box.left + 6, box.top + box.height / 2];
      if (e.value || !e.placeholder) check(e, x, y, css(e).color, 4.5, e.value || '');
      else check(e, x, y, getComputedStyle(e, '::placeholder').color, 4.5, e.placeholder);
      if (parseFloat(css(e).borderTopWidth) && !e.matches(':focus')) check(e, x, y, css(e).borderTopColor, 3, e.placeholder || e.id);
    }
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== solid);
    return [...out.values()];
  });
