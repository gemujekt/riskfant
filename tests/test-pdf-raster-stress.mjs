#!/usr/bin/env node

import assert from 'node:assert/strict';

import {
  SVG_RASTER_POLICY,
  resolveSvgRasterDimensions,
  svgToPng,
} from '../src/export/pdf/svg-raster.js';
import { MAX_PDF_EXPORT_BYTES, assertPdfExportSize } from '../src/export/pdf/pdf-size-policy.js';

const CASES = 100_000;
const CONCURRENT_CONVERSIONS = 500;
let state = 0x5ec0_1411;

function nextUint32() {
  state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
  return state;
}

function dimension(index) {
  switch (index % 10) {
    case 0:
      return 1;
    case 1:
      return 2027;
    case 2:
      return 838;
    case 3:
      return 1_000_000_000;
    case 4:
      return 1e308;
    case 5:
      return (nextUint32() % 10_000) + 1;
    case 6:
      return (nextUint32() % 1_000_000) + 1;
    case 7:
      return ((nextUint32() % 100_000) + 1) / 100;
    case 8:
      return 0.000_001;
    default:
      return (nextUint32() % 4_294_967_295) + 1;
  }
}

for (let index = 0; index < CASES; index += 1) {
  const sourceWidth = dimension(index);
  const sourceHeight = dimension(index + 3);
  const svg = `<svg width="${sourceWidth}" height="${sourceHeight}"></svg>`;
  const raster = resolveSvgRasterDimensions(svg);

  assert.ok(Number.isSafeInteger(raster.width) && raster.width >= 1);
  assert.ok(Number.isSafeInteger(raster.height) && raster.height >= 1);
  assert.ok(Number.isSafeInteger(raster.pixels) && raster.pixels >= 1);
  assert.ok(raster.width <= SVG_RASTER_POLICY.maxCanvasEdge);
  assert.ok(raster.height <= SVG_RASTER_POLICY.maxCanvasEdge);
  assert.ok(raster.pixels <= SVG_RASTER_POLICY.maxCanvasPixels);
  assert.ok(raster.width * raster.height <= SVG_RASTER_POLICY.maxCanvasPixels);
  assert.ok(raster.pixels * 4 <= SVG_RASTER_POLICY.maxCanvasPixels * 4);

  const acceptedPdfBytes = (nextUint32() % MAX_PDF_EXPORT_BYTES) + 1;
  assert.equal(assertPdfExportSize(acceptedPdfBytes, `stress PDF ${index}`), acceptedPdfBytes);
}

for (let index = 1; index <= 1_000; index += 1) {
  assert.throws(
    () => assertPdfExportSize(MAX_PDF_EXPORT_BYTES + index, `oversized stress PDF ${index}`),
    /exceeds the hard export limit/,
  );
}

const originalDocument = globalThis.document;
const originalImage = globalThis.Image;
const canvases = [];

try {
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const canvas = {
        width: 0,
        height: 0,
        getContext(kind) {
          assert.equal(kind, '2d');
          return {
            drawImage(_image, x, y, width, height) {
              assert.deepEqual([x, y, width, height], [0, 0, canvas.width, canvas.height]);
            },
          };
        },
        toDataURL(type) {
          assert.equal(type, 'image/png');
          return 'data:image/png;base64,c3RyZXNz';
        },
      };
      canvases.push(canvas);
      return canvas;
    },
  };
  globalThis.Image = class {
    set src(value) {
      assert.match(value, /^data:image\/svg\+xml;charset=utf-8,/);
      queueMicrotask(() => this.onload?.());
    }
  };

  const conversions = Array.from({ length: CONCURRENT_CONVERSIONS }, (_, index) => {
    const width = dimension(index + 11);
    const height = dimension(index + 17);
    return svgToPng(`<svg width="${width}" height="${height}"></svg>`);
  });
  const pngs = await Promise.all(conversions);
  assert.equal(pngs.length, CONCURRENT_CONVERSIONS);
  assert.ok(pngs.every((png) => png === 'data:image/png;base64,c3RyZXNz'));
  assert.ok(
    canvases.every(
      (canvas) =>
        canvas.width <= SVG_RASTER_POLICY.maxCanvasEdge &&
        canvas.height <= SVG_RASTER_POLICY.maxCanvasEdge &&
        canvas.width * canvas.height <= SVG_RASTER_POLICY.maxCanvasPixels,
    ),
  );
} finally {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
  if (originalImage === undefined) delete globalThis.Image;
  else globalThis.Image = originalImage;
}

console.log(
  `PDF raster stress passed (${CASES} dimension cases, ` +
    `${CONCURRENT_CONVERSIONS} concurrent conversions, 1000 oversized PDF rejections).`,
);
