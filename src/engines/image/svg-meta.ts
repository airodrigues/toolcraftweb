/**
 * Reading and preparing SVG source for rasterizing. Uses DOMParser (browser
 * or jsdom) but nothing that draws, so it is unit-tested in jsdom.
 * Shared by svg-to-png, svg-to-ico and svg-to-pdf.
 */
import { fail, ok, type EngineResult } from '../result';

export const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** Size used when an SVG has no usable width/height and no viewBox (spec §7). */
export const FALLBACK_SIZE = 512;

// The canvas caps live in ./limits (shared with raster inputs); re-exported for SVG callers.
export { MAX_OUTPUT_PIXELS, MAX_OUTPUT_SIDE, checkOutputSize } from './limits';

export type Size = { width: number; height: number };
export type SvgSize = Size & { source: 'attributes' | 'viewBox' | 'fallback' };

const INVALID = 'Not a valid SVG file';

/**
 * Inline SVG copied out of an HTML page often has no `xmlns` (HTML does not
 * need it), but as a standalone file it is required: without it an `<img>`
 * draws nothing. Add it, and the xlink prefix when `xlink:` is used.
 */
function withNamespaces(text: string): string {
  const source = text.replace(/^\uFEFF/, '');
  const open = /<svg(?=[\s/>])[^>]*>/.exec(source);
  if (!open) return source;
  let tag = open[0];
  const add: string[] = [];
  if (!/\sxmlns\s*=/.test(tag)) add.push(`xmlns="${SVG_NS}"`);
  if (/\bxlink:/.test(source) && !/\sxmlns:xlink\s*=/.test(tag)) add.push(`xmlns:xlink="${XLINK_NS}"`);
  if (add.length === 0) return source;
  tag = `<svg ${add.join(' ')}${tag.slice(4)}`;
  return source.slice(0, open.index) + tag + source.slice(open.index + open[0].length);
}

/** Parse SVG text; null unless it is well-formed XML whose root is an SVG `<svg>`. */
function parseSvg(text: string): SVGSVGElement | null {
  if (!/<svg[\s/>]/.test(text)) return null;
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(withNamespaces(text), 'image/svg+xml');
  } catch {
    return null;
  }
  if (doc.getElementsByTagName('parsererror').length > 0) return null;
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== SVG_NS) return null;
  return root as unknown as SVGSVGElement;
}

/** A width/height attribute in px or without a unit; anything else (%, in, em…) is unusable. */
function lengthPx(value: string | null): number | null {
  if (value === null) return null;
  const m = /^\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*(px)?\s*$/i.exec(value);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function viewBoxSize(value: string | null): Size | null {
  if (value === null) return null;
  const parts = value.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [, , width, height] = parts as [number, number, number, number];
  return width > 0 && height > 0 ? { width, height } : null;
}

function sizeOf(root: Element): SvgSize {
  const w = lengthPx(root.getAttribute('width'));
  const h = lengthPx(root.getAttribute('height'));
  const vb = viewBoxSize(root.getAttribute('viewBox'));
  if (w !== null && h !== null) return { width: w, height: h, source: 'attributes' };
  if (vb && w !== null) return { width: w, height: (w * vb.height) / vb.width, source: 'attributes' };
  if (vb && h !== null) return { width: (h * vb.width) / vb.height, height: h, source: 'attributes' };
  if (vb) return { ...vb, source: 'viewBox' };
  return { width: FALLBACK_SIZE, height: FALLBACK_SIZE, source: 'fallback' };
}

/**
 * The SVG's own size: width/height attributes in px or unitless win, then the
 * viewBox, then 512 × 512 (`source` says which, so the UI can explain it).
 */
export function readSvgSize(svgText: string): EngineResult<SvgSize> {
  const root = parseSvg(svgText);
  return root ? ok(sizeOf(root)) : fail(INVALID);
}

/** A URL that leaves the file: http(s): or protocol-relative. */
const EXTERNAL_URL = /^\s*(?:https?:|\/\/)/i;
/** A reference that stays inside the file: a data: URL or a #fragment. */
const LOCAL_URL = /^\s*(?:data:|#)/i;
/** url(http…) or url(//…), as used in CSS and presentation attributes. */
const EXTERNAL_CSS_URL = /url\(["'\s]*(?:https?:|\/\/)/i;
/** url(…) to anything but a data: URL or a #fragment (a relative path included). */
const NON_LOCAL_CSS_URL = /url\(\s*["']?\s*(?!data:|#)[^\s"')]/i;
/** A CSS @import (inside a `<style>` element only; text content elsewhere is just text). */
const IMPORT = /@import(?![\w-])/i;
/** Elements whose href loads a resource (an `<a>` href is a link and loads nothing). */
const LOADING_HREF = new Set(['image', 'use', 'feimage', 'font-face-uri']);

/**
 * Which references count as external:
 * - `web`: a web address (http:, https: or //), what the PNG and ICO notices name;
 * - `any`: anything but a data: URL or a #fragment, so a relative path or a
 *   file: or blob: URL too. SVG to PDF removes all of these before converting.
 */
export type RefScope = 'web' | 'any';

/** One reference that would load something from outside the SVG. */
export type ExternalRef =
  | { kind: 'href'; element: Element; attr: Attr }
  | { kind: 'style'; element: Element }
  | { kind: 'css'; element: Element; attr: Attr };

const hrefIsExternal = (value: string, scope: RefScope) =>
  scope === 'web' ? EXTERNAL_URL.test(value) : value.trim() !== '' && !LOCAL_URL.test(value);

/** True when CSS text (a `<style>` or an attribute) loads something from outside in `scope`. */
export function cssIsExternal(css: string, scope: RefScope, isStyleElement: boolean): boolean {
  if (isStyleElement && IMPORT.test(css)) return true;
  return (scope === 'web' ? EXTERNAL_CSS_URL : NON_LOCAL_CSS_URL).test(css);
}

/**
 * Every reference in the SVG that would load something from outside it: an
 * `<image>`, `<use>`, `<feImage>` or `<font-face-uri>` href, an `@import` or
 * external `url()` in a `<style>`, or an external `url()` in a style or
 * presentation attribute. Hyperlinks, text content and `data-*` attributes
 * are ignored. The detection behind both hasExternalRefs and the PDF sanitizer.
 */
export function externalRefs(root: Element, scope: RefScope = 'web'): ExternalRef[] {
  const found: ExternalRef[] = [];
  for (const el of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    const name = el.localName.toLowerCase();
    if (name === 'style' && cssIsExternal(el.textContent ?? '', scope, true)) found.push({ kind: 'style', element: el });
    for (const attr of Array.from(el.attributes)) {
      if (attr.localName === 'href') {
        if (LOADING_HREF.has(name) && hrefIsExternal(attr.value, scope)) found.push({ kind: 'href', element: el, attr });
      } else if (!attr.name.startsWith('data-') && cssIsExternal(attr.value, scope, false)) {
        found.push({ kind: 'css', element: el, attr });
      }
    }
  }
  return found;
}

/**
 * True when the SVG would load something from a web address (see
 * externalRefs). Browsers do not load those when an SVG is drawn as an image.
 * Text that is not an SVG gives false (readSvgSize reports it).
 */
export function hasExternalRefs(svgText: string): boolean {
  const root = parseSvg(svgText);
  return root ? externalRefs(root).length > 0 : false;
}

const CUSTOM_ADVICE = 'Choose Custom to set another size.';

function fallbackNoticeOf(root: Element, advice: string): string | null {
  if (sizeOf(root).source !== 'fallback') return null;
  const drawn = `drawn at ${FALLBACK_SIZE} × ${FALLBACK_SIZE} px. ${advice}`;
  // A viewBox attribute that is present but unusable (e.g. "0 0 0 0") is named as such.
  const noViewBox = root.hasAttribute('viewBox') ? 'no usable viewBox' : 'no viewBox';
  const w = lengthPx(root.getAttribute('width'));
  const h = lengthPx(root.getAttribute('height'));
  if (w !== null || h !== null) {
    // The other side may be set in a unit the tool cannot convert, so say "only … in pixels".
    const side = w !== null ? 'width' : 'height';
    return `This SVG gives only its ${side} in pixels and has ${noViewBox}, so its proportions are unknown and it is ${drawn}`;
  }
  if (root.hasAttribute('width') || root.hasAttribute('height')) {
    return `This SVG gives its width and height in units this tool cannot convert to pixels (such as in, mm, em or %) and has ${noViewBox}, so it is ${drawn}`;
  }
  return root.hasAttribute('viewBox')
    ? `This SVG has no width or height and no usable viewBox, so it is ${drawn}`
    : `This SVG has no width, height or viewBox, so it is ${drawn}`;
}

/**
 * The notice for an SVG drawn at the 512 × 512 fallback size, naming why no
 * size could be read; null when the SVG has a usable size (or is invalid).
 */
export function fallbackNotice(svgText: string, advice = CUSTOM_ADVICE): string | null {
  const root = parseSvg(svgText);
  return root ? fallbackNoticeOf(root, advice) : null;
}

export type SvgInspection = {
  /** The parsed root, for callers that go on to convert it (never attach it to the page as-is). */
  root: SVGSVGElement;
  size: SvgSize;
  fallback: string | null;
  externalRefs: Record<RefScope, boolean>;
};

/** Everything a converter needs to know about an SVG, from a single parse. */
export function inspectSvg(svgText: string, fallbackAdvice = CUSTOM_ADVICE): EngineResult<SvgInspection> {
  const root = parseSvg(svgText);
  if (!root) return fail(INVALID);
  return ok({
    root,
    size: sizeOf(root),
    fallback: fallbackNoticeOf(root, fallbackAdvice),
    externalRefs: { web: externalRefs(root, 'web').length > 0, any: externalRefs(root, 'any').length > 0 },
  });
}

/** Scale a size and round to whole pixels (at least 1). */
export function scaleSize(size: Size, scale: number): Size {
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

/** The output size for a typed width, keeping the SVG's ratio. */
export function fitToWidth(size: Size, width: number): Size {
  return scaleSize(size, width / size.width);
}

/** The output size for a typed height, keeping the SVG's ratio. */
export function fitToHeight(size: Size, height: number): Size {
  return scaleSize(size, height / size.height);
}

/**
 * SVG text ready to draw at `size`: explicit width and height on the root
 * (Firefox draws nothing without them), a viewBox so the drawing scales
 * rather than being cropped, and the SVG namespace if it was missing.
 */
export function prepareSvg(svgText: string, size: Size): EngineResult<string> {
  const root = parseSvg(svgText);
  if (!root) return fail(INVALID);
  const own = sizeOf(root);
  if (viewBoxSize(root.getAttribute('viewBox')) === null) {
    root.setAttribute('viewBox', `0 0 ${own.width} ${own.height}`);
  }
  root.setAttribute('width', String(size.width));
  root.setAttribute('height', String(size.height));
  return ok(new XMLSerializer().serializeToString(root));
}
