/**
 * Client controller for SvgToPng.astro. The SVG is drawn locally through a
 * Blob URL `<img>` onto a canvas and encoded as PNG; nothing is fetched or
 * uploaded. Every change re-renders, so the preview is exactly the file
 * Download PNG saves, and any error clears both. Never imports src/data
 * (that would bundle Zod).
 */
import { checkFileSize, outputFilename } from '../engines/image/filename';
import { canvasToBlob, rasterizeSvg } from '../engines/image/rasterize';
import {
  FALLBACK_SIZE,
  checkOutputSize,
  fallbackNotice,
  fitToHeight,
  fitToWidth,
  hasExternalRefs,
  readSvgSize,
  scaleSize,
  type Size,
  type SvgSize,
} from '../engines/image/svg-meta';
import { isTextEntryTarget } from '../lib/client/paste';
import { announce, bindBlobDownload } from '../lib/client/ui';

const DEBOUNCE_MS = 300;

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
const looksLikeSvg = (text: string) =>
  /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(text);

type ErrorInput = 'file' | 'code' | null;

export function mountSvgToPng(root: HTMLElement): void {
  const q = <T extends Element = HTMLElement>(field: string) => root.querySelector<T>(`[data-field="${field}"]`)!;
  const filePane = q('file-pane');
  const codePane = q('code-pane');
  const fileInput = filePane.querySelector<HTMLInputElement>('input[type="file"]')!;
  const fileHint = fileInput.getAttribute('aria-describedby') ?? '';
  const fileNameEl = q('file-name');
  const code = q<HTMLTextAreaElement>('code');
  const errorEl = q('error');
  const notices = q<HTMLUListElement>('notices');
  const custom = q('custom');
  const widthIn = q<HTMLInputElement>('width');
  const heightIn = q<HTMLInputElement>('height');
  const color = q<HTMLInputElement>('color');
  const preview = q('preview');
  const previewImg = q<HTMLImageElement>('preview-img');
  const empty = q('empty');
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const idleText = stats.textContent ?? '';

  /** The SVG being converted. */
  let svgText = '';
  /**
   * The last file loaded: its name, text and size warning. They apply only
   * while the SVG is still that file's text; pasted or edited code downloads
   * as image.png and carries no file notice.
   */
  let file: { name: string; text: string; notice: string | null } | null = null;
  const fromFile = () => file !== null && svgText === file.text;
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

  const showFileName = () => {
    const show = fromFile();
    fileNameEl.textContent = show ? file!.name : '';
    fileNameEl.hidden = !show;
  };

  /**
   * Show or clear the error. `input` names the field the error is about (the
   * file input or the code box), which then gets aria-invalid and points at
   * the message; errors about the size or the browser name no input.
   */
  const showError = (message: string | null, input: ErrorInput = null) => {
    errorEl.textContent = message ?? '';
    errorEl.hidden = message === null;
    const onFile = message !== null && input === 'file';
    const onCode = message !== null && input === 'code';
    if (onFile) fileInput.setAttribute('aria-invalid', 'true');
    else fileInput.removeAttribute('aria-invalid');
    fileInput.setAttribute('aria-describedby', onFile ? `${fileHint} ${errorEl.id}`.trim() : fileHint);
    if (onCode) {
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

  /** Forget the result: no preview, nothing to download, idle status. Cancels any render in flight. */
  const clearOutput = () => {
    clearTimeout(timer);
    timer = undefined;
    run++;
    base = null;
    current = Promise.resolve(null);
    setPreview(null);
    showNotices([]);
    stats.textContent = idleText;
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

  const fail = (message: string, input: ErrorInput = null): never => {
    showError(message, input);
    setPreview(null);
    stats.textContent = 'Fix the problem above to get a PNG';
    if (announceNext) announce(message);
    announceNext = false;
    throw new Error(message);
  };

  const render = async (id: number): Promise<Blob | null> => {
    const notes = fromFile() && file!.notice ? [file!.notice] : [];
    if (svgText.trim() === '') {
      base = null;
      showError(null);
      showNotices(notes);
      setPreview(null);
      stats.textContent = idleText;
      announceNext = false;
      return null;
    }

    const read = readSvgSize(svgText);
    if (!read.ok) {
      base = null;
      showNotices(notes);
      return fail(
        'This is not a valid SVG. Check that the code starts with <svg and that every tag is closed.',
        fromFile() ? 'file' : 'code',
      );
    }
    const own = read.value;
    const changed = !base || base.width !== own.width || base.height !== own.height;
    base = own;
    const fallback = fallbackNotice(svgText);
    if (fallback) notes.push(fallback);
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
        // Superseded by a newer change: skip the encode (large canvases are slow and costly).
        if (id !== run) return null;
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
    if (announceNext) {
      const count = notes.length === 1 ? '1 notice' : `${notes.length} notices`;
      announce(
        notes.length > 0
          ? `${status}. Ready to download. ${count} above the preview: ${notes.join(' ')}`
          : `${status}. Ready to download.`,
      );
    }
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

  /** A file that cannot be used replaces the current SVG with nothing, so no stale PNG remains. */
  const rejectFile = (message: string) => {
    if (fromFile()) code.value = '';
    svgText = '';
    file = null;
    showFileName();
    clearOutput();
    showError(message, 'file');
    announce(message);
    announceNext = false;
  };

  const loadFile = async (chosen: File) => {
    announceNext = true;
    if (!isSvgFile(chosen)) {
      return rejectFile(`"${chosen.name}" is not an SVG file. Choose a file that ends in .svg.`);
    }
    let text: string;
    try {
      text = await chosen.text();
    } catch {
      return rejectFile(`"${chosen.name}" could not be read.`);
    }
    file = { name: chosen.name, text, notice: checkFileSize(chosen) };
    svgText = text;
    code.value = text;
    showFileName();
    update();
  };

  root.addEventListener('tcw:files', (e) => {
    const chosen = (e as CustomEvent<File[]>).detail[0];
    if (chosen) void loadFile(chosen);
  });

  code.addEventListener('input', () => {
    svgText = code.value;
    showFileName();
    later();
  });
  code.addEventListener('paste', () => {
    announceNext = true;
  });

  // SVG markup pasted anywhere outside a text field switches to the code input.
  // (Pasted files go to the dropzone; Dropzone.astro handles those.)
  document.addEventListener('paste', (e) => {
    if (e.clipboardData?.files.length) return;
    // Leave pastes in text-entry fields (the code box included) alone; a paste
    // on the dropzone's file input or a radio takes no text, so it is ours.
    if (isTextEntryTarget(e.target)) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!looksLikeSvg(text)) return;
    e.preventDefault();
    showSource('code');
    code.value = text;
    svgText = text;
    showFileName();
    announceNext = true;
    update();
  });

  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="source"]')) {
    radio.addEventListener('change', () => showSource(radio.value === 'code' ? 'code' : 'file'));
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

  // Preview surface: display only; the PNG is the same on either.
  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="surface"]')) {
    radio.addEventListener('change', () => {
      preview.dataset.surface = radio.value === 'dark' ? 'dark' : 'light';
    });
  }

  bindBlobDownload(root, {
    getBlob: () => {
      // Flush a pending debounced change so the file matches the latest input.
      if (timer !== undefined) update();
      return current;
    },
    filename: () => outputFilename(fromFile() ? file!.name : undefined, 'png'),
  });
}
