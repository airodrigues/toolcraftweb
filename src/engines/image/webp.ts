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
/** Which encoder wrote a WebP: the browser's own, or the built-in jSquash one. */
export type WebpEncoder = 'native' | 'wasm';

type JsquashEncode = (data: ImageData, options: { quality: number; lossless: number }) => Promise<ArrayBuffer>;

let support: Promise<boolean> | undefined;
let encoder: Promise<JsquashEncode> | undefined;

/** Encode a 1×1 canvas as WebP and check that the browser really wrote WebP. Checked once per page. */
export function supportsNativeWebpEncode(): Promise<boolean> {
  support ??= new Promise<boolean>((resolve) => {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const done = (ok: boolean) => {
      probe.width = 0;
      probe.height = 0;
      resolve(ok);
    };
    try {
      probe.toBlob((blob) => done(blob?.type === 'image/webp'), 'image/webp');
    } catch {
      done(false);
    }
  });
  return support;
}

/** Forget the cached support check and encoder (tests only). */
export function resetWebpSupport(): void {
  support = undefined;
  encoder = undefined;
}

const LOAD_FAILED =
  'The built-in WebP encoder could not be loaded. Reload the page and try again, or use a recent version of Chrome, Edge or Firefox.';
const ENCODE_FAILED =
  'The built-in WebP encoder could not encode this image. It may be too large for this device: try a smaller image.';

/**
 * Load jSquash and its WebAssembly once. A failed load is not cached, but a
 * retry rarely helps: after a redeploy the old chunk is gone and browsers
 * cache a failed import(), so the message asks for a reload.
 */
function loadEncoder(): Promise<JsquashEncode> {
  encoder ??= (async () => {
    const mod = await import('@jsquash/webp/encode');
    await mod.init();
    return mod.default as JsquashEncode;
  })().catch((err: unknown) => {
    encoder = undefined;
    throw err;
  });
  return encoder;
}

const clamp01 = (n: number) => (n > 1 ? 1 : n > 0 ? n : 0);

/** Encode with jSquash at `q` (0..1); lossless at 1, like Chrome and Safari's own encoders. */
async function encodeWithJsquash(canvas: HTMLCanvasElement, q: number): Promise<Blob> {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not read the image to encode it as WebP.');
  let encode: JsquashEncode;
  try {
    encode = await loadEncoder();
  } catch {
    throw new Error(LOAD_FAILED);
  }
  let encoded: ArrayBuffer;
  try {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    encoded = await encode(pixels, { quality: Math.round(q * 100), lossless: q >= 1 ? 1 : 0 });
  } catch {
    throw new Error(ENCODE_FAILED);
  }
  return new Blob([encoded], { type: 'image/webp' });
}

/**
 * Encode a canvas as WebP at `quality` (0..1) and say which encoder did it.
 * The browser's encoder is used where it can write WebP; otherwise jSquash
 * at `quality × 100`. At quality 1 the result is always lossless: jSquash is
 * asked for lossless, and a native WebP that comes back lossy (a browser
 * that treats 1.0 as "best lossy") is re-encoded losslessly by jSquash.
 * Rejects with a readable Error.
 */
export async function encodeWebpWithInfo(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<{ blob: Blob; encoder: WebpEncoder }> {
  const q = clamp01(quality);
  if (await supportsNativeWebpEncode()) {
    const blob = await canvasToBlob(canvas, 'image/webp', q);
    const usable = blob.type === 'image/webp' && (q < 1 || (await webpKindOfBlob(blob)) === 'lossless');
    if (usable) return { blob, encoder: 'native' };
    // The browser wrote another type, or a lossy file at quality 1: use jSquash.
  }
  return { blob: await encodeWithJsquash(canvas, q), encoder: 'wasm' };
}

/** `encodeWebpWithInfo`, keeping only the Blob. */
export async function encodeWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return (await encodeWebpWithInfo(canvas, quality)).blob;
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

/** `webpKind` for a Blob, reading only the 12-byte header and each 8-byte chunk header. */
export async function webpKindOfBlob(blob: Blob): Promise<WebpKind | null> {
  const read = async (from: number, length: number) =>
    new Uint8Array(await blob.slice(from, from + length).arrayBuffer());
  const head = await read(0, 12);
  if (head.length < 12 || fourCC(head, 0) !== 'RIFF' || fourCC(head, 8) !== 'WEBP') return null;
  // A few chunks precede the image data at most (VP8X, ICCP, ANIM, EXIF, ALPH…).
  for (let at = 12, n = 0; at + 8 <= blob.size && n < 16; n++) {
    const chunk = await read(at, 8);
    const id = fourCC(chunk, 0);
    if (id === 'VP8 ') return 'lossy';
    if (id === 'VP8L') return 'lossless';
    const length = new DataView(chunk.buffer).getUint32(4, true);
    at += 8 + length + (length & 1);
  }
  return null;
}
