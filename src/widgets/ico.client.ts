/**
 * Client controller for Ico.astro (svg-to-ico and png-to-ico). Each checked
 * size is drawn locally on its own canvas, encoded as PNG and packed into one
 * .ico by encodeIco; nothing is fetched or uploaded. Sizes are drawn one at a
 * time and each canvas is released right after encoding, so memory stays near
 * one source image plus one small canvas. The preview strip shows the exact
 * PNGs inside the ICO, and any error clears both. Never imports src/data
 * (that would bundle Zod).
 */
import { checkFileSize, outputFilename } from '../engines/image/filename';
import { encodeIco, fitSquare, halvingSteps, upscaleWarning } from '../engines/image/ico';
import { canvasToBlob, loadImageFile, rasterizeSvg } from '../engines/image/rasterize';
import { FALLBACK_SIZE, hasExternalRefs, readSvgSize } from '../engines/image/svg-meta';
import { announce, bindBlobDownload } from '../lib/client/ui';

const NOTICE_EXTERNAL =
  'This SVG refers to files outside itself, such as web fonts, linked images or stylesheets. Browsers do not load those when drawing an SVG as an image, so they will be missing from the icon, and text is drawn in a font installed on your device instead. Embed the images and convert text to outlines before exporting.';

const NOTICE_FALLBACK = `This SVG has no usable viewBox and does not give both its width and its height in pixels, so the tool treats it as ${FALLBACK_SIZE} × ${FALLBACK_SIZE} px and scales that square to each icon size. If the icon comes out too small or cut off, add a viewBox to the SVG, such as viewBox="0 0 24 24" for a 24 px icon.`;

/**
 * The notice for a source that is not square. `what` names the size the way
 * it was read: a raster's pixels, an SVG's width/height (CSS px, or derived
 * from the viewBox ratio) or an SVG's viewBox, whose numbers are user units.
 */
const notSquare = (width: number, height: number, what: 'image' | 'svg-size' | 'svg-viewbox') => {
  const size = `${fmt(width)} × ${fmt(height)}`;
  const subject =
    what === 'image'
      ? `This image is ${size} px`
      : what === 'svg-size'
        ? `This SVG's size is ${size} px`
        : `This SVG's viewBox is ${size} units`;
  return `${subject}, not square, so it is centred in each icon with transparent space ${
    width > height ? 'above and below' : 'on both sides'
  }.`;
};

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const isSvgFile = (file: File) => /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';
const RASTER_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const isRasterFile = (file: File) => /\.(?:png|jpe?g|webp)$/i.test(file.name) || RASTER_TYPES.has(file.type);

/** Fields whose paste belongs to the field itself. */
const TEXT_ENTRY = [
  'textarea',
  '[contenteditable]:not([contenteditable="false"])',
  'input:not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="color"]):not([type="range"])',
].join(', ');

/** Pasted text that is SVG markup (possibly after an XML declaration, comment or doctype). */
const looksLikeSvg = (text: string) =>
  /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(text);

/** What the ICO is made from. `notes` are worked out once, when the source is loaded. */
type Source =
  | { kind: 'svg'; name: string | undefined; text: string; notes: string[] }
  | { kind: 'raster'; name: string; bitmap: ImageBitmap; notes: string[] };

type ErrorTarget = 'file' | 'sizes' | null;

/** A canvas of `width` × `height`, or a readable error when the browser refuses it. */
function newCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not create the icon canvas.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [canvas, ctx];
}

function release(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Draw a bitmap into a `size` × `size` canvas, ratio kept and centred. A
 * large image is first halved step by step (each step released at once) so
 * small icons are smooth rather than aliased.
 */
function drawBitmap(bitmap: ImageBitmap, size: number): HTMLCanvasElement {
  const { width: bw, height: bh } = bitmap;
  const long = Math.max(bw, bh);
  let src: CanvasImageSource = bitmap;
  let step: HTMLCanvasElement | null = null;
  try {
    for (const side of halvingSteps(long, size)) {
      const w = Math.max(1, Math.round((bw * side) / long));
      const h = Math.max(1, Math.round((bh * side) / long));
      const [next, ctx] = newCanvas(w, h);
      ctx.drawImage(src, 0, 0, w, h);
      release(step);
      step = next;
      src = next;
    }
    const rect = fitSquare(bw, bh, size);
    const [canvas, ctx] = newCanvas(size, size);
    ctx.drawImage(src, rect.x, rect.y, rect.width, rect.height);
    return canvas;
  } finally {
    release(step);
  }
}

export function mountIco(root: HTMLElement): void {
  const mode = root.dataset.input === 'raster' ? 'raster' : 'svg';
  const q = <T extends Element = HTMLElement>(field: string) => root.querySelector<T>(`[data-field="${field}"]`)!;
  const fileInput = root.querySelector<HTMLInputElement>('input[type="file"]')!;
  const fileHint = fileInput.getAttribute('aria-describedby') ?? '';
  const fileNameEl = q('file-name');
  const errorEl = q('error');
  const notices = q<HTMLUListElement>('notices');
  const sizesBox = q<HTMLFieldSetElement>('sizes');
  const preview = q('preview');
  const strip = q<HTMLUListElement>('strip');
  const empty = q('empty');
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const idleText = (stats.textContent ?? '').trim();

  let source: Source | null = null;
  /** The latest ICO; Download awaits it so it always saves what the preview shows. */
  let current: Promise<Blob | null> = Promise.resolve(null);
  let previewUrls: string[] = [];
  let run = 0;
  let loads = 0;
  let announceNext = false;

  const checkedSizes = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('input[data-option="size"]:checked'))
      .map((box) => Number(box.value))
      .sort((a, b) => a - b);

  const setPreview = (items: { size: number; blob: Blob }[]) => {
    for (const url of previewUrls) URL.revokeObjectURL(url);
    previewUrls = [];
    strip.replaceChildren(
      ...items.map(({ size, blob }) => {
        const url = URL.createObjectURL(blob);
        previewUrls.push(url);
        const li = document.createElement('li');
        const img = document.createElement('img');
        img.src = url;
        img.width = size;
        img.height = size;
        img.alt = `Icon at ${size} × ${size} px`;
        const label = document.createElement('span');
        label.textContent = `${size} px`;
        label.setAttribute('aria-hidden', 'true');
        li.append(img, label);
        return li;
      }),
    );
    strip.hidden = items.length === 0;
    empty.hidden = items.length > 0;
  };

  const showFileName = () => {
    const name = source?.name;
    fileNameEl.textContent = name ?? '';
    fileNameEl.hidden = !name;
  };

  /** Show or clear the error, linked to the control it is about (the file input or the size checkboxes). */
  const showError = (message: string | null, target: ErrorTarget = null) => {
    errorEl.textContent = message ?? '';
    errorEl.hidden = message === null;
    const onFile = message !== null && target === 'file';
    if (onFile) fileInput.setAttribute('aria-invalid', 'true');
    else fileInput.removeAttribute('aria-invalid');
    fileInput.setAttribute('aria-describedby', onFile ? `${fileHint} ${errorEl.id}`.trim() : fileHint);
    if (message !== null && target === 'sizes') sizesBox.setAttribute('aria-describedby', errorEl.id);
    else sizesBox.removeAttribute('aria-describedby');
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

  /** Forget the result: no preview, nothing to download, idle status. Cancels any render in flight. */
  const clearOutput = () => {
    run++;
    current = Promise.resolve(null);
    setPreview([]);
    showNotices([]);
    stats.textContent = idleText;
  };

  const fail = (message: string, target: ErrorTarget): never => {
    showError(message, target);
    setPreview([]);
    stats.textContent = 'Fix the problem above to get an ICO';
    if (announceNext) announce(message);
    announceNext = false;
    throw new Error(message);
  };

  /** One size as a canvas; the caller releases it. */
  const draw = (src: Source, size: number): Promise<HTMLCanvasElement> =>
    src.kind === 'svg'
      ? rasterizeSvg(src.text, { width: size, height: size, background: null })
      : Promise.resolve().then(() => drawBitmap(src.bitmap, size));

  const render = async (id: number): Promise<Blob | null> => {
    const src = source;
    if (!src) {
      showError(null);
      clearOutput();
      announceNext = false;
      return null;
    }
    const sizes = checkedSizes();
    const notes = [...src.notes];
    if (src.kind === 'raster') {
      const warning = upscaleWarning(src.bitmap.width, src.bitmap.height, sizes);
      if (warning) notes.push(warning);
    }
    showNotices(notes);
    if (sizes.length === 0) return fail('Choose at least one size for the ICO.', 'sizes');

    stats.textContent = `Drawing ${sizes.length === 1 ? '1 size' : `${sizes.length} sizes`}…`;
    const images: { size: number; png: Uint8Array; blob: Blob }[] = [];
    try {
      // One size at a time: only one canvas is alive at any moment.
      for (const size of sizes) {
        const canvas = await draw(src, size);
        try {
          if (id !== run) return null; // superseded: skip the encode
          const blob = await canvasToBlob(canvas, 'image/png');
          images.push({ size, png: new Uint8Array(await blob.arrayBuffer()), blob });
        } finally {
          release(canvas);
        }
        if (id !== run) return null;
      }
    } catch (err) {
      if (id !== run) return null;
      // Only a file is linked to the file input; pasted markup came from no field.
      return fail(err instanceof Error ? err.message : String(err), src.name === undefined ? null : 'file');
    }
    if (id !== run) return null;

    const ico = new Blob([encodeIco(images) as Uint8Array<ArrayBuffer>], { type: 'image/x-icon' });
    showError(null);
    setPreview(images);
    const status = `ICO · ${sizes.join(', ')} px · ${formatBytes(ico.size)}`;
    stats.textContent = status;
    if (announceNext) {
      const count = notes.length === 1 ? '1 notice' : `${notes.length} notices`;
      announce(
        notes.length > 0
          ? `${status}. Ready to download. ${count} above the preview: ${notes.join(' ')}`
          : `${status}. Ready to download.`,
      );
    }
    announceNext = false;
    return ico;
  };

  const update = () => {
    const id = ++run;
    current = render(id);
    current.catch(() => {}); // reported in the widget; Download reports it again on click
  };

  /** Replace the source, closing the bitmap it held. */
  const setSource = (next: Source | null) => {
    if (source?.kind === 'raster') source.bitmap.close();
    source = next;
    showFileName();
  };

  /**
   * An input that cannot be used replaces the current source with nothing, so
   * no stale ICO remains. `target` is 'file' for a chosen file and null for
   * pasted markup (no field holds it, so none is marked invalid).
   */
  const rejectFile = (message: string, target: ErrorTarget = 'file') => {
    setSource(null);
    clearOutput();
    showError(message, target);
    announce(message);
    announceNext = false;
  };

  const loadSvgText = (text: string, name: string | undefined, sizeNotice: string | null) => {
    const read = readSvgSize(text);
    if (!read.ok) {
      return name
        ? rejectFile(`"${name}" is not a valid SVG. Check that it starts with <svg and that every tag is closed.`)
        : rejectFile(
            'The pasted text is not a valid SVG. Check that it starts with <svg and that every tag is closed.',
            null,
          );
    }
    const { width, height, source: from } = read.value;
    const notes: string[] = [];
    if (sizeNotice) notes.push(sizeNotice);
    if (from === 'fallback') notes.push(NOTICE_FALLBACK);
    else if (width !== height) notes.push(notSquare(width, height, from === 'viewBox' ? 'svg-viewbox' : 'svg-size'));
    if (hasExternalRefs(text)) notes.push(NOTICE_EXTERNAL);
    setSource({ kind: 'svg', name, text, notes });
    update();
  };

  const loadFile = async (chosen: File) => {
    const token = ++loads;
    announceNext = true;
    if (mode === 'svg') {
      if (!isSvgFile(chosen)) {
        return rejectFile(`"${chosen.name}" is not an SVG file. Choose a file that ends in .svg.`);
      }
      let text: string;
      try {
        text = await chosen.text();
      } catch {
        if (token === loads) rejectFile(`"${chosen.name}" could not be read.`);
        return;
      }
      if (token !== loads) return; // a newer file was chosen meanwhile
      announceNext = true;
      return loadSvgText(text, chosen.name, checkFileSize(chosen));
    }

    if (!isRasterFile(chosen)) {
      const why = isSvgFile(chosen) ? ' For an SVG, use the SVG to ICO converter.' : '';
      return rejectFile(`"${chosen.name}" is not a PNG, JPG or WebP image.${why}`);
    }
    stats.textContent = `Reading ${chosen.name}…`;
    let bitmap: ImageBitmap;
    try {
      bitmap = await loadImageFile(chosen);
    } catch (err) {
      if (token === loads) rejectFile(err instanceof Error ? err.message : String(err));
      return;
    }
    if (token !== loads) {
      bitmap.close();
      return;
    }
    const notes: string[] = [];
    const sizeNotice = checkFileSize(chosen);
    if (sizeNotice) notes.push(sizeNotice);
    if (bitmap.width !== bitmap.height) notes.push(notSquare(bitmap.width, bitmap.height, 'image'));
    announceNext = true;
    setSource({ kind: 'raster', name: chosen.name, bitmap, notes });
    update();
  };

  root.addEventListener('tcw:files', (e) => {
    const chosen = (e as CustomEvent<File[]>).detail[0];
    if (chosen) void loadFile(chosen);
  });

  // SVG markup pasted anywhere outside a text field becomes the source (SVG mode only;
  // pasted files go to the dropzone, which Dropzone.astro handles).
  if (mode === 'svg') {
    document.addEventListener('paste', (e) => {
      if (e.clipboardData?.files.length) return;
      const target = e.target instanceof Element ? e.target : null;
      // Leave pastes in text-entry fields alone. The dropzone's file input, the
      // size checkboxes and the surface radios take no text, so a paste there
      // (the dropzone advertises Ctrl+V) is handled here.
      if (target?.closest(TEXT_ENTRY)) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!looksLikeSvg(text)) return;
      e.preventDefault();
      loads++; // supersede a file still being read
      announceNext = true;
      loadSvgText(text, undefined, null);
    });
  }

  for (const box of root.querySelectorAll<HTMLInputElement>('input[data-option="size"]')) {
    box.addEventListener('change', () => {
      if (!source) return;
      announceNext = true;
      update();
    });
  }

  // Preview surface: display only; the ICO is the same on either.
  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="surface"]')) {
    radio.addEventListener('change', () => {
      preview.dataset.surface = radio.value === 'dark' ? 'dark' : 'light';
    });
  }

  bindBlobDownload(root, {
    getBlob: () => current,
    filename: () => outputFilename(source?.name, 'ico'),
  });
}
