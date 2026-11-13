/**
 * "Download all": pack converted images into one .zip with fflate. Pure (no
 * DOM), but fflate is a library: widgets load this module with a dynamic
 * import() only when the user asks for the zip.
 */
import { Zip, ZipPassThrough, zipSync, type Zippable } from 'fflate';
import { uniqueNames } from './filename';

// The zip's name lives in ./filename so widgets can use it without importing fflate.
export { ZIP_NAME } from './filename';

/**
 * A zip holding `files` in order, built in one go. Entries are stored, not
 * deflated (`level: 0`): PNG and WebP are already compressed, so deflating
 * would cost time for almost nothing. Repeated names get ` (2)`, ` (3)`…
 * (uniqueNames). Needs every file in memory at once; widgets use zipBlobs.
 */
export function zipFiles(files: { name: string; data: Uint8Array }[]): Uint8Array {
  if (files.length === 0) throw new RangeError('There are no files to zip.');
  const names = uniqueNames(files.map((f) => f.name));
  const entries: Zippable = {};
  files.forEach((file, i) => {
    entries[names[i]!] = file.data;
  });
  return zipSync(entries, { level: 0 });
}

/**
 * The same zip as zipFiles (stored entries, the same names), streamed: the
 * files are read one at a time, and each chunk fflate emits is moved straight
 * into a Blob, so memory peaks at the zip plus one file instead of several
 * copies of everything.
 */
export async function zipBlobs(files: { name: string; blob: Blob }[]): Promise<Blob> {
  if (files.length === 0) throw new RangeError('There are no files to zip.');
  const names = uniqueNames(files.map((f) => f.name));
  const parts: Blob[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]));
  });
  for (const [i, file] of files.entries()) {
    const entry = new ZipPassThrough(names[i]!); // stored: compression method 0
    zip.add(entry);
    entry.push(new Uint8Array(await file.blob.arrayBuffer()), true);
    if (failure) throw failure;
  }
  zip.end();
  if (failure) throw failure;
  return new Blob(parts, { type: 'application/zip' });
}
