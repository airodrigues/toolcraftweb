/**
 * File naming and size checks shared by the image converters. Pure: no DOM.
 */

/** The name of every "Download all" zip (./zip.ts builds it). */
export const ZIP_NAME = 'toolcraftweb-converted.zip';

/** Files above this size get a warning (spec §7: files over 50 MB trigger a warning). */
export const LARGE_FILE_BYTES = 50 * 1024 * 1024;

/**
 * The download name for a converted file: the input name with its last
 * extension swapped (`logo.svg` → `logo.png`). No name gives `image.<ext>`.
 */
export function outputFilename(inputName: string | undefined, ext: string): string {
  const extension = ext.replace(/^\./, '');
  const name = (inputName ?? '').trim();
  if (name === '') return `image.${extension}`;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base}.${extension}`;
}

/** The warning for a file over 50 MB, or null. Accepts a File or anything with a size. */
export function checkFileSize(file: Pick<File, 'size'>): string | null {
  if (file.size <= LARGE_FILE_BYTES) return null;
  const mb = Math.round(file.size / 1024 / 1024);
  return `This file is ${mb} MB. Files over 50 MB can take a long time to convert, and the browser may run out of memory.`;
}

/** `name` split before its last extension (`a.png` → `a`, `.png`); a leading dot is not an extension. */
function splitExtension(name: string): [string, string] {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}

/**
 * Names that can sit side by side in one folder or zip: a repeat gets
 * ` (2)`, ` (3)`… before its extension (`a.png`, `a (2).png`). Names that
 * differ only in case count as repeats, since Windows and macOS treat them
 * as the same file. A number already taken by another name is skipped.
 */
export function uniqueNames(names: readonly string[]): string[] {
  const taken = new Set(names.map((n) => n.toLowerCase()));
  const used = new Set<string>();
  return names.map((name) => {
    let out = name;
    if (used.has(name.toLowerCase())) {
      const [base, ext] = splitExtension(name);
      for (let n = 2; ; n++) {
        out = `${base} (${n})${ext}`;
        const key = out.toLowerCase();
        if (!used.has(key) && !taken.has(key)) break;
      }
    }
    used.add(out.toLowerCase());
    return out;
  });
}
