/**
 * Client controller for SvgToPng.astro. The SVG is drawn locally through a
 * Blob URL `<img>` onto a canvas and encoded as PNG; nothing is fetched or
 * uploaded. Every change re-renders, so the preview is exactly the file
 * Download PNG saves. Never imports src/data (that would bundle Zod).
 */
import { checkFileSize, outputFilename } from '../engines/image/filename';
import { canvasToBlob, rasterizeSvg } from '../engines/image/rasterize';
import {
  FALLBACK_SIZE,
  checkOutputSize,
  fitToHeight,
  fitToWidth,
  hasExternalRefs,
  readSvgSize,
  scaleSize,
  type Size,
  type SvgSize,
} from '../engines/image/svg-meta';
import { announce, bindBlobDownload } from '../lib/client/ui';

const DEBOUNCE_MS = 300;

const NOTICE_FALLBACK = `This SVG has no width, height or viewBox, so it is drawn at ${FALLBACK_SIZE} × ${FALLBACK_SIZE} px. Choose Custom to set another size.`;
const NOTICE_EXTERNAL =
  'This SVG refers to files outside itself, such as web fonts, linked images or stylesheets. Browsers do not load those when drawing an SVG as an image, so they will be missing from the PNG, and text is drawn in a font installed on your device instead. Embed the images and convert text to outlines before exporting.';

const fmt = (n: number) => n.toLocaleString('en-US');

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** A file is taken as SVG by its extension or its MIME type. */
const isSvgFile = (file: File) => /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';

/** Pasted text that is SVG markup (possibly after an XML declaration, comment or doctype). */
const looksLikeSvg = (text: string) => /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(text);

export function mountSvgToPng(root: HTMLElement): void {
  const q = <T extends Element = HTMLElement>(field: string) => root.querySelector<T>(`[data-field="${field}"]`)!;
  const filePane = q('file-pane');
  const codePane = q('code-pane');
  const fileNameEl = q('file-name');
  const code = q<HTMLTextAreaElement>('code');
  const errorEl = q('error');
  const notices = q<HTMLUListElement>('notices');
  const custom = q('custom');
  const widthIn = q<HTMLInputElement>('width');
  const heightIn = q<HTMLInputElement>('height');
  const color = q<HTMLInputElement>('color');
  const previewImg = q<HTMLImageElement>('preview-img');
  const empty = q('empty');
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const idleText = stats.textContent ?? '';

  /** The SVG being converted, and the name of the file it came from (for the download name). */
  let svgText = '';
  let fileName: string | undefined;
  let fileNotice: string | null = null;
  /** The SVG's own size, once it has been read. */
  let base: SvgSize | null = null;
  /** The latest render; Download awaits it so it always saves what the preview shows. */
  let current: Promise<Blob | null> = Promise.resolve(null);
  let previewUrl: string | null = null;
  let run = 0;
  let announceNext = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const picked = (option: string) =>
    root.querySelector<HTMLInputElement>(`input[data-option="${option}"]:checked`)?.value ?? '';

  const setPreview = (blob: Blob | null, size?: Size) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = blob ? URL.createObjectURL(blob) : null;
    if (previewUrl && size) {
      previewImg.src = previewUrl;
      previewImg.alt = `Preview of the PNG, ${fmt(size.width)} × ${fmt(size.height)} px`;
      previewImg.hidden = false;
      empty.hidden = true;
    } else {
      previewImg.removeAttribute('src');
      previewImg.alt = '';
      previewImg.hidden = true;
      empty.hidden = false;
    }
  };

  const showError = (message: string | null) => {
    errorEl.textContent = message ?? '';
    errorEl.hidden = message === null;
    if (message !== null && !codePane.hidden) {
      code.setAttribute('aria-invalid', 'true');
      code.setAttribute('aria-describedby', errorEl.id);
    } else {
      code.removeAttribute('aria-invalid');
      code.removeAttribute('aria-describedby');
    }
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

  /** The output size for the current options, or an error message for the custom fields. */
  const outputSize = (own: Size): Size | string => {
    const choice = picked('size');
    if (choice !== 'custom') return scaleSize(own, Number(choice) || 1);
    const w = Number(widthIn.value);
    const h = Number(heightIn.value);
    const valid = (n: number) => Number.isInteger(n) && n >= 1;
    widthIn.setAttribute('aria-invalid', String(!valid(w)));
    heightIn.setAttribute('aria-invalid', String(!valid(h)));
    if (!valid(w) || !valid(h)) return 'Enter a width and a height in whole pixels, 1 or more.';
    return { width: w, height: h };
  };

  /** Put the current output size in the custom fields (when switching to Custom or loading a new SVG). */
  const fillCustom = (size: Size) => {
    widthIn.value = String(size.width);
    heightIn.value = String(size.height);
    widthIn.removeAttribute('aria-invalid');
    heightIn.removeAttribute('aria-invalid');
  };

  const fail = (message: string): never => {
    showError(message);
    setPreview(null);
    stats.textContent = 'Fix the problem above to get a PNG';
    if (announceNext) announce(message);
    announceNext = false;
    throw new Error(message);
  };

  const render = async (id: number): Promise<Blob | null> => {
    if (svgText.trim() === '') {
      base = null;
      showError(null);
      showNotices(fileNotice ? [fileNotice] : []);
      setPreview(null);
      stats.textContent = idleText;
      announceNext = false;
      return null;
    }

    const read = readSvgSize(svgText);
    const notes = fileNotice ? [fileNotice] : [];
    if (!read.ok) {
      base = null;
      showNotices(notes);
      return fail('This is not a valid SVG. Check that the code starts with <svg and that every tag is closed.');
    }
    const own = read.value;
    const changed = !base || base.width !== own.width || base.height !== own.height;
    base = own;
    if (own.source === 'fallback') notes.push(NOTICE_FALLBACK);
    if (hasExternalRefs(svgText)) notes.push(NOTICE_EXTERNAL);
    showNotices(notes);
    if (changed && picked('size') === 'custom') fillCustom(scaleSize(own, 1));

    const size = outputSize(own);
    if (typeof size === 'string') return fail(size);
    const tooBig = checkOutputSize(size.width, size.height);
    if (tooBig) return fail(tooBig);

    stats.textContent = `Converting to ${fmt(size.width)} × ${fmt(size.height)} px…`;
    const background = picked('background') === 'color' ? color.value : null;
    let blob: Blob;
    try {
      const canvas = await rasterizeSvg(svgText, { ...size, background });
      try {
        blob = await canvasToBlob(canvas, 'image/png');
      } finally {
        // Release the pixel buffer now; large canvases hold a lot of memory (Safari especially).
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch (err) {
      if (id !== run) return null;
      return fail(err instanceof Error ? err.message : String(err));
    }
    if (id !== run) return null; // a newer change superseded this render

    showError(null);
    setPreview(blob, size);
    const status = `PNG ${fmt(size.width)} × ${fmt(size.height)} px · ${formatBytes(blob.size)}`;
    stats.textContent = status;
    if (announceNext) announce(`${status}. Ready to download.`);
    announceNext = false;
    return blob;
  };

  const update = () => {
    clearTimeout(timer);
    timer = undefined;
    const id = ++run;
    current = render(id);
    current.catch(() => {}); // reported in the widget; Download reports it again on click
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(update, DEBOUNCE_MS);
  };

  const showSource = (source: 'file' | 'code') => {
    filePane.hidden = source !== 'file';
    codePane.hidden = source !== 'code';
    const radio = root.querySelector<HTMLInputElement>(`input[data-option="source"][value="${source}"]`);
    if (radio) radio.checked = true;
  };

  const loadFile = async (file: File) => {
    announceNext = true;
    if (!isSvgFile(file)) {
      showError(`"${file.name}" is not an SVG file. Choose a file that ends in .svg.`);
      announce(`"${file.name}" is not an SVG file.`);
      announceNext = false;
      return;
    }
    fileNotice = checkFileSize(file);
    let text: string;
    try {
      text = await file.text();
    } catch {
      showError(`"${file.name}" could not be read.`);
      return;
    }
    svgText = text;
    fileName = file.name;
    code.value = text;
    fileNameEl.textContent = file.name;
    fileNameEl.hidden = false;
    update();
  };

  root.addEventListener('tcw:files', (e) => {
    const file = (e as CustomEvent<File[]>).detail[0];
    if (file) void loadFile(file);
  });

  code.addEventListener('input', () => {
    svgText = code.value;
    fileNotice = null;
    if (svgText.trim() === '') {
      fileName = undefined;
      fileNameEl.hidden = true;
    }
    later();
  });
  code.addEventListener('paste', () => {
    announceNext = true;
  });

  // SVG markup pasted anywhere outside a text field switches to the code input.
  // (Pasted files go to the dropzone; Dropzone.astro handles those.)
  document.addEventListener('paste', (e) => {
    if (e.clipboardData?.files.length) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('textarea, input, [contenteditable]:not([contenteditable="false"])')) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!looksLikeSvg(text)) return;
    e.preventDefault();
    showSource('code');
    code.value = text;
    svgText = text;
    fileName = undefined;
    fileNotice = null;
    fileNameEl.hidden = true;
    announceNext = true;
    update();
  });

  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="source"]')) {
    radio.addEventListener('change', () => {
      showSource(radio.value === 'code' ? 'code' : 'file');
      showError(errorEl.hidden ? null : errorEl.textContent);
    });
  }

  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="size"]')) {
    radio.addEventListener('change', () => {
      const isCustom = radio.value === 'custom';
      custom.hidden = !isCustom;
      if (isCustom) fillCustom(base ? scaleSize(base, 1) : { width: FALLBACK_SIZE, height: FALLBACK_SIZE });
      announceNext = true;
      update();
    });
  }

  // Locked ratio: typing one side sets the other from the SVG's own size.
  const follow = (typed: HTMLInputElement, other: HTMLInputElement, fit: (own: Size, n: number) => Size) => {
    typed.addEventListener('input', () => {
      const n = Number(typed.value);
      if (base && Number.isInteger(n) && n >= 1) {
        const size = fit(base, n);
        other.value = String(typed === widthIn ? size.height : size.width);
      }
      later();
    });
  };
  follow(widthIn, heightIn, fitToWidth);
  follow(heightIn, widthIn, fitToHeight);

  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="background"]')) {
    radio.addEventListener('change', () => {
      announceNext = true;
      update();
    });
  }
  color.addEventListener('input', () => {
    const colorRadio = root.querySelector<HTMLInputElement>('input[data-option="background"][value="color"]');
    if (colorRadio) colorRadio.checked = true;
    later();
  });

  bindBlobDownload(root, {
    getBlob: () => {
      // Flush a pending debounced change so the file matches the latest input.
      if (timer !== undefined) update();
      return current;
    },
    filename: () => outputFilename(fileName, 'png'),
  });
}
