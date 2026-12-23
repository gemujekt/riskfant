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

function numberPx(value) {
  return Number(String(value || '').replace('px', ''));
}

class FakeStyle {
  constructor() {
    this.props = Object.create(null);
  }
  setProperty(name, value) {
    this.props[name] = String(value);
    this[name] = String(value);
  }
  getPropertyValue(name) {
    return this.props[name] || '';
  }
}

class FakeClassList {
  constructor(owner) {
    this.owner = owner;
  }
  add(name) {
    const classes = new Set(String(this.owner.className || '').split(/\s+/).filter(Boolean));
    classes.add(name);
    this.owner.className = [...classes].join(' ');
  }
  remove(...names) {
    const remove = new Set(names);
    const classes = String(this.owner.className || '').split(/\s+/).filter((name) => name && !remove.has(name));
    this.owner.className = classes.join(' ');
  }
  contains(name) {
    return String(this.owner.className || '').split(/\s+/).includes(name);
  }
}

class FakeElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.children = [];
    this.parentElement = null;
    this.style = new FakeStyle();
    this.className = '';
    this.classList = new FakeClassList(this);
    this.textContent = '';
    this.rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    this.offsetWidth = 200;
    this.offsetHeight = 40;
  }
  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  getBoundingClientRect() {
    return this.rect;
  }
}

function findById(root, id) {
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const match = findById(child, id);
    if (match) return match;
  }
  return null;
}

const fakeBody = new FakeElement('body');
const fakeDocumentElement = new FakeElement('html');

globalThis.document = {
  body: fakeBody,
  documentElement: fakeDocumentElement,
  createElement(tag) {
    return new FakeElement(tag);
  },
  getElementById(id) {
    return findById(fakeBody, id);
  },
};

globalThis.window = {
  innerWidth: 900,
  innerHeight: 600,
};

globalThis.getComputedStyle = (node) => ({ zoom: node?.style?.zoom || '1' });
globalThis.requestAnimationFrame = (fn) => {
  fn();
  return 1;
};

console.log('Heatmap tooltip positioning');

const tooltipUrl = pathToFileURL(resolve('src/components/heatmap-tooltip.js')).href;
const { showAppTip } = await import(`${tooltipUrl}?test=${Date.now()}`);

fakeDocumentElement.style.zoom = '0.75';
const zoomedAnchor = new FakeElement('button');
zoomedAnchor.rect = { left: 300, right: 330, top: 300, bottom: 330, width: 30, height: 30 };
showAppTip(zoomedAnchor, '#19 Privilege Accumulation Across Agent Sessions (Risk value: 11)');

const tip = document.getElementById('tt');
check(!!tip, 'tooltip element is created');
check(Math.abs(numberPx(tip.style.left) - 320) < 0.1, 'root zoom is accounted for when positioning the tooltip');
check(Math.abs(numberPx(tip.style.getPropertyValue('--tt-arrow-left')) - 100) < 0.1, 'tooltip arrow remains centered on the zoomed anchor');

fakeDocumentElement.style.zoom = '1';
window.innerWidth = 360;
window.innerHeight = 240;
tip.offsetWidth = 280;
tip.offsetHeight = 48;
const rightEdgeAnchor = new FakeElement('button');
rightEdgeAnchor.rect = { left: 340, right: 354, top: 80, bottom: 94, width: 14, height: 14 };
showAppTip(rightEdgeAnchor, '#20 Right Edge Threat (Risk value: 9)');

check(numberPx(tip.style.left) < rightEdgeAnchor.rect.left, 'tooltip clamps inside the right viewport edge');
check(numberPx(tip.style.getPropertyValue('--tt-arrow-left')) > 240, 'tooltip arrow follows the clamped right-edge anchor');

tip.offsetWidth = 260;
tip.offsetHeight = 120;
const helpAnchor = new FakeElement('button');
helpAnchor.rect = { left: 120, right: 136, top: 120, bottom: 136, width: 16, height: 16 };
showAppTip(helpAnchor, 'S0 Public | S1 Internal | S2 Confidential | S3 Strictly Confidential');

check(tip.classList.contains('tt-help-list'), 'pipe-separated help text uses the vertical help layout');
check(tip.children[0]?.children?.length === 4, 'pipe-separated help text renders as separate rows');
check(tip.children[0]?.children?.[0]?.children?.[0]?.textContent === 'S0', 'help rows expose the leading code as a badge');

if (process.exitCode) {
  console.error('\nHeatmap tooltip positioning tests failed');
  process.exit(process.exitCode);
}

console.log('\nHeatmap tooltip positioning tests passed');
