// @vitest-environment jsdom
/**
 * rasterize.ts needs a real browser to draw (covered by e2e); these tests pin
 * its contracts with stubs: loadImageFile's size guard and bitmap handling,
 * and canvasToBlob's errors. Tasks 11–12 rely on both.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_OUTPUT_PIXELS, MAX_OUTPUT_SIDE, checkImageSize } from '../../../../src/engines/image/limits';
import { canvasToBlob, loadImageFile } from '../../../../src/engines/image/rasterize';

const originalURL = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  URL.createObjectURL = originalURL.create;
  URL.revokeObjectURL = originalURL.revoke;
});

/** Stub <img> loading (jsdom loads no images): every src "loads" at the given size, or errors. */
/** What the stubs were asked to do, in order ("decode", "bitmap"). */
let order: string[] = [];

function stubImages(size: { width: number; height: number } | 'error') {
  order = [];
  const revoked: string[] = [];
  URL.createObjectURL = vi.fn(() => 'blob:img') as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn((u: string) => revoked.push(u)) as typeof URL.revokeObjectURL;
  class FakeImage {
    naturalWidth = 0;
    naturalHeight = 0;
    decoding = 'auto';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    decode = vi.fn(() => {
      order.push('decode');
      return Promise.resolve();
    });
    set src(_: string) {
      queueMicrotask(() => {
        if (size === 'error') return this.onerror?.();
        this.naturalWidth = size.width;
        this.naturalHeight = size.height;
        this.onload?.();
      });
    }
  }
  vi.stubGlobal('Image', FakeImage);
  return { revoked };
}

function stubBitmaps() {
  const bitmaps: { width: number; height: number; close: ReturnType<typeof vi.fn> }[] = [];
  const create = vi.fn(async (img: { naturalWidth: number; naturalHeight: number }) => {
    order.push('bitmap');
    const bmp = { width: img.naturalWidth, height: img.naturalHeight, close: vi.fn() };
    bitmaps.push(bmp);
    return bmp;
  });
  vi.stubGlobal('createImageBitmap', create);
  return { create, bitmaps };
}

const file = (name = 'photo.png') => new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });

describe('checkImageSize', () => {
  it('accepts an image within the canvas limits', () => {
    expect(checkImageSize(4000, 3000)).toBeNull();
  });

  it('rejects an image over the side or area limit, using the shared caps', () => {
    expect(checkImageSize(MAX_OUTPUT_SIDE + 1, 10)).toMatch(/16,384 px/);
    const side = Math.sqrt(MAX_OUTPUT_PIXELS) + 1;
    expect(checkImageSize(side, side)).toMatch(/67 megapixels/);
    expect(checkImageSize(20000, 20000)).toMatch(/^This image is 20,000 × 20,000 px/);
  });
});

describe('loadImageFile', () => {
  it('decodes the file into an ImageBitmap and revokes the Blob URL', async () => {
    const { revoked } = stubImages({ width: 640, height: 480 });
    const { bitmaps } = stubBitmaps();
    const bmp = await loadImageFile(file());
    expect(bmp).toMatchObject({ width: 640, height: 480 });
    expect(bitmaps).toHaveLength(1);
    expect(revoked).toEqual(['blob:img']);
    expect(order).toEqual(['decode', 'bitmap']);
  });

  it('rejects an image beyond the canvas limits before creating a bitmap', async () => {
    const { revoked } = stubImages({ width: 20000, height: 20000 });
    const { create } = stubBitmaps();
    await expect(loadImageFile(file('huge.png'))).rejects.toThrow(/^This image is 20,000 × 20,000 px/);
    expect(create).not.toHaveBeenCalled();
    // The size is read at onload; a full decode of the oversized image never starts.
    expect(order).toEqual([]);
    expect(revoked).toEqual(['blob:img']);
  });

  it('rejects a file the browser cannot decode, naming it', async () => {
    stubImages('error');
    stubBitmaps();
    await expect(loadImageFile(file('broken.png'))).rejects.toThrow('"broken.png" could not be read as an image.');
  });

  it('explains when the browser has no createImageBitmap', async () => {
    stubImages({ width: 10, height: 10 });
    vi.stubGlobal('createImageBitmap', undefined);
    await expect(loadImageFile(file())).rejects.toThrow(/cannot decode images/);
  });
});

describe('canvasToBlob', () => {
  const canvasWith = (toBlob: HTMLCanvasElement['toBlob']) => ({ toBlob }) as unknown as HTMLCanvasElement;

  it('resolves with the encoded Blob, passing type and quality through', async () => {
    const png = new Blob([new Uint8Array([0x89])], { type: 'image/webp' });
    const toBlob = vi.fn((cb: BlobCallback) => cb(png));
    await expect(canvasToBlob(canvasWith(toBlob), 'image/webp', 0.8)).resolves.toBe(png);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.8);
  });

  it('rejects instead of resolving with nothing when the browser returns no Blob', async () => {
    await expect(canvasToBlob(canvasWith((cb) => cb(null)), 'image/png')).rejects.toThrow(/could not encode/);
    await expect(canvasToBlob(canvasWith((cb) => cb(new Blob([]))), 'image/png')).rejects.toThrow(/could not encode/);
  });

  it('turns a tainted-canvas SecurityError into a readable message', async () => {
    const tainted = canvasWith(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    await expect(canvasToBlob(tainted, 'image/png')).rejects.toThrow(
      'Your browser will not export this SVG as an image, usually because it contains HTML inside a <foreignObject> element. Remove the foreignObject content and try again.',
    );
  });
});
