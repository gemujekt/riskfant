/**
 * Shared brand lockup for UI that replaces the application body before the
 * normal runtime starts.
 *
 * The static header in index.html is transformed by the build-time brand
 * plugin. Capture that already branded DOM once, before an early screen
 * replaces the body, and clone it for every Single-Writer/boot-recovery
 * render. This keeps early UI on the same logo/wordmark source without
 * importing the application entry or starting persistence or routing.
 */

import './early-brand-lockup.css';

function activeBrandName() {
  /* global __RKF_BRAND__ */
  if (
    typeof __RKF_BRAND__ !== 'undefined' &&
    typeof __RKF_BRAND__?.meta?.appName === 'string' &&
    __RKF_BRAND__.meta.appName.trim()
  ) {
    return __RKF_BRAND__.meta.appName.trim();
  }
  if (typeof document === 'undefined') return 'Application';
  const wordmark = document.querySelector('.rkf-brand-wordmark')?.textContent?.trim();
  return wordmark || document.title?.trim() || 'Application';
}

function captureBuildTimeBrandLockup() {
  if (typeof document === 'undefined') {
    return Object.freeze({ name: activeBrandName(), mark: null, wordmark: '' });
  }
  const mark = document.querySelector('.rkf-brand-mark')?.cloneNode(true) || null;
  const wordmark = document.querySelector('.rkf-brand-wordmark')?.textContent?.trim() || '';
  return Object.freeze({ name: activeBrandName(), mark, wordmark });
}

// bootstrap.js evaluates this module while the transformed static header still
// exists. Later language re-renders therefore do not depend on the replaced body.
const BUILD_TIME_LOCKUP = captureBuildTimeBrandLockup();

export function createEarlyBrandLockup() {
  if (typeof document === 'undefined') return null;
  const lockup = document.createElement('div');
  lockup.className = 'rkf-early-brand-lockup';
  lockup.dataset.rkfEarlyBrandLockup = 'true';
  lockup.setAttribute('aria-label', BUILD_TIME_LOCKUP.name);

  if (BUILD_TIME_LOCKUP.mark) {
    const mark = document.createElement('span');
    mark.className = 'rkf-early-brand-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.append(...[...BUILD_TIME_LOCKUP.mark.childNodes].map((node) => node.cloneNode(true)));
    mark.querySelectorAll('svg').forEach((svg) => {
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
    });
    lockup.appendChild(mark);
  }

  if (BUILD_TIME_LOCKUP.wordmark) {
    const wordmark = document.createElement('span');
    wordmark.className = 'rkf-early-brand-wordmark';
    wordmark.textContent = BUILD_TIME_LOCKUP.wordmark;
    lockup.appendChild(wordmark);
  }

  return lockup;
}

export function mountEarlyBrandLockup(host) {
  if (!(host instanceof Element)) return { ok: false, reason: 'early-brand-host-unavailable' };
  const lockup = createEarlyBrandLockup();
  if (!lockup) return { ok: false, reason: 'early-brand-lockup-unavailable' };
  host.replaceWith(lockup);
  return { ok: true, element: lockup };
}
