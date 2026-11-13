/**
 * WebP encoding for the image converters (browser only). Browsers that can
 * write WebP do it through `canvas.toBlob('image/webp', quality)`. Safari
 * cannot (it returns a PNG instead), so there the canvas pixels go to the
 * jSquash WebP encoder (libwebp compiled to WebAssembly), loaded with a
 * dynamic import() only when needed. Vite bundles its .wasm as a same-origin
 * asset; nothing is fetched from another site. CSP: needs 'wasm-unsafe-eval'.
 */
import { canvasToBlob } from './rasterize';

export type WebpKind = 'lossy' | 'lossless';

let support: Promise<boolean> | undefined;

/** Encode a 1×1 canvas as WebP and check that the browser really wrote WebP. Checked once per page. */
export function supportsNativeWebpEncode(): Promise<boolean> {
  support ??= new Promise<boolean>((resolve) => {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    try {
      probe.toBlob((blob) => resolve(blob?.type === 'image/webp'), 'image/webp');
    } catch {
      resolve(false);
    }
  });
  return support;
}

/** Forget the cached support check (tests only). */
export function resetWebpSupport(): void {
  support = undefined;
}

const clamp01 = (n: number) => (n > 1 ? 1 : n > 0 ? n : 0);

/**
 * Encode a canvas as WebP at `quality` (0..1). Natively where the browser
 * can, otherwise with jSquash at `quality × 100`. At quality 1 the fallback
 * asks for lossless WebP, which is what Chrome and Safari's own encoders do
 * at 1.0, so both paths give the same kind of file. Rejects with a readable
 * Error.
 */
export async function encodeWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const q = clamp01(quality);
  if (await supportsNativeWebpEncode()) {
    const blob = await canvasToBlob(canvas, 'image/webp', q);
    if (blob.type === 'image/webp') return blob;
    // The browser fell back to another type for this canvas: use jSquash.
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not read the image to encode it as WebP.');
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let encoded: ArrayBuffer;
  try {
    const { default: encode } = await import('@jsquash/webp/encode');
    encoded = await encode(pixels, { quality: Math.round(q * 100), lossless: q >= 1 ? 1 : 0 });
  } catch {
    throw new Error(
      'This browser cannot save WebP itself, and the built-in WebP encoder could not run. Try a recent version of Chrome, Edge, Firefox or Safari.',
    );
  }
  return new Blob([encoded], { type: 'image/webp' });
}

const fourCC = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));

/**
 * Whether a WebP file holds lossy (`VP8 `) or lossless (`VP8L`) image data,
 * read from its RIFF chunks (VP8X, ICCP, ALPH and others are skipped). Null
 * when the bytes are not a WebP with image data. For an animation, the first
 * frame's data is not looked into, so it gives null.
 */
export function webpKind(bytes: Uint8Array): WebpKind | null {
  if (bytes.length < 12 || fourCC(bytes, 0) !== 'RIFF' || fourCC(bytes, 8) !== 'WEBP') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = fourCC(bytes, at);
    if (id === 'VP8 ') return 'lossy';
    if (id === 'VP8L') return 'lossless';
    const length = view.getUint32(at + 4, true);
    at += 8 + length + (length & 1);
  }
  return null;
}
