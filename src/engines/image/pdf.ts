/**
 * SVG → one-page vector PDF. Page geometry is pure and unit-tested;
 * `svgToPdf` runs in the browser and loads jsPDF and svg2pdf.js with dynamic
 * `import()` on the first conversion, so they never weigh on page load.
 */
import { type Size, type SvgInspection, inspectSvg } from './svg-meta';
import { sanitizeForPdf } from './svg-sanitize';

export type PageChoice = 'fit' | 'a4' | 'letter';
export type Orientation = 'portrait' | 'landscape';

/** ISO 216 A4 (210 × 297 mm) in PDF points. */
export const A4_PT: Size = { width: 595.28, height: 841.89 };
/** US Letter (8.5 × 11 in) in PDF points. */
export const LETTER_PT: Size = { width: 612, height: 792 };
/** CSS px to PDF points: 96 px and 72 pt are both one inch. */
export const PT_PER_PX = 0.75;
/** The margin around the drawing on A4 and Letter pages (half an inch). */
export const PAGE_MARGIN_PT = 36;
/** The largest page side Adobe Reader opens (200 in), the de facto PDF limit. */
export const MAX_PDF_PAGE_PT = 14400;

/**
 * The page size in points. Fit: the SVG's own size at 96 px per inch, in the
 * drawing's shape (orientation does not apply). A4 and Letter: portrait, or
 * with the sides swapped for landscape.
 */
export function pageSizePt(page: PageChoice, orientation: Orientation, svgPx: Size): Size {
  if (page === 'fit') return { width: svgPx.width * PT_PER_PX, height: svgPx.height * PT_PER_PX };
  const { width, height } = page === 'a4' ? A4_PT : LETTER_PT;
  return orientation === 'landscape' ? { width: height, height: width } : { width, height };
}

export type Box = Size & { x: number; y: number };

/** The drawing scaled to fit inside the margins, keeping its ratio, and centred on the page. */
export function placeOnPage(page: Size, drawing: Size, margin: number): Box {
  const scale = Math.min((page.width - 2 * margin) / drawing.width, (page.height - 2 * margin) / drawing.height);
  const width = drawing.width * scale;
  const height = drawing.height * scale;
  return { x: (page.width - width) / 2, y: (page.height - height) / 2, width, height };
}

/** Why a page of this size cannot be made, or null. */
export function checkPdfPage(page: Size): string | null {
  if (page.width <= MAX_PDF_PAGE_PT && page.height <= MAX_PDF_PAGE_PT) return null;
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
  return `A ${fmt(page.width)} × ${fmt(page.height)} pt page is too large: PDF readers open pages up to ${MAX_PDF_PAGE_PT.toLocaleString('en-US')} pt (200 inches) on a side. Choose A4 or Letter to scale the drawing to a page.`;
}

export type PdfOptions = {
  page: PageChoice;
  orientation: Orientation;
  /** Points around the drawing: 36 by default, 0 for Fit. */
  margin?: number;
};

/** The libraries, imported once and shared by every conversion. */
let libraries: Promise<[typeof import('jspdf'), typeof import('svg2pdf.js')]> | null = null;
const LOAD_FAILED = 'The PDF converter could not be loaded. Reload the page and try again.';
const loadLibraries = () => {
  libraries ??= Promise.all([import('jspdf'), import('svg2pdf.js')]).catch(() => {
    // Not cached, but a retry rarely helps: after a redeploy the old chunks are
    // gone and browsers cache a failed import(), so the message asks for a reload.
    libraries = null;
    throw new Error(LOAD_FAILED);
  });
  return libraries;
};

const usableViewBox = (value: string | null) => {
  const n = (value ?? '').trim().split(/[\s,]+/).map(Number);
  return n.length === 4 && n.every(Number.isFinite) && n[2]! > 0 && n[3]! > 0;
};

/**
 * A one-page vector PDF of the SVG: `svg` is SVG text, or an inspectSvg
 * result so the widget does not parse it again (its root is cloned, never
 * modified). Every reference outside the file is removed first
 * (svg-sanitize), so nothing is fetched.
 */
export async function svgToPdf(svg: string | SvgInspection, opts: PdfOptions): Promise<Blob> {
  let info: SvgInspection;
  if (typeof svg === 'string') {
    const read = inspectSvg(svg);
    if (!read.ok) throw new Error(read.error.message);
    info = read.value;
  } else {
    info = svg;
  }
  const own = info.size;

  const page = pageSizePt(opts.page, opts.orientation, own);
  const tooBig = checkPdfPage(page);
  if (tooBig) throw new Error(tooBig);
  const margin = opts.margin ?? (opts.page === 'fit' ? 0 : PAGE_MARGIN_PT);
  const box = placeOnPage(page, own, margin);

  const { svg: clean } = sanitizeForPdf(info.root);
  if (!usableViewBox(clean.getAttribute('viewBox'))) {
    // No usable viewBox: give it one from its own size, so it scales instead of being cropped.
    clean.setAttribute('viewBox', `0 0 ${own.width} ${own.height}`);
  }
  clean.setAttribute('width', String(box.width));
  clean.setAttribute('height', String(box.height));

  const [{ jsPDF }, { svg2pdf }] = await loadLibraries();
  const pdf = new jsPDF({
    unit: 'pt',
    format: [page.width, page.height],
    orientation: page.width > page.height ? 'landscape' : 'portrait',
    compress: true,
  });
  await svg2pdf(clean, pdf, {
    ...box,
    // Belt and braces: the sanitizer already removed every other URL.
    loadExternalStyleSheets: false,
    loadImages: /^\s*data:/i,
  });
  return pdf.output('blob');
}
