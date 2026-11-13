/**
 * Makes an untrusted, parsed SVG safe to hand to svg2pdf.js (SVG to PDF).
 * svg2pdf fetches `<image>` hrefs itself (XMLHttpRequest), so every reference
 * outside the file is removed first: the PDF is made from the file alone and
 * nothing the user drops is ever requested. Scripts, event handlers and
 * javascript: URLs go too (svg2pdf turns `<a href>` into PDF links).
 * DOM only (DOMParser/XMLSerializer); unit-tested in jsdom.
 */
import { cssIsExternal, externalRefs, inspectSvg } from './svg-meta';

/** How deep SVGs embedded as data: images inside each other are cleaned; deeper ones are dropped. */
const MAX_NESTING = 4;

const JAVASCRIPT_URL = /^\s*javascript:/i;
const SVG_DATA_URL = /^\s*data:image\/svg\+xml(;[^,]*)?,/i;
const IMPORT_RULE = /@import[^;]*;?/gi;
/** A url(…) token whose target is not a data: URL or a #fragment. */
const NON_LOCAL_URL_TOKEN = /url\(\s*(["']?)\s*(?!data:|#)[^)]*?\1\s*\)/gi;

export type SanitizedSvg = {
  /** A cleaned clone of the root; the original is not modified. */
  svg: SVGSVGElement;
  /** How many external references were removed (0 when the SVG had none). */
  removed: number;
};

function cleanCss(css: string, isStyleElement: boolean): string | null {
  let out = isStyleElement ? css.replace(IMPORT_RULE, '') : css;
  out = out.replace(NON_LOCAL_URL_TOKEN, 'none');
  return cssIsExternal(out, 'any', isStyleElement) ? null : out;
}

/** The text of an SVG data: URL, or null when it cannot be decoded. */
function decodeSvgDataUrl(url: string): string | null {
  const m = SVG_DATA_URL.exec(url);
  if (!m) return null;
  const payload = url.trim().slice(m[0].trim().length);
  try {
    if (/;base64/i.test(m[1] ?? '')) {
      const bin = atob(payload.replace(/\s/g, ''));
      return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

function hrefAttrs(el: Element): Attr[] {
  return Array.from(el.attributes).filter((a) => a.localName === 'href');
}

function clean(svg: SVGSVGElement, depth: number): number {
  let removed = 0;

  for (const el of Array.from(svg.getElementsByTagName('*'))) {
    if (el.localName.toLowerCase() === 'script') el.remove();
  }

  for (const el of [svg, ...Array.from(svg.getElementsByTagName('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.localName) || JAVASCRIPT_URL.test(attr.value)) el.removeAttributeNode(attr);
    }
  }

  for (const ref of externalRefs(svg, 'any')) {
    if (ref.kind === 'href') {
      if (ref.attr.ownerElement) ref.element.removeAttributeNode(ref.attr);
    } else if (ref.kind === 'style') {
      const css = cleanCss(ref.element.textContent ?? '', true);
      if (css === null) ref.element.remove();
      else ref.element.textContent = css;
    } else if (ref.attr.ownerElement) {
      const css = cleanCss(ref.attr.value, false);
      if (css === null) ref.element.removeAttributeNode(ref.attr);
      else ref.attr.value = css;
    }
    removed++;
  }

  // An SVG embedded as a data: image is drawn by svg2pdf as vectors, so it is cleaned the same way.
  for (const image of Array.from(svg.getElementsByTagName('image'))) {
    for (const attr of hrefAttrs(image)) {
      if (!SVG_DATA_URL.test(attr.value)) continue;
      const text = depth < MAX_NESTING ? decodeSvgDataUrl(attr.value) : null;
      const inner = text === null ? null : inspectSvg(text);
      if (!inner || !inner.ok) {
        image.removeAttributeNode(attr);
        continue;
      }
      const nested = cleanClone(inner.value.root, depth + 1);
      removed += nested.removed;
      const xml = new XMLSerializer().serializeToString(nested.svg);
      attr.value = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    }
  }

  // svg2pdf throws on a <use> whose target is not in the file.
  for (const use of Array.from(svg.getElementsByTagName('use'))) {
    const target = hrefAttrs(use)[0]?.value.trim() ?? '';
    const id = target.startsWith('#') ? target.slice(1) : '';
    const found = id !== '' && Array.from(svg.getElementsByTagName('*')).some((el) => el.getAttribute('id') === id);
    if (!found) use.remove();
  }

  return removed;
}

function cleanClone(root: SVGSVGElement, depth: number): SanitizedSvg {
  const svg = root.cloneNode(true) as SVGSVGElement;
  return { svg, removed: clean(svg, depth) };
}

/** A cleaned clone of a parsed SVG, ready for svg2pdf (see the module comment). */
export function sanitizeForPdf(root: SVGSVGElement): SanitizedSvg {
  return cleanClone(root, 0);
}

/**
 * SVG features svg2pdf.js does not draw, named for a notice: filters (blur,
 * drop shadow…), masks, HTML inside `<foreignObject>` and text on a path.
 */
export function unsupportedFeatures(root: Element): string[] {
  const all = [root, ...Array.from(root.getElementsByTagName('*'))];
  const has = (name: string, attr?: string) =>
    all.some((el) => el.localName.toLowerCase() === name.toLowerCase() || (attr !== undefined && el.hasAttribute(attr)));
  const out: string[] = [];
  if (has('filter', 'filter')) out.push('filters');
  if (has('mask', 'mask')) out.push('masks');
  if (has('foreignObject')) out.push('HTML in <foreignObject>');
  if (has('textPath')) out.push('text on a path');
  return out;
}
