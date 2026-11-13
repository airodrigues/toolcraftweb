/**
 * Client controller for SvgToPdf.astro. The SVG is parsed once per change
 * (DOMParser: scripts never run, nothing is attached to the page), cleaned
 * of every reference outside the file and drawn into a vector PDF by jsPDF +
 * svg2pdf.js, which are imported on the first conversion. Nothing is
 * fetched or uploaded. Every change re-converts, so Download PDF always
 * saves what the status line describes, and any error clears it. Never
 * imports src/data (that would bundle Zod).
 */
import { formatBytes } from '../engines/image/bytes';
import { checkFileSize, outputFilename } from '../engines/image/filename';
import {
  type Orientation,
  type PageChoice,
  PT_PER_PX,
  checkPdfPage,
  pageSizePt,
  svgToPdf,
} from '../engines/image/pdf';
import { FALLBACK_SIZE, type SvgInspection, inspectSvg } from '../engines/image/svg-meta';
import { unsupportedFeatures } from '../engines/image/svg-sanitize';
import { isTextEntryTarget } from '../lib/client/paste';
import { announce, bindBlobDownload } from '../lib/client/ui';

const DEBOUNCE_MS = 300;

export const NOTICE_EXTERNAL =
  'This SVG refers to files outside itself: linked images, web fonts or stylesheets. The PDF is made from the SVG file alone, so linked images are left out, and those addresses are never fetched. Embed images as data: URLs before exporting.';

const fallbackPt = FALLBACK_SIZE * PT_PER_PX;
const FALLBACK_ADVICE = `With Fit to drawing the page is ${fallbackPt} × ${fallbackPt} pt; choose A4 or Letter to scale it to a page instead.`;

const PAGE_NAME: Record<PageChoice, string> = { fit: 'Fit to drawing', a4: 'A4', letter: 'Letter' };

const list = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** 595.28, 612, 180 (at most two decimals, no trailing zeros). */
const pt = (n: number) => String(Math.round(n * 100) / 100);

/** A file is taken as SVG by its extension or its MIME type. */
const isSvgFile = (file: File) => /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';

/** Pasted text that is SVG markup (possibly after an XML declaration, comment or doctype). */
const looksLikeSvg = (text: string) =>
  /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(text);

type ErrorInput = 'file' | 'code' | null;

export function mountSvgToPdf(root: HTMLElement): void {
  const q = <T extends Element = HTMLElement>(field: string) => root.querySelector<T>(`[data-field="${field}"]`)!;
  const filePane = q('file-pane');
  const codePane = q('code-pane');
  const fileInput = filePane.querySelector<HTMLInputElement>('input[type="file"]')!;
  const fileHint = fileInput.getAttribute('aria-describedby') ?? '';
  const fileNameEl = q('file-name');
  const code = q<HTMLTextAreaElement>('code');
  const errorEl = q('error');
  const notices = q<HTMLUListElement>('notices');
  const orientationSet = q<HTMLFieldSetElement>('orientation');
  const orientationHint = q('orientation-hint');
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const idleText = stats.textContent ?? '';

  /** The SVG being converted. */
  let svgText = '';
  /** The last file loaded; its name and notice apply only while the SVG is still its text. */
  let file: { name: string; text: string; notice: string | null } | null = null;
  const fromFile = () => file !== null && svgText === file.text;
  /** The parse of `svgText`, kept so option changes do not parse it again. */
  let parsed: { text: string; info: SvgInspection | null; unsupported: string[] } | null = null;
  /** The latest conversion; Download awaits it so it always saves what the status describes. */
  let current: Promise<Blob | null> = Promise.resolve(null);
  let run = 0;
  let announceNext = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const picked = (option: string) =>
    root.querySelector<HTMLInputElement>(`input[data-option="${option}"]:checked`)?.value ?? '';

  const showFileName = () => {
    const show = fromFile();
    fileNameEl.textContent = show ? file!.name : '';
    fileNameEl.hidden = !show;
  };

  /** Show or clear the error; `input` names the field it is about (aria-invalid + described by it). */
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

  /** Forget the result: nothing to download, idle status. Cancels any conversion in flight. */
  const clearOutput = () => {
    clearTimeout(timer);
    timer = undefined;
    run++;
    current = Promise.resolve(null);
    showNotices([]);
    stats.textContent = idleText;
  };

  const fail = (message: string, input: ErrorInput = null): never => {
    showError(message, input);
    stats.textContent = 'Fix the problem above to get a PDF';
    if (announceNext) announce(message);
    announceNext = false;
    throw new Error(message);
  };

  const parse = () => {
    if (parsed?.text !== svgText) {
      const read = inspectSvg(svgText, FALLBACK_ADVICE);
      parsed = read.ok
        ? { text: svgText, info: read.value, unsupported: unsupportedFeatures(read.value.root) }
        : { text: svgText, info: null, unsupported: [] };
    }
    return parsed;
  };

  const convert = async (id: number): Promise<Blob | null> => {
    const notes = fromFile() && file!.notice ? [file!.notice] : [];
    if (svgText.trim() === '') {
      showError(null);
      showNotices(notes);
      stats.textContent = idleText;
      announceNext = false;
      return null;
    }

    const { info, unsupported } = parse();
    if (!info) {
      showNotices(notes);
      return fail(
        'This is not a valid SVG. Check that the code starts with <svg and that every tag is closed.',
        fromFile() ? 'file' : 'code',
      );
    }
    if (info.fallback) notes.push(info.fallback);
    if (info.externalRefs.any) notes.push(NOTICE_EXTERNAL);
    if (unsupported.length > 0) {
      notes.push(
        `This SVG uses ${list(unsupported)}, which this converter cannot draw as vectors. They are left out of the PDF, so it can look different from the SVG.`,
      );
    }
    showNotices(notes);

    const page = (picked('page') || 'fit') as PageChoice;
    const orientation = (picked('orientation') || 'portrait') as Orientation;
    const size = pageSizePt(page, orientation, info.size);
    const tooBig = checkPdfPage(size);
    if (tooBig) return fail(tooBig);

    const describe =
      page === 'fit'
        ? `${pt(size.width)} × ${pt(size.height)} pt`
        : `${PAGE_NAME[page]} ${orientation} · ${pt(size.width)} × ${pt(size.height)} pt`;
    stats.textContent = `Converting to a ${describe} PDF…`;
    let blob: Blob;
    try {
      blob = await svgToPdf(info, { page, orientation });
    } catch (err) {
      if (id !== run) return null;
      return fail(err instanceof Error ? err.message : String(err));
    }
    if (id !== run) return null; // a newer change superseded this conversion

    showError(null);
    const status = `PDF · ${describe} · ${formatBytes(blob.size)}`;
    stats.textContent = status;
    if (announceNext) {
      const count = notes.length === 1 ? '1 notice' : `${notes.length} notices`;
      announce(
        notes.length > 0
          ? `${status}. Ready to download. ${count} above the options: ${notes.join(' ')}`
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
    current = convert(id);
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

  /** A file that cannot be used replaces the current SVG with nothing, so no stale PDF remains. */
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

  // Orientation applies to A4 and Letter only; Fit makes the page the drawing's shape.
  const syncOrientation = () => {
    const fit = picked('page') === 'fit';
    orientationSet.disabled = fit;
    orientationHint.hidden = !fit;
    if (fit) orientationSet.setAttribute('aria-describedby', orientationHint.id);
    else orientationSet.removeAttribute('aria-describedby');
  };
  syncOrientation();

  for (const radio of root.querySelectorAll<HTMLInputElement>('input[data-option="page"], input[data-option="orientation"]')) {
    radio.addEventListener('change', () => {
      syncOrientation();
      announceNext = true;
      update();
    });
  }

  bindBlobDownload(root, {
    getBlob: () => {
      // Flush a pending debounced change so the file matches the latest input.
      if (timer !== undefined) update();
      return current;
    },
    filename: () => outputFilename(fromFile() ? file!.name : undefined, 'pdf'),
  });
}
