import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ZIP_NAME, zipBlobs, zipFiles } from '../../../../src/engines/image/zip';

const u8 = (bytes: number[]) => new Uint8Array(bytes);

describe('zipFiles', () => {
  it('de-duplicates names: a.png, a (2).png, with the matching data', () => {
    const zip = zipFiles([
      { name: 'a.png', data: u8([1]) },
      { name: 'a.png', data: u8([2]) },
    ]);
    const files = unzipSync(zip);
    expect(Object.keys(files)).toEqual(['a.png', 'a (2).png']);
    expect([...files['a.png']!]).toEqual([1]);
    expect([...files['a (2).png']!]).toEqual([2]);
  });

  it('starts with the PK signature', () => {
    const zip = zipFiles([{ name: 'x.webp', data: u8([9, 9, 9]) }]);
    expect([...zip.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it('stores files without compression (method 0): images are already compressed', () => {
    const data = new Uint8Array(4096).fill(7); // would deflate to almost nothing
    const zip = zipFiles([{ name: 'flat.png', data }]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint16(8, true)).toBe(0); // local header: compression method
    expect(view.getUint32(18, true)).toBe(4096); // compressed size = original size
    expect(zip.byteLength).toBeGreaterThan(4096);
  });

  it('keeps the input order and every byte', () => {
    const files = unzipSync(
      zipFiles([
        { name: 'b.png', data: u8([2, 2]) },
        { name: 'a.png', data: u8([1]) },
      ]),
    );
    expect(Object.keys(files)).toEqual(['b.png', 'a.png']);
    expect([...files['b.png']!]).toEqual([2, 2]);
  });

  it('names the download toolcraftweb-converted.zip', () => {
    expect(ZIP_NAME).toBe('toolcraftweb-converted.zip');
  });

  it('refuses an empty list', () => {
    expect(() => zipFiles([])).toThrow(RangeError);
  });
});

describe('zipBlobs (streamed, one file in memory at a time)', () => {
  const blob = (bytes: number[]) => new Blob([new Uint8Array(bytes)]);
  const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

  it('gives the same entries as zipFiles: de-duplicated names, matching data, input order', async () => {
    const zip = await zipBlobs([
      { name: 'a.png', blob: blob([1]) },
      { name: 'a.png', blob: blob([2, 2]) },
      { name: 'b.png', blob: blob([3]) },
    ]);
    expect(zip.type).toBe('application/zip');
    const files = unzipSync(await bytesOf(zip));
    expect(Object.keys(files)).toEqual(['a.png', 'a (2).png', 'b.png']);
    expect([...files['a (2).png']!]).toEqual([2, 2]);
  });

  it('starts with PK and stores entries uncompressed (method 0)', async () => {
    const data = new Uint8Array(4096).fill(7);
    const bytes = await bytesOf(await zipBlobs([{ name: 'flat.png', blob: new Blob([data]) }]));
    expect([...bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(8, true)).toBe(0);
    expect([...unzipSync(bytes)['flat.png']!]).toEqual([...data]);
  });

  it('reads the files one at a time', async () => {
    let open = 0;
    let most = 0;
    const tracked = (bytes: number[]) => {
      const b = blob(bytes);
      return Object.assign(b, {
        arrayBuffer: async () => {
          open++;
          most = Math.max(most, open);
          await new Promise((r) => setTimeout(r, 5));
          open--;
          return new Uint8Array(bytes).buffer;
        },
      });
    };
    await zipBlobs([
      { name: 'a', blob: tracked([1]) },
      { name: 'b', blob: tracked([2]) },
      { name: 'c', blob: tracked([3]) },
    ]);
    expect(most).toBe(1);
  });

  it('refuses an empty list', async () => {
    await expect(zipBlobs([])).rejects.toThrow(RangeError);
  });
});
