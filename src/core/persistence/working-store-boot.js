/**
 * @file core/persistence/working-store-boot.js
 * @module core/persistence/working-store-boot
 *
 * Helpers of the portfolio boot (portfolio/portfolio-working-boot.js): the
 * build identity of the emergency journal, the visible wait while another
 * writer holds the lease and the object-cell check of the autosave cell.
 */
import './assessment-lifecycle.css';
import { STORAGE_LIFECYCLE_COPY } from '../../i18n/storage-authority.js';
import { parseWorkingCell } from './working-document.js';
import { preferredLanguage } from './storage-authority-screen.js';

/** Build identity of the emergency journal: version and brand. A journal of
 * another build is never replayed. */
export function workingStoreBuildIdentity() {
  const version = String(import.meta.env?.VITE_RKF_VERSION || '');
  const brand = typeof __RKF_BRAND__ !== 'undefined' ? String(__RKF_BRAND__?.meta?.id || '') : '';
  return [version, brand].join('|');
}

/** Visible wait while another writer still holds the lease. */
export function createWriterWaitNotice() {
  let host = null;
  let body = null;
  const copy = STORAGE_LIFECYCLE_COPY[preferredLanguage()] || STORAGE_LIFECYCLE_COPY.en;
  return {
    update({ done, remainingMs = 0 } = {}) {
      if (done) {
        host?.remove();
        host = null;
        return;
      }
      if (!document.body) return;
      if (!host) {
        host = document.createElement('div');
        host.className = 'rkf-writer-wait';
        host.id = 'rkf-writer-wait';
        host.setAttribute('role', 'status');
        host.setAttribute('aria-live', 'polite');
        const title = document.createElement('strong');
        title.className = 'rkf-writer-wait__title';
        title.textContent = copy.writerWaitTitle;
        body = document.createElement('p');
        body.className = 'rkf-writer-wait__body';
        host.append(title, body);
        document.body.appendChild(host);
      }
      const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
      body.textContent = copy.writerWaitBody.replace('{seconds}', String(seconds));
    },
    remove() {
      host?.remove();
      host = null;
    },
  };
}

export function isObjectCell(raw) {
  return parseWorkingCell(raw, { fallback: null, objectOnly: true }) !== null;
}

