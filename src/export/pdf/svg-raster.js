/**
 * @file export/pdf/svg-raster.js
 * Central SVG rasterisation policy for PDF, DOCX, and diagram exports.
 *
 * Logo assets are untrusted with respect to pixel dimensions: an SVG can
 * declare a very large intrinsic size even when it is displayed only a few
 * millimetres wide. Canvas allocates the declared raster dimensions, and
 * jsPDF may then embed the full RGB + alpha payload. Keep the hard limits in
 * this module so every logo goes through the same safe path.
 */

export const SVG_RASTER_POLICY = Object.freeze({
  sourceScale: 4,
  maxCanvasEdge: 1600,
  maxCanvasPixels: 1_000_000,
  maxBrandPdfLogoSourceBytes: 512 * 1024,
});

/**
 * jsPDF image options for the rasterised logo. Without a compression
 * argument jsPDF stores the decoded RGB pixels plus alpha mask uncompressed
 * (about 2.4 MB for the 4x raster of a 13 mm logo). Flate ('FAST') is lossless
 * and shrinks a flat-colour logo to a few kilobytes; the alias embeds the image
 * once even if a report draws it on several pages.
 */
export const PDF_LOGO_IMAGE = Object.freeze({ alias: 'rkf-brand-logo', compression: 'FAST' });

const FALLBACK_DIMENSIONS = Object.freeze({ width: 192, height: 196 });
const SVG_NUMBER = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';

function positiveFinite(value) {
  return Number.isFinite(value) && value > 0;
}

function numericSvgAttribute(svgString, attribute) {
  const match = String(svgString || '').match(
    new RegExp(`\\b${attribute}\\s*=\\s*["']\\s*(${SVG_NUMBER})(?:px)?\\s*["']`, 'i'),
  );
  if (!match) return null;
  const value = Number(match[1]);
  return positiveFinite(value) ? value : null;
}

/**
 * Determine intrinsic SVG dimensions from width/height or viewBox.
 *
 * Percentage dimensions intentionally fall through to viewBox. Invalid or
 * incomplete metadata uses the small, known-safe fallback logo dimensions.
 *
 * @param {string} svgString
 * @returns {{ width: number, height: number }}
 */
export function parseSvgDimensions(svgString) {
  const width = numericSvgAttribute(svgString, 'width');
  const height = numericSvgAttribute(svgString, 'height');
  if (width && height) return { width, height };

  const viewBoxMatch = String(svgString || '').match(/\bviewBox\s*=\s*["']\s*([^"']+?)\s*["']/i);
  if (viewBoxMatch) {
    const values = viewBoxMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const viewBoxWidth = values[2];
    const viewBoxHeight = values[3];
    if (
      values.length === 4 &&
      values.every(Number.isFinite) &&
      positiveFinite(viewBoxWidth) &&
      positiveFinite(viewBoxHeight)
    ) {
      return { width: viewBoxWidth, height: viewBoxHeight };
    }
  }

  return { ...FALLBACK_DIMENSIONS };
}

/**
 * Resolve canvas dimensions under an unconditional memory/embedding budget.
 * The aspect ratio is retained and small logos still receive the 4x
 * sharpness multiplier. No caller can opt out of these hard limits.
 *
 * @param {string} svgString
 * @returns {{
 *   width: number,
 *   height: number,
 *   pixels: number,
 *   scale: number,
 *   sourceWidth: number,
 *   sourceHeight: number,
 *   wasClamped: boolean
 * }}
 */
export function resolveSvgRasterDimensions(svgString) {
  const source = parseSvgDimensions(svgString);
  const { sourceScale, maxCanvasEdge, maxCanvasPixels } = SVG_RASTER_POLICY;
  const scale = Math.min(
    sourceScale,
    maxCanvasEdge / source.width,
    maxCanvasEdge / source.height,
    Math.sqrt(maxCanvasPixels / source.width / source.height),
  );

  let width = Math.max(1, Math.floor(source.width * scale));
  let height = Math.max(1, Math.floor(source.height * scale));

  // Floating-point and minimum-one-pixel rounding must never cross the budget.
  if (width * height > maxCanvasPixels) {
    const correction = Math.sqrt(maxCanvasPixels / (width * height));
    width = Math.max(1, Math.floor(width * correction));
    height = Math.max(1, Math.floor(height * correction));
  }

  return {
    width,
    height,
    pixels: width * height,
    scale,
    sourceWidth: source.width,
    sourceHeight: source.height,
    wasClamped: scale < sourceScale,
  };
}

/**
 * Fail-closed build validation for the configured PDF logo.
 *
 * @param {string} svgString
 * @param {number} sourceBytes exact UTF-8 source size from the build pipeline
 * @param {string} [label='PDF brand logo']
 * @returns {ReturnType<typeof resolveSvgRasterDimensions>}
 */
export function assertBrandPdfLogoBuildSafety(svgString, sourceBytes, label = 'PDF brand logo') {
  if (!/<svg\b/i.test(String(svgString || ''))) {
    throw new Error(`${label} is not an SVG document.`);
  }
  if (!Number.isSafeInteger(sourceBytes) || sourceBytes <= 0) {
    throw new Error(`${label} has no valid UTF-8 source size.`);
  }
  if (sourceBytes > SVG_RASTER_POLICY.maxBrandPdfLogoSourceBytes) {
    throw new Error(
      `${label} exceeds the source limit ` +
        `(${sourceBytes} bytes > ${SVG_RASTER_POLICY.maxBrandPdfLogoSourceBytes} bytes).`,
    );
  }

  const raster = resolveSvgRasterDimensions(svgString);
  if (
    raster.width > SVG_RASTER_POLICY.maxCanvasEdge ||
    raster.height > SVG_RASTER_POLICY.maxCanvasEdge ||
    raster.pixels > SVG_RASTER_POLICY.maxCanvasPixels
  ) {
    throw new Error(
      `${label} exceeds the raster limit ` +
        `(${raster.width}x${raster.height}, ${raster.pixels} pixels).`,
    );
  }
  return raster;
}

/**
 * Convert SVG to a budgeted PNG data URL via Canvas.
 *
 * @param {string} svgString
 * @returns {Promise<string|null>} PNG data URL, or null on decode/canvas failure
 */
export async function svgToPng(svgString) {
  return new Promise((resolve) => {
    try {
      const raster = resolveSvgRasterDimensions(svgString);
      const canvas = document.createElement('canvas');
      canvas.width = raster.width;
      canvas.height = raster.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        console.warn('[RKF PDF] Canvas 2D context unavailable');
        resolve(null);
        return;
      }
      const img = new Image();
      const dataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);

      img.onload = () => {
        try {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          console.warn('[RKF PDF] SVG to PNG conversion failed:', err);
          resolve(null);
        }
      };

      img.onerror = () => {
        console.warn('[RKF PDF] SVG image load failed');
        resolve(null);
      };

      img.src = dataUri;
    } catch (err) {
      console.error('[RKF PDF] SVG to PNG error:', err);
      resolve(null);
    }
  });
}
