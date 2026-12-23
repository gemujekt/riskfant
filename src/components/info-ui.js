/**
 * @file components/info-ui.js
 * @module components/info-ui
 *
 * Shared affordances for informational UI. Domain modules still own their
 * content and action names; this helper only standardises panel and close
 * control semantics across System Type, EU AI Act, DSGVO, and mitigations.
 */

/**
 * Add the shared info-panel class and accessible defaults to an element.
 *
 * @param {HTMLElement} panel
 * @param {string|string[]} [extraClasses]
 * @returns {HTMLElement}
 */
export function decorateInfoPanel(panel, extraClasses = []) {
  if (!panel?.classList) return panel;
  panel.classList.add('rkf-info-panel');
  for (const className of Array.isArray(extraClasses) ? extraClasses : [extraClasses]) {
    if (className) panel.classList.add(className);
  }
  if (!panel.hasAttribute('role')) panel.setAttribute('role', 'tooltip');
  if (!panel.hasAttribute('aria-live')) panel.setAttribute('aria-live', 'polite');
  return panel;
}

/**
 * Create the shared neutral close button used by closeable info panels.
 *
 * @param {{ className?: string, action?: string, ariaLabel?: string }} [options]
 * @returns {HTMLButtonElement}
 */
export function createInfoCloseButton(options = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = ['rkf-info-close', options.className || ''].filter(Boolean).join(' ');
  if (options.action) button.setAttribute('data-action', options.action);
  button.setAttribute('aria-label', options.ariaLabel || 'Close');
  return button;
}

