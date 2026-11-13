/**
 * Client controller for RasterConvert.astro (png-to-webp and webp-to-png).
 * Each dropped file is decoded, drawn on a canvas and re-encoded in this tab;
 * nothing is fetched or uploaded. Files are converted one at a time and each
 * canvas and ImageBitmap is released as soon as its file is done, so memory
 * stays near one image plus the finished files. Dropping new files (or moving
 * the quality slider, debounced) cancels the batch in progress and starts
 * again. Batches are chained: a new one starts only after the cancelled one
 * has stopped, so at most one image is ever being decoded or encoded.
 *
 * Heavy code loads on demand: fflate only when "Download all" is clicked
 * (../engines/image/zip), and the jSquash WebP encoder only when this browser
 * cannot write WebP itself (../engines/image/webp). Never imports src/data.
 */
import { formatBytes, sizeChange } from '../engines/image/bytes';
import { ZIP_NAME, checkFileSize, outputFilename, uniqueNames } from '../engines/image/filename';
import { canvasToBlob, loadImageFile } from '../engines/image/rasterize';
import { encodeWebpWithInfo, webpKindOfBlob, type WebpEncoder, type WebpKind } from '../engines/image/webp';
import { announce, bindBlobDownload } from '../lib/client/ui';

/** Longest side of a row thumbnail, in pixels (shown at 48 CSS px, sharp on 2× screens). */
const THUMB_SIDE = 96;
/** Quiet time after the last quality change before the files are converted again. */
const QUALITY_DEBOUNCE_MS = 300;

const NOTICE_FALLBACK =
  "The WebP encoder built into this tool (libwebp) encoded these files, because this browser's own encoder could not write them as asked. It is loaded from this site the first time it is needed and runs in this tab like the rest of the tool.";

type Output = { blob: Blob; kind: WebpKind | null; encoder: WebpEncoder | null };

type Row = {
  file: File;
  /** Download name, unique within the batch (the same name the zip uses). */
  name: string;
  li: HTMLLIElement;
  thumbUrl: string | null;
  output: Output | null;
  error: string | null;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const isPngOrJpg = (file: File) =>
  /\.(?:png|jpe?g)$/i.test(file.name) || file.type === 'image/png' || file.type === 'image/jpeg';
const isWebp = (file: File) => /\.webp$/i.test(file.name) || file.type === 'image/webp';

function release(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/** A canvas holding the bitmap at its own size, or a readable error. */
function drawFull(bitmap: ImageBitmap): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) {
    release(canvas);
    throw new Error(`Your browser could not create a ${bitmap.width} × ${bitmap.height} px image.`);
  }
  ctx.drawImage(bitmap, 0, 0);
  return canvas;
}

/** A small PNG of the bitmap for the row thumbnail. */
async function thumbnail(bitmap: ImageBitmap): Promise<Blob> {
  const scale = Math.min(1, THUMB_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no context');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas, 'image/png');
  } finally {
    release(canvas);
  }
}

export function mountRasterConvert(root: HTMLElement): void {
  const to: 'webp' | 'png' = root.dataset.to === 'webp' ? 'webp' : 'png';
  const q = <T extends Element = HTMLElement>(field: string) => root.querySelector<T>(`[data-field="${field}"]`);
  const fileInput = root.querySelector<HTMLInputElement>('input[type="file"]')!;
  const fileHint = fileInput.getAttribute('aria-describedby') ?? '';
  const errorEl = q('error')!;
  const notices = q<HTMLUListElement>('notices')!;
  const list = q<HTMLOListElement>('rows')!;
  const empty = q('empty')!;
  const quality = q<HTMLInputElement>('quality');
  const qualityValue = q<HTMLOutputElement>('quality-value');
  const zipBox = q('zip')!;
  const zipButton = zipBox.querySelector<HTMLButtonElement>('[data-action="download"]')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const idleText = (stats.textContent ?? '').trim();
  const slug = fileInput.id.replace(/-file$/, '');

  let rows: Row[] = [];
  let batch = 0;
  /** The chain of batches; each starts after the previous one has stopped. "Download all" waits for it. */
  let running: Promise<void> = Promise.resolve();
  let qualityTimer: ReturnType<typeof setTimeout> | undefined;

  const accepts = to === 'webp' ? isPngOrJpg : isWebp;
  const rejectMessage = (file: File) =>
    to === 'webp'
      ? `"${file.name}" is not a PNG or JPG image.${isWebp(file) ? ' To turn a WebP into a PNG, use the WebP to PNG converter.' : ''}`
      : `"${file.name}" is not a WebP image.${isPngOrJpg(file) ? ' To turn a PNG or JPG into a WebP, use the PNG to WebP converter.' : ''}`;

  /** Show or clear the batch error, linked to the file input. */
  const showError = (message: string | null) => {
    errorEl.textContent = message ?? '';
    errorEl.hidden = message === null;
    if (message === null) fileInput.removeAttribute('aria-invalid');
    else fileInput.setAttribute('aria-invalid', 'true');
    fileInput.setAttribute('aria-describedby', message === null ? fileHint : `${fileHint} ${errorEl.id}`.trim());
  };

  const showNotices = (items: string[]) => {
    notices.replaceChildren(
      ...items.map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }),
    );
    notices.hidden = items.length === 0;
  };

  /** Drop every row and free what it holds (thumbnail URLs; output Blobs go with the row). */
  const clearRows = () => {
    for (const row of rows) if (row.thumbUrl) URL.revokeObjectURL(row.thumbUrl);
    rows = [];
    list.replaceChildren();
    list.hidden = true;
    empty.hidden = false;
    zipButton.hidden = true;
  };

  /** Paint one row from its state. */
  const paint = (row: Row, index: number, state: 'waiting' | 'converting' | 'done' | 'error') => {
    const { li } = row;
    li.dataset.state = state;
    const thumb = document.createElement(row.thumbUrl ? 'img' : 'span');
    thumb.className = 'raster-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    if (thumb instanceof HTMLImageElement && row.thumbUrl) {
      thumb.src = row.thumbUrl;
      thumb.alt = '';
      thumb.width = 48;
      thumb.height = 48;
    }

    const meta = document.createElement('div');
    meta.className = 'raster-meta';
    const name = document.createElement('p');
    name.className = 'raster-name';
    name.textContent = state === 'done' ? `${row.file.name} → ${row.name}` : row.file.name;
    meta.append(name);

    const line = (cls: string, text: string, id?: string) => {
      const p = document.createElement('p');
      p.className = cls;
      p.textContent = text;
      if (id) p.id = id;
      meta.append(p);
      return p;
    };

    if (state === 'waiting') line('raster-detail', `${formatBytes(row.file.size)} · Waiting`);
    if (state === 'converting') line('raster-detail', `${formatBytes(row.file.size)} · Converting…`);
    if (state === 'done' && row.output) {
      const { blob, kind } = row.output;
      const change = sizeChange(row.file.size, blob.size);
      line(
        'raster-detail',
        `${formatBytes(row.file.size)} → ${formatBytes(blob.size)}${change ? ` (${change})` : ''}${kind ? ` · ${kind}` : ''}`,
      );
    }
    if (state === 'error' && row.error) line('raster-row-error', row.error, `${slug}-row-${index + 1}-error`);
    const big = checkFileSize(row.file);
    if (big && state !== 'error') line('raster-note', big);

    const parts: Node[] = [thumb, meta];
    if (state === 'done') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-ghost';
      button.dataset.action = 'download';
      button.textContent = 'Download';
      button.setAttribute('aria-label', `Download ${row.name}`);
      parts.push(button);
    }
    li.replaceChildren(...parts);
    if (state === 'done') {
      bindBlobDownload(li, { getBlob: () => row.output?.blob ?? null, filename: row.name });
    }
  };

  /** Decode, draw and encode one file. Null when the batch was cancelled meanwhile. */
  const convert = async (row: Row, id: number, q: number): Promise<{ output: Output; thumb: Blob } | null> => {
    if (!accepts(row.file)) throw new Error(rejectMessage(row.file));
    const bitmap = await loadImageFile(row.file);
    let canvas: HTMLCanvasElement | null = null;
    let thumb: Blob;
    try {
      if (id !== batch) return null;
      thumb = await thumbnail(bitmap);
      if (id !== batch) return null;
      canvas = drawFull(bitmap);
    } finally {
      bitmap.close();
    }
    try {
      if (id !== batch) return null;
      if (to === 'png') {
        return { output: { blob: await canvasToBlob(canvas, 'image/png'), kind: null, encoder: null }, thumb };
      }
      const { blob, encoder } = await encodeWebpWithInfo(canvas, q);
      return { output: { blob, kind: await webpKindOfBlob(blob), encoder }, thumb };
    } finally {
      release(canvas);
    }
  };

  const summary = (done: Row[], failed: Row[]): string => {
    const total = done.length + failed.length;
    if (done.length === 0) return `${plural(total, 'file')} could not be converted`;
    const before = done.reduce((n, r) => n + r.file.size, 0);
    const after = done.reduce((n, r) => n + r.output!.blob.size, 0);
    const change = sizeChange(before, after);
    const sizes = `${formatBytes(before)} → ${formatBytes(after)}${change ? ` (${change})` : ''}`;
    if (failed.length === 0) return `${plural(done.length, 'file')} converted · ${sizes}`;
    return `${done.length} of ${plural(total, 'file')} converted · ${sizes} · ${failed.length} failed`;
  };

  const run = async (id: number, q: number) => {
    const total = rows.length;
    list.setAttribute('aria-busy', 'true');
    announce(`Converting ${plural(total, 'file')}…`);
    const extra: string[] = [];
    for (const [i, row] of rows.entries()) {
      if (id !== batch) return;
      stats.textContent = `Converting ${i + 1} of ${total}…`;
      paint(row, i, 'converting');
      try {
        const result = await convert(row, id, q);
        if (!result || id !== batch) return; // cancelled: the new batch owns the list
        row.output = result.output;
        row.thumbUrl = URL.createObjectURL(result.thumb);
        paint(row, i, 'done');
      } catch (err) {
        if (id !== batch) return;
        row.error = err instanceof Error ? err.message : String(err);
        paint(row, i, 'error');
      }
    }
    if (id !== batch) return;
    list.removeAttribute('aria-busy');

    // The notice follows what actually ran, file by file.
    if (rows.some((r) => r.output?.encoder === 'wasm')) extra.push(NOTICE_FALLBACK);
    showNotices(extra);

    const done = rows.filter((r) => r.output);
    const failed = rows.filter((r) => r.error);
    zipButton.hidden = done.length < 2;
    const status = summary(done, failed);
    stats.textContent = status;
    showError(done.length === 0 ? `None of the files could be converted. Each file's problem is shown below.` : null);

    const parts = [`${status}.`];
    if (done.length === 1 && rows.length === 1) parts.push(`Ready to download ${done[0]!.name}.`);
    else if (done.length > 0) parts.push(done.length >= 2 ? 'Download each file or all of them as a zip.' : 'Ready to download.');
    for (const row of failed) parts.push(row.error!);
    if (extra.length > 0) parts.push(...extra);
    announce(parts.join(' '));
  };

  const start = (files: File[]) => {
    const id = ++batch; // cancels the batch in progress at its next check
    clearRows();
    showError(null);
    showNotices([]);
    if (files.length === 0) {
      stats.textContent = idleText;
      running = Promise.resolve();
      return;
    }
    const names = uniqueNames(files.map((f) => outputFilename(f.name, to)));
    rows = files.map((file, i) => {
      const li = document.createElement('li');
      li.className = 'raster-row';
      return { file, name: names[i]!, li, thumbUrl: null, output: null, error: null };
    });
    rows.forEach((row, i) => paint(row, i, 'waiting'));
    list.replaceChildren(...rows.map((r) => r.li));
    list.hidden = false;
    empty.hidden = true;
    const q = quality ? Number(quality.value) / 100 : 1;
    // Chained: a cancelled batch finishes its current await first, then this one
    // starts, so two batches never decode at the same time.
    running = running
      .then(() => run(id, q))
      .catch((err) => {
        if (id !== batch) return;
        const message = err instanceof Error ? err.message : String(err);
        showError(message);
        announce(message);
      });
  };

  root.addEventListener('tcw:files', (e) => {
    clearTimeout(qualityTimer);
    start(Array.from((e as CustomEvent<File[]>).detail));
  });

  quality?.addEventListener('input', () => {
    if (qualityValue) qualityValue.textContent = quality.value;
  });
  // Re-convert once the slider settles: a held arrow key or repeated assistive
  // technology steps fire `change` many times a second.
  quality?.addEventListener('change', () => {
    clearTimeout(qualityTimer);
    qualityTimer = setTimeout(() => {
      if (rows.length > 0) start(rows.map((r) => r.file));
    }, QUALITY_DEBOUNCE_MS);
  });

  bindBlobDownload(zipBox, {
    getBlob: async () => {
      const id = batch;
      await running;
      if (id !== batch) return null;
      const done = rows.filter((r) => r.output);
      if (done.length === 0) return null;
      // Streamed one file at a time and not cached: memory peaks at the
      // outputs plus the zip plus one file, and the zip is freed after saving.
      const { zipBlobs } = await import('../engines/image/zip');
      return zipBlobs(done.map((r) => ({ name: r.name, blob: r.output!.blob })));
    },
    filename: ZIP_NAME,
  });
}
