#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

console.log('Confirm modal lifecycle');

const confirm = readFileSync(resolve('src/components/confirm.js'), 'utf8');

assert.match(
  confirm,
  /let activeConfirmOverlay = null;\s*let activeConfirmEscHandler = null;\s*let activeConfirmCancel = null;/,
  'confirm modal should track active overlay, Escape handler and cancellation at module scope',
);
assert.doesNotMatch(
  confirm,
  /let _overlay = null;/,
  'active confirm overlay must not be scoped per rkfConfirm() call',
);
assert.match(
  confirm,
  /function close\(overlay = activeConfirmOverlay, escHandler = activeConfirmEscHandler\)[\s\S]*document\.removeEventListener\('keydown', escHandler\);[\s\S]*if \(activeConfirmEscHandler === escHandler\) \{[\s\S]*activeConfirmEscHandler = null;/,
  'confirm modal should remove the Escape listener on every close path',
);
assert.match(
  confirm,
  /activeConfirmCancel\?\.\(\);/,
  'replacing a confirmation must settle the previous caller as cancelled',
);
assert.match(
  confirm,
  /close\(el, escHandler\);[\s\S]*if \(opts\.onCancel\) opts\.onCancel\(\);[\s\S]*close\(el, escHandler\);[\s\S]*if \(opts\.onConfirm\) opts\.onConfirm\(val\);/,
  'confirm modal should close the dialog instance that produced the callback',
);
assert.match(
  confirm,
  /let settled = false;[\s\S]*const closeAndCancel = \(\) => \{[\s\S]*if \(settled\) return;[\s\S]*settled = true;[\s\S]*const closeAndConfirm = \(\) => \{[\s\S]*if \(settled\) return;[\s\S]*settled = true;/,
  'confirm modal should settle each dialog only once',
);
assert.match(
  confirm,
  /className = ['"]rkf-modal-overlay rkf-confirm-overlay['"]/,
  'the application confirmation needs a stable overlay selector',
);
assert.match(
  confirm,
  /role="dialog" aria-modal="true" aria-labelledby=/,
  'the confirmation must expose modal dialog semantics',
);
assert.match(
  confirm,
  /pauseUnderlyingOverlays\([\s\S]*overlay\.inert = true;[\s\S]*setAttribute\('aria-hidden', 'true'\)/,
  'an underlying application modal must be inert and hidden from assistive technology',
);
assert.match(
  confirm,
  /restoreUnderlyingOverlays\(pausedOverlays\)[\s\S]*previouslyFocused\.focus\(\{ preventScroll: true \}\)/,
  'closing the confirmation must restore the underlying modal and return focus',
);
assert.match(
  confirm,
  /else cancelBtn\?\.focus\(\)/,
  'the safe cancel action should receive initial focus',
);
assert.match(
  confirm,
  /export function rkfConfirmAsync\(options = \{\}\)[\s\S]*new Promise[\s\S]*onConfirm: \(\) => resolve\(true\)[\s\S]*onCancel: \(\) => resolve\(false\)/,
  'async workflows need a single Promise-based in-app confirmation contract',
);

console.log('  ok nested confirm modal is single-use, focus-safe and Promise-capable');
