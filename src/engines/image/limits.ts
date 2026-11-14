/**
 * Canvas size limits shared by every image converter, for outputs (SVG drawn
 * at a scale) and inputs (a decoded PNG/JPEG/WebP). Pure: no DOM.
 */

/** Browsers refuse canvases wider or taller than this (Chrome, Firefox and Safari all allow it). */
export const MAX_OUTPUT_SIDE = 16384;
/** A conservative total-area cap (8192 × 8192): larger canvases fail in some browsers, mostly on mobile. */
export const MAX_OUTPUT_PIXELS = 8192 * 8192;

const fmt = (n: number) => n.toLocaleString('en-US');

/** What is wrong with a size against the caps, or null. */
function overLimit(width: number, height: number): string | null {
  if (width > MAX_OUTPUT_SIDE || height > MAX_OUTPUT_SIDE) {
    return `browsers cannot draw an image wider or taller than ${fmt(MAX_OUTPUT_SIDE)} px`;
  }
  if (width * height > MAX_OUTPUT_PIXELS) {
    const mp = Math.round(MAX_OUTPUT_PIXELS / 1e6);
    const side = fmt(Math.floor(Math.sqrt(MAX_OUTPUT_PIXELS)));
    return `this tool draws up to ${mp} megapixels (for example ${side} × ${side} px), the most browsers handle reliably`;
  }
  return null;
}

/** Why an output canvas of this size cannot be drawn, or null when it can. */
export function checkOutputSize(width: number, height: number): string | null {
  if (!(width >= 1 && height >= 1)) return 'Width and height must be at least 1 px.';
  const why = overLimit(width, height);
  return why ? `${fmt(width)} × ${fmt(height)} px is too large: ${why}. Choose a smaller scale or size.` : null;
}

/** Why an input image of this size cannot be converted, or null when it can. */
export function checkImageSize(width: number, height: number): string | null {
  if (!(width >= 1 && height >= 1)) return 'This image has no size, so it cannot be converted.';
  const why = overLimit(width, height);
  return why ? `This image is ${fmt(width)} × ${fmt(height)} px, which is too large: ${why}.` : null;
}
