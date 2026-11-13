/**
 * ICO encoder (PNG-in-ICO) and the pure geometry the ICO widget uses. Pure:
 * no DOM. Shared by svg-to-ico and png-to-ico.
 *
 * Layout (all little-endian):
 *   ICONDIR        reserved u16 = 0, type u16 = 1 (icon), count u16
 *   ICONDIRENTRY×n width u8, height u8 (256 is stored as 0), colorCount u8 = 0,
 *                  reserved u8 = 0, planes u16 = 1, bitCount u16 = 32,
 *                  bytesInRes u32, imageOffset u32
 *   payloads       each PNG file, in input order
 */

export const ICO_SIZES = [16, 32, 48, 64, 128, 256] as const;
export type IcoSize = (typeof ICO_SIZES)[number];

/** The sizes checked when the page opens: the classic favicon set. */
export const DEFAULT_ICO_SIZES = [16, 32, 48] as const satisfies readonly IcoSize[];

export type IcoImage = { size: number; png: Uint8Array };

const HEADER = 6;
const ENTRY = 16;

/** Pack square PNG images into one .ico file. Throws RangeError on an empty list or a size outside 1..256. */
export function encodeIco(images: IcoImage[]): Uint8Array {
  if (images.length === 0) throw new RangeError('An ICO file needs at least one image.');
  for (const { size } of images) {
    if (!Number.isInteger(size) || size < 1 || size > 256) {
      throw new RangeError(`ICO image sizes must be whole pixels from 1 to 256, not ${size}.`);
    }
  }

  const dirSize = HEADER + ENTRY * images.length;
  const total = images.reduce((n, img) => n + img.png.length, dirSize);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);

  dv.setUint16(0, 0, true);
  dv.setUint16(2, 1, true);
  dv.setUint16(4, images.length, true);

  let offset = dirSize;
  images.forEach(({ size, png }, i) => {
    const at = HEADER + ENTRY * i;
    const side = size === 256 ? 0 : size;
    dv.setUint8(at, side);
    dv.setUint8(at + 1, side);
    dv.setUint8(at + 2, 0);
    dv.setUint8(at + 3, 0);
    dv.setUint16(at + 4, 1, true);
    dv.setUint16(at + 6, 32, true);
    dv.setUint32(at + 8, png.length, true);
    dv.setUint32(at + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });

  return out;
}

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Where a `width` × `height` source goes inside a `size` × `size` icon: scaled
 * to fit with its ratio kept, centred, the rest left transparent.
 */
export function fitSquare(width: number, height: number, size: number): Rect {
  const scale = size / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { x: Math.round((size - w) / 2), y: Math.round((size - h) / 2), width: w, height: h };
}

/**
 * Intermediate sizes (of the longer side) for shrinking a bitmap in halves
 * before the final draw, so a large photo does not alias when it becomes a
 * 16 px icon. Each step is half the previous one and at least twice `target`.
 */
export function halvingSteps(longSide: number, target: number): number[] {
  const steps: number[] = [];
  let side = longSide;
  while (Math.round(side / 2) >= target * 2) {
    side = Math.round(side / 2);
    steps.push(side);
  }
  return steps;
}

/** The warning when a raster source is smaller than the largest selected size, or null. */
export function upscaleWarning(width: number, height: number, sizes: readonly number[]): string | null {
  if (sizes.length === 0) return null;
  const largest = Math.max(...sizes);
  if (largest <= Math.max(width, height)) return null;
  return `Your image is ${width}×${height} — sizes above that will be upscaled.`;
}
