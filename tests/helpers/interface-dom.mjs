/**
 * Small document for Node tests that click through interface modules (src/ui-v2): elements with
 * attributes, listeners and text, simple selectors, modal dialogs. No layout, no events beyond
 * `click()` and `emit()`, not a general DOM.
 */
import { registerHooks } from 'node:module';

/** Style sheets and JSON are bundled with the interface; `stubs` replaces modules by path suffix. */
export function installInterfaceLoader(stubs = {}) {
  registerHooks({
    load(url, context, next) {
      const stub = Object.keys(stubs).find((path) => url.endsWith(path));
      if (stub) return { format: 'module', source: stubs[stub], shortCircuit: true };
      if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
      return next(
        url,
        url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context,
      );
    },
  });
}

/** One compound selector: tag, #id, .class, [attribute], [attribute="value"], :not(...) ignored. */
function matches(el, selector) {
  const plain = selector.replace(/:not\([^)]*\)/g, '');
  const tag = /^[a-z][a-z0-9-]*/i.exec(plain)?.[0];
  if (tag && el.tagName !== tag.toUpperCase()) return false;
  for (const [, id] of plain.matchAll(/#([\w-]+)/g)) if (el.attributes.id !== id) return false;
  for (const [, name] of plain.matchAll(/\.([\w-]+)/g))
    if (!(el.attributes.class || '').split(' ').includes(name)) return false;
  for (const [, name, , value] of plain.matchAll(/\[([\w-]+)(="?([^"\]]*)"?)?\]/g))
    if (!(name in el.attributes) || (value !== undefined && el.attributes[name] !== value))
      return false;
  return true;
}

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.attributes = {};
    this.dataset = {};
    this.childNodes = [];
    this.parentNode = null;
    this.listeners = {};
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  }
  get children() {
    return this.childNodes.filter((node) => node.nodeType === 1);
  }
  get childElementCount() {
    return this.children.length;
  }
  get textContent() {
    return this.childNodes.map((node) => node.textContent).join('');
  }
  set textContent(text) {
    this.replaceChildren(String(text));
  }
  get isConnected() {
    return this === globalThis.document.body || Boolean(this.parentNode?.isConnected);
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] ?? null;
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }
  append(...nodes) {
    for (const node of nodes) {
      const child = typeof node === 'string' ? { nodeType: 3, textContent: node } : node;
      child.remove?.();
      child.parentNode = this;
      this.childNodes.push(child);
    }
  }
  appendChild(node) {
    this.append(node);
    return node;
  }
  replaceChildren(...nodes) {
    for (const node of this.childNodes) node.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }
  remove() {
    if (this.parentNode)
      this.parentNode.childNodes = this.parentNode.childNodes.filter((node) => node !== this);
    this.parentNode = null;
  }
  contains(node) {
    for (let at = node; at; at = at.parentNode) if (at === this) return true;
    return false;
  }
  closest() {
    return null;
  }
  querySelectorAll(selectors) {
    const all = this.children.flatMap((el) => [el, ...el.querySelectorAll('*')]);
    if (selectors === '*') return all;
    // The last compound decides; the tests look for single elements.
    const last = selectors.split(',').map((selector) => selector.trim().split(/\s+/).at(-1));
    return all.filter((el) => last.some((selector) => matches(el, selector)));
  }
  querySelector(selectors) {
    return this.querySelectorAll(selectors)[0] || null;
  }
  addEventListener(type, listener) {
    (this.listeners[type] ||= []).push(listener);
  }
  removeEventListener() {}
  /** Calls the listeners and waits for them. */
  async emit(type, event = {}) {
    for (const listener of this.listeners[type] || []) await listener({ target: this, ...event });
  }
  click() {
    return this.emit('click');
  }
  showModal() {
    this.attributes.open = '';
  }
  close() {
    delete this.attributes.open;
  }
  focus() {}
  getClientRects() {
    return [];
  }
}

export function installInterfaceDom() {
  const body = new Element('body');
  Object.assign(globalThis, {
    document: {
      body,
      head: new Element('head'),
      documentElement: new Element('html'),
      activeElement: body,
      adoptedStyleSheets: [],
      createElement: (tag) => new Element(tag),
      createElementNS: (_, tag) => new Element(tag),
      createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
      addEventListener() {},
      querySelector: (selector) => body.querySelector(selector),
      querySelectorAll: (selector) => body.querySelectorAll(selector),
      getElementById: (id) => body.querySelector(`#${id}`),
    },
    CSSStyleSheet: class {
      cssRules = [];
      insertRule() {}
    },
    requestAnimationFrame: (run) => setTimeout(run),
  });
  return body;
}
