/**
 * Loads modules of the interface (src/ui-v2) in Node: catalogue data as plain JSON and empty style
 * sheets, as the bundler reads them, and a document that accepts every call. Not a DOM: it renders
 * nothing. `downloads` collects the files the export code hands to the browser.
 */
import { installInterfaceLoader } from './interface-dom.mjs';

installInterfaceLoader();

const node = () =>
  new Proxy(function anyNode() {}, {
    get(_, key) {
      if (key === 'children' || key === 'childNodes') return [];
      if (key === Symbol.toPrimitive) return () => '';
      return typeof key === 'string' ? node() : undefined;
    },
    set: () => true,
    apply: () => node(),
  });

globalThis.document = {
  createElement: node,
  createElementNS: node,
  createTextNode: node,
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => true,
  body: node(),
  head: node(),
  documentElement: node(),
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = () => true;
globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
globalThis.MutationObserver = class {
  observe() {}
};

/** Files handed over for download, in order. */
export const downloads = [];
URL.createObjectURL = (blob) => {
  downloads.push(blob);
  return 'blob:test';
};
URL.revokeObjectURL = () => {};
