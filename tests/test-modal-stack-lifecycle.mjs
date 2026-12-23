#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

console.log('Modal stack lifecycle');

const modal = readFileSync(resolve('src/components/modal.js'), 'utf8');

assert.match(
  modal,
  /const previouslyFocused = document\.activeElement;\s*_previouslyFocused = previouslyFocused;/,
  'showModal should capture focus per modal instance',
);
assert.match(
  modal,
  /if \(_currentModal === controller\) \{[\s\S]*_currentModal = null;[\s\S]*previouslyFocused\.focus\(\);/,
  'a closing older modal must not clear or steal focus from a newer modal',
);
assert.match(
  modal,
  /let closing = false;[\s\S]*close\(\) \{[\s\S]*if \(closing\) return;[\s\S]*closing = true;/,
  'modal close should be idempotent so callbacks cannot fire twice',
);
assert.doesNotMatch(
  modal,
  /setTimeout\(\(\) => \{[\s\S]*overlay\.parentNode\?\.removeChild\(overlay\);\s*_currentModal = null;/,
  'modal close timeout must not blindly clear the global current modal reference',
);

console.log('  ok modal close timeouts preserve newer modal state');

// An OPEN modal builds its body once from t() and is not re-translated, so
// it must close on a language switch (mirrors language-menu/action-menu). Only
// CLOSEABLE modals - a forced flow must survive a language change.
assert.match(
  modal,
  /on\(\s*'language-changed'[\s\S]*?_currentModal[\s\S]*?closeable !== false[\s\S]*?closeModal\(\)/,
  'an open closeable modal must close on language-changed (no stale-language dialog)',
);
assert.match(
  modal,
  /const controller = \{[\s\S]*?closeable,/,
  'the controller must expose `closeable` so the language-changed guard can skip forced modals',
);

console.log('  ok open modal closes on language switch (no stale-language dialog)');

// Programmatically focused descriptions/headings use tabindex="-1" and are
// therefore intentionally absent from the regular focusable list. Both Tab
// directions must still wrap inside the dialog instead of reaching the page
// behind the modal.
assert.match(
  modal,
  /const activeIndex = focusable\.indexOf\(document\.activeElement\);/,
  'focus trapping must distinguish an active descriptive element outside the regular tab order',
);
assert.match(
  modal,
  /if \(activeIndex <= 0\) \{\s*e\.preventDefault\(\);\s*last\.focus\(\);\s*\}/,
  'Shift+Tab from a programmatically focused description must wrap to the final modal action',
);
assert.match(
  modal,
  /activeIndex === -1 \|\| activeIndex === focusable\.length - 1[\s\S]*?first\.focus\(\)/,
  'Tab from a programmatically focused description must wrap to the first modal action',
);
assert.match(
  modal,
  /container\.closest\('\[inert\]'\)[\s\S]*visibleOverlays\.at\(-1\)[\s\S]*!topmostOverlay\.contains\(container\)/,
  'an underlying modal focus trap must yield to the topmost in-app confirmation',
);
assert.match(
  modal,
  /const escHandler = \(e\) => \{[\s\S]*visibleOverlays\.at\(-1\)[\s\S]*!topmostOverlay\.contains\(box\)[\s\S]*controller\.close\(\)/,
  'Escape in a nested confirmation must not close the underlying application modal',
);

console.log('  ok programmatic description focus cannot escape the modal in either direction');
const autofocus = modal.slice(modal.indexOf('// ── Auto-focus'), modal.indexOf('// ── Controller'));
for (const scenario of ['initial', 'user-focused', 'new-dialog', 'detached', 'inert']) {
  let focused = false;
  const box = {
    contains: () => scenario === 'user-focused',
    closest: () => (scenario === 'inert' ? {} : null),
  };
  runInNewContext(autofocus, {
    requestAnimationFrame: (callback) => callback(),
    overlay: { isConnected: scenario !== 'detached' },
    box,
    document: { activeElement: {} },
    _currentModal: { element: scenario === 'new-dialog' ? {} : box },
    getFocusableElements: () => [
      {
        focus() {
          focused = true;
        },
      },
    ],
  });
  assert.equal(focused, scenario === 'initial', 'deferred autofocus: ' + scenario);
}
console.log(
  '  ok deferred autofocus respects user focus, detached dialogs and newer/inert surfaces',
);

// Firefox's native Tab reaches a scrollable modal body before its controls.
// An unrecognized body stop must not bounce the next Tab back to Close.
const documentFixture = { activeElement: null, querySelectorAll: () => [] };
const focusChanges = [];
function elementFixture(tagName, name) {
  const attributes = new Map();
  return {
    tagName,
    name,
    disabled: false,
    closest: () => null,
    get tabIndex() { return attributes.has('tabindex') ? Number(attributes.get('tabindex')) : -1; },
    set tabIndex(value) { attributes.set('tabindex', String(value)); },
    hasAttribute: (name) => attributes.has(name),
    focus() { documentFixture.activeElement = this; focusChanges.push(name); },
  };
}
const creation = modal.slice(modal.indexOf('  const body = document.createElement'), modal.indexOf('  _setBodyContent(body, content);'));
const creationContext = { document: { createElement: (tag) => elementFixture(tag.toUpperCase(), 'body') } };
runInNewContext(creation + '\nthis.body = body;', creationContext);
const bodyFixture = creationContext.body;
const closeFixture = elementFixture('BUTTON', 'close');
const downloadFixture = elementFixture('BUTTON', 'download');
const finalFixture = elementFixture('BUTTON', 'final');
const headingFixture = elementFixture('H2', 'heading');
headingFixture.tabIndex = -1;
const candidates = [closeFixture, bodyFixture, headingFixture, downloadFixture, finalFixture];
let inert = false;
const containerFixture = {
  closest: () => inert ? {} : null,
  querySelectorAll(selector) {
    assert.ok(selector.includes('button:not([disabled])'));
    assert.ok(selector.includes('[tabindex]:not([tabindex="-1"])'));
    return candidates.filter((element) =>
      (element.tagName === 'BUTTON' && !element.disabled) ||
      (element.hasAttribute('tabindex') && element.tabIndex !== -1));
  },
};
const focusHelpers = modal.slice(modal.indexOf('const FOCUSABLE_SELECTORS'), modal.indexOf('// ─── showModal'));
const helperContext = { document: documentFixture, getComputedStyle: () => ({ display: 'block' }) };
runInNewContext(focusHelpers + '\nthis.focusable = getFocusableElements; this.trap = createFocusTrapHandler;', helperContext);
assert.equal(bodyFixture.tabIndex, 0, 'scrollable modal body is a native keyboard stop');
assert.deepEqual(Array.from(helperContext.focusable(containerFixture), (element) => element.name),
  ['close', 'body', 'download', 'final'], 'body participates in the actual focusable list');
const trap = helperContext.trap(containerFixture);
function pressTab(active, shiftKey = false) {
  documentFixture.activeElement = active;
  focusChanges.length = 0;
  let prevented = false;
  trap({ key: 'Tab', shiftKey, preventDefault() { prevented = true; } });
  return { prevented, changes: [...focusChanges] };
}
assert.deepEqual(pressTab(bodyFixture), { prevented: false, changes: [] }, 'native forward Tab from body remains free to reach download controls');
assert.deepEqual(pressTab(bodyFixture, true), { prevented: false, changes: [] }, 'native backward Tab from body remains free to reach Close');
assert.deepEqual(pressTab(headingFixture), { prevented: true, changes: ['close'] }, 'programmatic heading still wraps forward inside the dialog');
assert.deepEqual(pressTab(headingFixture, true), { prevented: true, changes: ['final'] }, 'programmatic heading still wraps backward inside the dialog');
assert.deepEqual(pressTab(finalFixture), { prevented: true, changes: ['close'] }, 'final action still wraps to Close');
documentFixture.querySelectorAll = () => [{ contains: () => false }];
assert.deepEqual(pressTab(finalFixture), { prevented: false, changes: [] }, 'underlying modal yields to a newer overlay');
documentFixture.querySelectorAll = () => [];
inert = true;
assert.deepEqual(pressTab(finalFixture), { prevented: false, changes: [] }, 'inert modal never traps keyboard focus');
console.log('  ok native scroll-body navigation reaches controls without weakening dialog boundaries');
