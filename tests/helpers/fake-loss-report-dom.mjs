/**
 * Minimal DOM for Node tests of the loss report (persistence-error-ui.js):
 * createElement, body, dataset, attribute selectors of the form [data-x] or
 * [data-x="v"], and anchors whose click is recorded as a download. Not a
 * general DOM; only what the report renders.
 */

function camel(name) {
  return name.replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase());
}

class FakeElement {
  constructor(tagName, dom) {
    this.tagName = String(tagName).toUpperCase();
    this.dom = dom;
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attributes = {};
    this.className = '';
    this.textContent = '';
    this.id = '';
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  appendChild(child) {
    child.parentNode?.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    this.children = this.children.filter((node) => node !== child);
    child.parentNode = null;
  }

  remove() {
    this.parentNode?.removeChild(this);
  }

  click() {
    if (this.tagName === 'A') this.dom.downloads.push({ name: this.download, href: this.href });
  }

  descendants() {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }

  /** Descendants matching `[data-x]` or `[data-x="v"]`. */
  querySelectorAll(selector) {
    const match = /^\[data-([a-z-]+)(?:="([^"]*)")?\]$/u.exec(String(selector).trim());
    if (!match) throw new Error(`fake DOM: unsupported selector ${selector}`);
    const key = camel(match[1]);
    return this.descendants().filter(
      (node) =>
        Object.hasOwn(node.dataset, key) &&
        (match[2] === undefined || node.dataset[key] === match[2]),
    );
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  get text() {
    return [this.textContent, ...this.children.map((child) => child.text)].join(' ').trim();
  }
}

export function installFakeLossReportDom({ lang = 'de' } = {}) {
  const dom = { downloads: [] };
  const document = {
    documentElement: { lang },
    createElement: (tag) => new FakeElement(tag, dom),
  };
  document.body = new FakeElement('body', dom);
  dom.document = document;
  globalThis.document = document;
  return dom;
}

export function uninstallFakeLossReportDom() {
  delete globalThis.document;
}

/** The rendered report (`#rkf-loss-report`) or null. */
export function lossReportHost(dom) {
  return dom.document.body.children.find((node) => node.id === 'rkf-loss-report') || null;
}
