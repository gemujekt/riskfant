#!/usr/bin/env node
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function check(condition, message) {
  if (!condition) {
    console.error(`  x ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`  ok ${message}`);
  }
}

class FakeElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.attrs = Object.create(null);
    this.children = [];
    this.parentElement = null;
    this.style = {};
    this.dataset = {};
    this.className = '';
    this.textContent = '';
    this.listeners = Object.create(null);
    this.rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  }
  setAttribute(name, value) {
    this.attrs[name] = String(value);
    if (name === 'id') this.id = String(value);
    if (name === 'class') this.className = String(value);
  }
  getAttribute(name) {
    if (name === 'id' && this.id != null) return this.id;
    if (name === 'class' && this.className) return this.className;
    return this.attrs[name] ?? null;
  }
  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  replaceChildren(...children) {
    this.children = [];
    for (const child of children) this.appendChild(child);
  }
  contains(node) {
    for (let current = node; current; current = current.parentElement) {
      if (current === this) return true;
    }
    return false;
  }
  addEventListener(type, handler) {
    (this.listeners[type] ||= []).push(handler);
  }
  click() {
    for (const handler of this.listeners.click || []) {
      handler({ target: this, stopPropagation() {} });
    }
  }
  getBoundingClientRect() {
    if (this.getAttribute('id') === 'sys-type-tooltip') {
      return { ...this.rect, width: 300, height: 120 };
    }
    return this.rect;
  }
  matches(selector) {
    if (selector.startsWith('#')) return this.getAttribute('id') === selector.slice(1);
    if (selector.startsWith('.')) {
      return String(this.className || '').split(/\s+/).includes(selector.slice(1));
    }
    return this.tagName === selector.toUpperCase();
  }
  closest(selector) {
    for (let current = this; current; current = current.parentElement) {
      if (current.matches(selector)) return current;
    }
    return null;
  }
  querySelector(selector) {
    return findFirst(this, (el) => el.matches(selector));
  }
}

function findFirst(root, predicate) {
  for (const child of root.children || []) {
    if (predicate(child)) return child;
    const nested = findFirst(child, predicate);
    if (nested) return nested;
  }
  return null;
}

const documentListeners = Object.create(null);
const fakeBody = new FakeElement('body');

globalThis.document = {
  body: fakeBody,
  createElement(tag) {
    return new FakeElement(tag);
  },
  querySelector(selector) {
    if (fakeBody.matches(selector)) return fakeBody;
    return fakeBody.querySelector(selector);
  },
  addEventListener(type, handler) {
    (documentListeners[type] ||= []).push(handler);
  },
};

globalThis.window = {
  innerWidth: 360,
  innerHeight: 240,
  location: { search: '' },
  addEventListener(type, handler) {
    (this.listeners ||= Object.create(null));
    (this.listeners[type] ||= []).push(handler);
  },
};
globalThis.localStorage = {
  getItem() { return null; },
  setItem() {},
  removeItem() {},
};

function fireDocument(type, event) {
  for (const handler of documentListeners[type] || []) handler(event);
}

console.log('Floating panel tooltip behavior');

const floatingUrl = pathToFileURL(resolve('src/components/floating-panel.js')).href;
const { positionFloatingPanel } = await import(`${floatingUrl}?test=${Date.now()}`);

const panel = new FakeElement('div');
panel.rect = { left: 0, top: 0, right: 300, bottom: 100, width: 300, height: 100 };
const rightEdgeAnchor = new FakeElement('button');
rightEdgeAnchor.rect = { left: 340, right: 354, top: 20, bottom: 34, width: 14, height: 14 };

positionFloatingPanel(panel, rightEdgeAnchor, { width: 300, minWidth: 160, placement: 'side' });
check(panel.style.position === 'fixed', 'floating panel uses fixed positioning');
check(Number(panel.style.left.replace('px', '')) < rightEdgeAnchor.rect.left, 'side placement falls back to the left near the viewport edge');
check(Number(panel.style.top.replace('px', '')) === 20, 'side placement stays top-aligned to the anchor');

const bottomAnchor = new FakeElement('button');
bottomAnchor.rect = { left: 40, right: 80, top: 220, bottom: 234, width: 40, height: 14 };
positionFloatingPanel(panel, bottomAnchor, { width: 300, minWidth: 160, placement: 'below' });
check(Number(panel.style.top.replace('px', '')) < bottomAnchor.rect.top, 'below placement flips above when bottom space is tight');

const tooltipUrl = pathToFileURL(resolve('src/components/tooltip.js')).href;
const { showSysTypeInfo, hideSysTypeInfo } = await import(`${tooltipUrl}?test=${Date.now()}`);

const icon = new FakeElement('button');
icon.setAttribute('class', 'stt-info-icon');
icon.rect = rightEdgeAnchor.rect;
fakeBody.appendChild(icon);

check(showSysTypeInfo('rag-internal', icon) === true, 'system type tooltip opens through floating panel');
const tooltip = document.querySelector('#sys-type-tooltip');
check(tooltip && tooltip.style.display === 'block', 'system type tooltip is visible after opening');
check(tooltip.getAttribute('role') === 'tooltip' && tooltip.getAttribute('aria-live') === 'polite', 'system type tooltip keeps accessibility attributes');
check(Number(tooltip.style.left.replace('px', '')) < icon.rect.left, 'system type tooltip uses side placement with left fallback');

showSysTypeInfo('rag-internal', icon);
check(tooltip.style.display === 'none', 'system type tooltip toggles closed on the same icon');

showSysTypeInfo('rag-internal', icon);
fireDocument('click', { target: new FakeElement('div') });
check(tooltip.style.display === 'none', 'system type tooltip closes on outside click');

showSysTypeInfo('rag-internal', icon);
fireDocument('keydown', { key: 'Escape' });
check(tooltip.style.display === 'none', 'system type tooltip closes on Escape');

showSysTypeInfo('rag-internal', icon);
hideSysTypeInfo();
check(tooltip.style.display === 'none', 'system type tooltip closes through exported hide function');

if (process.exitCode) {
  console.error('\nFloating panel tooltip behavior tests failed');
  process.exit(process.exitCode);
}

console.log('\nFloating panel tooltip behavior tests passed');
