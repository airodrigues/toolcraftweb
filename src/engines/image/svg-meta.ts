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

/** Browsers refuse canvases wider or taller than this (Chrome, Firefox and Safari all allow it). */
export const MAX_OUTPUT_SIDE = 16384;
/** A conservative total-area cap (8192 × 8192): larger canvases fail in some browsers, mostly on mobile. */
export const MAX_OUTPUT_PIXELS = 8192 * 8192;

export type Size = { width: number; height: number };
export type SvgSize = Size & { source: 'attributes' | 'viewBox' | 'fallback' };

const INVALID = 'Not a valid SVG file';

/**
 * Inline SVG copied out of an HTML page often has no `xmlns` (HTML does not
 * need it), but as a standalone file it is required: without it an `<img>`
 * draws nothing. Add it, and the xlink prefix when `xlink:` is used.
 */
function withNamespaces(text: string): string {
  const source = text.replace(/^﻿/, '');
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

/**
 * True when the SVG points at anything outside itself: href/xlink:href to
 * http(s): or a protocol-relative URL, an @import, or url(http…) in a style.
 * Browsers do not load those when an SVG is drawn as an image.
 */
export function hasExternalRefs(svgText: string): boolean {
  return (
    /\b(?:xlink:)?href\s*=\s*["']\s*(?:https?:|\/\/)/i.test(svgText) ||
    /@import\b/i.test(svgText) ||
    /url\(\s*["']?\s*(?:https?:|\/\/)/i.test(svgText)
  );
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

/** Why a canvas of this size cannot be drawn, or null when it can. */
export function checkOutputSize(width: number, height: number): string | null {
  const fmt = (n: number) => n.toLocaleString('en-US');
  if (!(width >= 1 && height >= 1)) return 'Width and height must be at least 1 px.';
  const size = `${fmt(width)} × ${fmt(height)} px`;
  if (width > MAX_OUTPUT_SIDE || height > MAX_OUTPUT_SIDE) {
    return `${size} is too large: browsers cannot draw an image wider or taller than ${fmt(MAX_OUTPUT_SIDE)} px. Choose a smaller scale or size.`;
  }
  if (width * height > MAX_OUTPUT_PIXELS) {
    const mp = Math.round(MAX_OUTPUT_PIXELS / 1e6);
    return `${size} is too large: this tool draws up to ${mp} megapixels (for example ${fmt(8192)} × ${fmt(8192)} px), the most browsers handle reliably. Choose a smaller scale or size.`;
  }
  return null;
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
