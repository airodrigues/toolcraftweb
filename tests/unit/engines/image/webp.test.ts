// @vitest-environment jsdom
/**
 * webp.ts needs a real browser to encode (covered by e2e in chromium and
 * webkit, with the native encoder switched off to reach the fallback). These
 * tests pin its contracts with stubs: feature detection, the native path,
 * the jSquash fallback and its options, and reading lossy/lossless back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jsquash = vi.hoisted(() => ({ encode: vi.fn(), init: vi.fn() }));
vi.mock('@jsquash/webp/encode', () => ({ default: jsquash.encode, init: jsquash.init }));

import {
  encodeWebp,
  encodeWebpWithInfo,
  resetWebpSupport,
  supportsNativeWebpEncode,
  webpKind,
  webpKindOfBlob,
} from '../../../../src/engines/image/webp';

/** A minimal RIFF/WEBP file holding one chunk of `id` (VP8 or VP8L), after an optional VP8X + ICCP. */
function riffWith(id: 'VP8 ' | 'VP8L', extended = false): Uint8Array {
  const chunk = (fourcc: string, len: number) => [
    ...[...fourcc].map((c) => c.charCodeAt(0)),
    len & 255,
    0,
    0,
    0,
    ...new Array(len + (len & 1)).fill(0),
  ];
  const body = [
    ...[...'WEBP'].map((c) => c.charCodeAt(0)),
    ...(extended ? [...chunk('VP8X', 10), ...chunk('ICCP', 7)] : []),
    ...chunk(id, 6),
  ];
  return new Uint8Array([0x52, 0x49, 0x46, 0x46, body.length & 255, body.length >> 8, 0, 0, ...body]);
}

const proto = HTMLCanvasElement.prototype;
const original = { toBlob: proto.toBlob, getContext: proto.getContext };

/** Make canvas.toBlob produce a Blob of `typeFor(requested)`, or throw / give null. */
function stubToBlob(typeFor: (requested: string) => string | null | 'throw', body: Uint8Array = riffWith('VP8 ')) {
  const calls: { type: string; quality: unknown; width: number; height: number }[] = [];
  const canvases: HTMLCanvasElement[] = [];
  proto.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback, type = 'image/png', quality?: unknown) {
    calls.push({ type, quality, width: this.width, height: this.height });
    canvases.push(this);
    const out = typeFor(type);
    if (out === 'throw') throw new Error('nope');
    queueMicrotask(() => cb(out === null ? null : new Blob([body as Uint8Array<ArrayBuffer>], { type: out })));
  } as typeof proto.toBlob;
  return Object.assign(calls, { canvases });
}

const fakeImageData = { data: new Uint8ClampedArray(4 * 6), width: 3, height: 2 };

function stubContext() {
  const getImageData = vi.fn(() => fakeImageData);
  proto.getContext = vi.fn(() => ({ getImageData })) as unknown as typeof proto.getContext;
  return getImageData;
}

function canvas(width = 3, height = 2) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

beforeEach(() => {
  resetWebpSupport();
  jsquash.encode.mockReset();
  jsquash.encode.mockResolvedValue(new Uint8Array([0x52, 0x49, 0x46, 0x46]).buffer);
  jsquash.init.mockReset();
  jsquash.init.mockResolvedValue({});
});

afterEach(() => {
  proto.toBlob = original.toBlob;
  proto.getContext = original.getContext;
});

const nativeWebp = (t: string) => t;
const safariLike = () => 'image/png';

describe('supportsNativeWebpEncode', () => {
  it('is true when a 1×1 canvas encodes to image/webp', async () => {
    const calls = stubToBlob(nativeWebp);
    expect(await supportsNativeWebpEncode()).toBe(true);
    expect([...calls]).toEqual([{ type: 'image/webp', quality: undefined, width: 1, height: 1 }]);
  });

  it('is false when the browser falls back to PNG (Safari)', async () => {
    stubToBlob(safariLike);
    expect(await supportsNativeWebpEncode()).toBe(false);
  });

  it('is false when toBlob throws or gives no Blob', async () => {
    stubToBlob(() => 'throw');
    expect(await supportsNativeWebpEncode()).toBe(false);
    resetWebpSupport();
    stubToBlob(() => null);
    expect(await supportsNativeWebpEncode()).toBe(false);
  });

  it('releases the probe canvas', async () => {
    const calls = stubToBlob(nativeWebp);
    await supportsNativeWebpEncode();
    expect(calls.canvases[0]).toMatchObject({ width: 0, height: 0 });
  });

  it('checks once per page', async () => {
    const calls = stubToBlob(nativeWebp);
    await supportsNativeWebpEncode();
    await supportsNativeWebpEncode();
    expect(calls).toHaveLength(1);
  });
});

describe('encodeWebp', () => {
  it('uses the browser encoder when it supports WebP, passing the quality through', async () => {
    const calls = stubToBlob(nativeWebp);
    const blob = await encodeWebp(canvas(), 0.8);
    expect(blob.type).toBe('image/webp');
    expect(calls.at(-1)).toMatchObject({ type: 'image/webp', quality: 0.8, width: 3, height: 2 });
    expect(jsquash.encode).not.toHaveBeenCalled();
  });

  it('falls back to jSquash with quality × 100 when the browser cannot encode WebP', async () => {
    stubToBlob(safariLike);
    const getImageData = stubContext();
    const blob = await encodeWebp(canvas(), 0.8);
    expect(getImageData).toHaveBeenCalledWith(0, 0, 3, 2);
    expect(jsquash.encode).toHaveBeenCalledWith(fakeImageData, { quality: 80, lossless: 0 });
    expect(blob.type).toBe('image/webp');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([0x52, 0x49, 0x46, 0x46]);
  });

  it('asks the fallback for lossless at quality 1, as Chrome and Safari do natively', async () => {
    stubToBlob(safariLike);
    stubContext();
    await encodeWebp(canvas(), 1);
    expect(jsquash.encode).toHaveBeenCalledWith(fakeImageData, { quality: 100, lossless: 1 });
  });

  it('falls back when the browser claims support but returns another type', async () => {
    let first = true;
    stubToBlob((t) => {
      if (first) {
        first = false;
        return t; // the 1×1 probe says WebP
      }
      return 'image/png';
    });
    stubContext();
    const blob = await encodeWebp(canvas(), 0.5);
    expect(jsquash.encode).toHaveBeenCalledWith(fakeImageData, { quality: 50, lossless: 0 });
    expect(blob.type).toBe('image/webp');
  });

  it('clamps the quality to 0..1', async () => {
    stubToBlob(safariLike);
    stubContext();
    await encodeWebp(canvas(), 7);
    expect(jsquash.encode).toHaveBeenLastCalledWith(fakeImageData, { quality: 100, lossless: 1 });
    await encodeWebp(canvas(), -1);
    expect(jsquash.encode).toHaveBeenLastCalledWith(fakeImageData, { quality: 0, lossless: 0 });
  });

  it('says when the built-in encoder could not be loaded', async () => {
    stubToBlob(safariLike);
    stubContext();
    jsquash.init.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    // After a redeploy the old chunk is gone and the browser caches the failed import: only a reload helps.
    await expect(encodeWebp(canvas(), 0.8)).rejects.toThrow(
      'The built-in WebP encoder could not be loaded. Reload the page and try again',
    );
    expect(jsquash.encode).not.toHaveBeenCalled();
    // A later attempt loads it again rather than reusing the failure.
    await expect(encodeWebp(canvas(), 0.8)).resolves.toBeInstanceOf(Blob);
  });

  it('says when the image itself could not be encoded (for example, out of memory)', async () => {
    stubToBlob(safariLike);
    stubContext();
    jsquash.encode.mockRejectedValueOnce(new RangeError('Out of memory'));
    await expect(encodeWebp(canvas(), 0.8)).rejects.toThrow(
      'The built-in WebP encoder could not encode this image. It may be too large for this device',
    );
  });

  it('loads the built-in encoder once', async () => {
    stubToBlob(safariLike);
    stubContext();
    await encodeWebp(canvas(), 0.8);
    await encodeWebp(canvas(), 0.8);
    expect(jsquash.init).toHaveBeenCalledTimes(1);
  });
});

describe('encodeWebpWithInfo', () => {
  it('reports the native encoder', async () => {
    stubToBlob(nativeWebp);
    expect((await encodeWebpWithInfo(canvas(), 0.8)).encoder).toBe('native');
  });

  it('reports the built-in encoder when the browser cannot write WebP', async () => {
    stubToBlob(safariLike);
    stubContext();
    expect((await encodeWebpWithInfo(canvas(), 0.8)).encoder).toBe('wasm');
  });

  it('reports the built-in encoder when one canvas falls back although the probe said yes', async () => {
    let first = true;
    stubToBlob((t) => {
      if (first) {
        first = false;
        return t;
      }
      return 'image/png';
    });
    stubContext();
    expect((await encodeWebpWithInfo(canvas(), 0.5)).encoder).toBe('wasm');
  });

  it('at quality 1 keeps a lossless native WebP', async () => {
    stubToBlob(nativeWebp, riffWith('VP8L', true));
    const { blob, encoder } = await encodeWebpWithInfo(canvas(), 1);
    expect(encoder).toBe('native');
    expect(await webpKindOfBlob(blob)).toBe('lossless');
    expect(jsquash.encode).not.toHaveBeenCalled();
  });

  it('at quality 1 re-encodes a lossy native WebP losslessly with the built-in encoder', async () => {
    stubToBlob(nativeWebp, riffWith('VP8 ', true));
    stubContext();
    const { encoder } = await encodeWebpWithInfo(canvas(), 1);
    expect(encoder).toBe('wasm');
    expect(jsquash.encode).toHaveBeenCalledWith(fakeImageData, { quality: 100, lossless: 1 });
  });
});

describe('webpKindOfBlob', () => {
  it('reads the kind from the chunk headers', async () => {
    expect(await webpKindOfBlob(new Blob([riffWith('VP8L', true) as Uint8Array<ArrayBuffer>]))).toBe('lossless');
    expect(await webpKindOfBlob(new Blob([riffWith('VP8 ') as Uint8Array<ArrayBuffer>]))).toBe('lossy');
    expect(await webpKindOfBlob(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])]))).toBeNull();
  });

  it('reads only the headers, not the whole file', async () => {
    const big = new Uint8Array(riffWith('VP8L', true).length + 100_000);
    big.set(riffWith('VP8L', true));
    const blob = new Blob([big]);
    const slices: number[] = [];
    const slice = blob.slice.bind(blob);
    blob.slice = ((a?: number, b?: number) => {
      slices.push((b ?? blob.size) - (a ?? 0));
      return slice(a, b);
    }) as typeof blob.slice;
    expect(await webpKindOfBlob(blob)).toBe('lossless');
    expect(Math.max(...slices)).toBeLessThanOrEqual(16);
  });
});

describe('webpKind', () => {
  const riff = (...chunks: [string, number][]) => {
    const parts: number[] = [];
    for (const [id, len] of chunks) {
      parts.push(...[...id].map((c) => c.charCodeAt(0)), len & 255, (len >> 8) & 255, 0, 0, ...new Array(len + (len & 1)).fill(0));
    }
    const body = [...'WEBP'].map((c) => c.charCodeAt(0)).concat(parts);
    const size = body.length;
    return new Uint8Array([0x52, 0x49, 0x46, 0x46, size & 255, (size >> 8) & 255, 0, 0, ...body]);
  };

  it('reads a simple lossy (VP8) or lossless (VP8L) file', () => {
    expect(webpKind(riff(['VP8 ', 10]))).toBe('lossy');
    expect(webpKind(riff(['VP8L', 5]))).toBe('lossless');
  });

  it('skips VP8X, ICCP and ALPH chunks to find the image data', () => {
    expect(webpKind(riff(['VP8X', 10], ['ICCP', 7], ['VP8L', 4]))).toBe('lossless');
    expect(webpKind(riff(['VP8X', 10], ['ALPH', 3], ['VP8 ', 4]))).toBe('lossy');
  });

  it('is null for anything that is not a WebP', () => {
    expect(webpKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(webpKind(riff(['VP8X', 10]))).toBeNull();
    expect(webpKind(new Uint8Array())).toBeNull();
  });
});
