/**
 * Browser raster pipeline shared by the image converters: SVG → canvas,
 * image file → ImageBitmap, canvas → Blob. Needs a real browser (canvas,
 * Blob URLs), so it is covered by the e2e tests, not jsdom.
 *
 * Nothing here makes a network request. An SVG is drawn through an `<img>`
 * loaded from a Blob URL; browsers do not let an SVG drawn that way load
 * anything outside itself (web fonts, linked images, stylesheets), so
 * external references are simply missing from the output. CSP: needs
 * `img-src blob:`.
 */
import { checkImageSize, checkOutputSize } from './limits';
import { prepareSvg } from './svg-meta';

export type RasterizeOptions = {
  /** Output width and height in whole pixels. */
  width: number;
  height: number;
  /** A CSS colour to fill behind the drawing, or null for transparent. */
  background: string | null;
};

/** An image refused by a size check: its message is meant for the user as-is. */
class ImageSizeError extends Error {}

/**
 * Load an image from a Blob through an `<img>`; the Blob URL is always
 * revoked. `checkSize` runs at onload, when only the header has been read
 * (natural width/height are known, pixels are not decoded yet): a message
 * rejects with ImageSizeError before the full decode starts.
 */
async function loadImg(
  blob: Blob,
  checkSize?: (width: number, height: number) => string | null,
): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('load failed'));
      img.src = url;
    });
    const tooBig = checkSize?.(img.naturalWidth, img.naturalHeight);
    if (tooBig) throw new ImageSizeError(tooBig);
    // onload can fire before the image (and data: images embedded in an SVG)
    // is fully decoded; WebKit then draws blanks. Older browsers lack decode().
    await img.decode?.().catch(() => {});
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A 2D context, or an error when the browser refuses a canvas this large. */
function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) {
    throw new Error(
      `Your browser could not create a ${canvas.width} × ${canvas.height} px image. Choose a smaller scale or size.`,
    );
  }
  return ctx;
}

/**
 * Draw SVG source onto a new canvas of exactly `width` × `height`. Explicit
 * width/height are written into the root `<svg>` first (Firefox needs them).
 * Rejects with a readable Error when the SVG is invalid, cannot be drawn, or
 * the size is beyond what browsers can allocate.
 */
export async function rasterizeSvg(svgText: string, opts: RasterizeOptions): Promise<HTMLCanvasElement> {
  const { width, height, background } = opts;
  const tooBig = checkOutputSize(width, height);
  if (tooBig) throw new Error(tooBig);
  const prepared = prepareSvg(svgText, { width, height });
  if (!prepared.ok) throw new Error(prepared.error.message);

  let img: HTMLImageElement;
  try {
    img = await loadImg(new Blob([prepared.value], { type: 'image/svg+xml;charset=utf-8' }));
  } catch {
    throw new Error('Your browser could not draw this SVG. It may use features that are not supported in images.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = context(canvas);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Decode a PNG, JPEG or WebP file into an ImageBitmap. The image's size is
 * checked against the shared canvas caps (./limits) as soon as it is known,
 * before the pixels are decoded or a bitmap is allocated, so an oversized
 * image costs no memory. Rejects with a readable Error; the caller must call
 * `.close()` on the result when done.
 */
export async function loadImageFile(file: File): Promise<ImageBitmap> {
  let img: HTMLImageElement;
  try {
    img = await loadImg(file, checkImageSize);
  } catch (err) {
    if (err instanceof ImageSizeError) throw new Error(err.message);
    throw new Error(`"${file.name}" could not be read as an image.`);
  }
  if (typeof createImageBitmap !== 'function') {
    throw new Error('This browser cannot decode images for conversion. Try a recent version of your browser.');
  }
  try {
    return await createImageBitmap(img);
  } catch {
    throw new Error(`"${file.name}" could not be read as an image.`);
  }
}

const TAINTED =
  'Your browser will not export this SVG as an image, usually because it contains HTML inside a <foreignObject> element. Remove the foreignObject content and try again.';

/**
 * Encode a canvas. Rejects (rather than resolving with nothing) when the
 * browser returns no Blob, which happens when a canvas is too large.
 * `type` is a MIME type such as `image/png`; check `blob.type` when the
 * browser may not support it (Safari falls back to PNG for WebP).
 */
export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0) resolve(blob);
          else reject(new Error('Your browser could not encode the image. It may be too large: choose a smaller scale or size.'));
        },
        type,
        quality,
      );
    } catch (err) {
      // A canvas tainted by the drawing (Safari: HTML inside <foreignObject>) cannot be exported.
      if ((err as { name?: string } | null)?.name === 'SecurityError') reject(new Error(TAINTED));
      else reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
