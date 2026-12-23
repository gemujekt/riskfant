/**
 * @file components/floating-panel.js
 * @module components/floating-panel
 *
 * Small shared primitive for click-open floating info panels.
 *
 * It owns only generic panel mechanics: singleton creation, outside-click /
 * Escape close handling, resize repositioning, and viewport clamping. Domain
 * modules still own their content, selectors, action names, and styles.
 */

function closestBySelector(target, selector) {
  return target && target.closest ? target.closest(selector) : null;
}

function isDisplayed(el) {
  return Boolean(el && el.style.display !== 'none');
}

/**
 * Position a fixed panel near its anchor and keep it inside the viewport.
 *
 * @param {HTMLElement} panel
 * @param {HTMLElement} anchor
 * @param {{
 *   width?: number,
 *   minWidth?: number,
 *   margin?: number,
 *   gap?: number,
 *   placement?: 'below' | 'side'
 * }} [options]
 * @returns {void}
 */
export function positionFloatingPanel(panel, anchor, options = {}) {
  if (!panel || typeof window === 'undefined') return;

  const margin = options.margin ?? 8;
  const gap = options.gap ?? 6;
  const preferredWidth = options.width ?? 300;
  const minWidth = options.minWidth ?? 180;
  const placement = options.placement || 'below';
  const width = Math.min(preferredWidth, Math.max(minWidth, window.innerWidth - margin * 2));
  const anchorRect = anchor && anchor.getBoundingClientRect
    ? anchor.getBoundingClientRect()
    : { left: margin, right: margin, top: margin, bottom: margin };

  panel.style.position = 'fixed';
  panel.style.width = `${width}px`;
  panel.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
  panel.style.maxHeight = `calc(100vh - ${margin * 2}px)`;
  panel.style.overflow = 'auto';

  panel.style.visibility = 'hidden';
  panel.style.display = 'block';
  const panelRect = panel.getBoundingClientRect();
  const height = Math.min(panelRect.height || 160, window.innerHeight - margin * 2);

  let left;
  let top;

  if (placement === 'side') {
    left = anchorRect.right + gap;
    if (left + width > window.innerWidth - margin) {
      left = anchorRect.left - width - gap;
    }
    top = anchorRect.top;
  } else {
    left = anchorRect.left;
    top = anchorRect.bottom + gap;
  }

  if (left + width > window.innerWidth - margin) {
    left = window.innerWidth - width - margin;
  }
  if (left < margin) left = margin;

  if (placement !== 'side' && top + height > window.innerHeight - margin && anchorRect.top > height + margin + gap) {
    top = anchorRect.top - height - gap;
  }
  if (top + height > window.innerHeight - margin) {
    top = window.innerHeight - height - margin;
  }
  if (top < margin) top = margin;

  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
  panel.style.visibility = 'visible';
}

/**
 * Create a managed singleton floating panel controller.
 *
 * @param {object} config
 * @param {string} config.selector - Query selector for the panel singleton
 * @param {() => HTMLElement} config.createElement - Creates the panel when absent
 * @param {string[]} [config.keepOpenSelectors] - Selectors that should not close the panel
 * @param {{
 *   width?: number,
 *   minWidth?: number,
 *   margin?: number,
 *   gap?: number,
 *   placement?: 'below' | 'side'
 * }} [config.position]
 * @returns {{
 *   ensure: () => HTMLElement,
 *   show: (anchor: HTMLElement, key: string, render: (panel: HTMLElement) => void) => boolean,
 *   hide: () => void,
 *   isVisible: () => boolean,
 *   getElement: () => HTMLElement | null
 * }}
 */
export function createFloatingPanel(config) {
  let panel = null;
  let activeAnchor = null;
  let closeListenersInstalled = false;

  function getElement() {
    if (panel && document.body?.contains?.(panel)) return panel;
    panel = document.querySelector(config.selector);
    return panel;
  }

  function ensure() {
    panel = getElement();
    if (!panel) {
      panel = config.createElement();
      panel.style.display = 'none';
      document.body.appendChild(panel);
    }
    panel.setAttribute('role', 'tooltip');
    panel.setAttribute('aria-live', 'polite');
    installCloseListeners();
    return panel;
  }

  function hide() {
    const current = getElement();
    if (!current) return;
    current.style.display = 'none';
    delete current.dataset.currentKey;
    activeAnchor = null;
  }

  function visible() {
    return isDisplayed(getElement());
  }

  function show(anchor, key, render) {
    if (!anchor) return false;
    const current = ensure();
    const normalizedKey = String(key || '').trim();

    if (current.dataset.currentKey === normalizedKey && visible()) {
      hide();
      return true;
    }

    current.dataset.currentKey = normalizedKey;
    render(current);
    activeAnchor = anchor;
    positionFloatingPanel(current, anchor, config.position);
    return true;
  }

  function installCloseListeners() {
    if (closeListenersInstalled || typeof document === 'undefined') return;
    closeListenersInstalled = true;

    document.addEventListener('click', (event) => {
      const current = getElement();
      if (!isDisplayed(current)) return;
      const target = event.target;
      const keepOpenSelectors = [config.selector, ...(config.keepOpenSelectors || [])];
      if (keepOpenSelectors.some((selector) => closestBySelector(target, selector))) {
        return;
      }
      hide();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') hide();
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => {
        const current = getElement();
        if (isDisplayed(current) && activeAnchor) {
          positionFloatingPanel(current, activeAnchor, config.position);
        }
      });
    }
  }

  return {
    ensure,
    show,
    hide,
    isVisible: visible,
    getElement,
  };
}
