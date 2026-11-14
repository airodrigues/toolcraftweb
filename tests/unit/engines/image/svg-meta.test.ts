// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  MAX_OUTPUT_PIXELS,
  MAX_OUTPUT_SIDE,
  checkOutputSize,
  fallbackNotice,
  fitToHeight,
  fitToWidth,
  hasExternalRefs,
  prepareSvg,
  readSvgSize,
  scaleSize,
} from '../../../../src/engines/image/svg-meta';

// jsdom replaces the global URL, so resolve the path with node:url.
const read = (name: string) =>
  readFileSync(fileURLToPath(new globalThis.URL(`../../../fixtures/${name}`, import.meta.url).href), 'utf8');

const svg = (attrs: string, body = '<rect width="10" height="10"/>') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

describe('readSvgSize', () => {
  it('uses the viewBox when the SVG has no width or height (Figma/Illustrator exports)', () => {
    expect(readSvgSize(read('logo-viewbox.svg'))).toEqual({
      ok: true,
      value: { width: 240, height: 120, source: 'viewBox' },
    });
  });

  it('prefers width and height attributes over the viewBox', () => {
    expect(readSvgSize(read('logo-sized.svg'))).toEqual({
      ok: true,
      value: { width: 64, height: 32, source: 'attributes' },
    });
  });

  it('accepts px units on the attributes', () => {
    expect(readSvgSize(svg('width="100px" height="50.5px"'))).toEqual({
      ok: true,
      value: { width: 100, height: 50.5, source: 'attributes' },
    });
  });

  it('falls through to the viewBox when the attributes use other units', () => {
    expect(readSvgSize(svg('width="2in" height="1in" viewBox="0 0 240 120"'))).toEqual({
      ok: true,
      value: { width: 240, height: 120, source: 'viewBox' },
    });
    expect(readSvgSize(svg('width="100%" height="100%" viewBox="0,0,30,20"'))).toEqual({
      ok: true,
      value: { width: 30, height: 20, source: 'viewBox' },
    });
  });

  it('derives the missing attribute from the viewBox ratio', () => {
    expect(readSvgSize(svg('width="480" viewBox="0 0 240 120"'))).toEqual({
      ok: true,
      value: { width: 480, height: 240, source: 'attributes' },
    });
  });

  it('falls back to 512 × 512 when there is no usable size', () => {
    expect(readSvgSize(read('no-size.svg'))).toEqual({
      ok: true,
      value: { width: 512, height: 512, source: 'fallback' },
    });
    expect(readSvgSize(svg('width="0" height="0" viewBox="0 0 0 0"'))).toEqual({
      ok: true,
      value: { width: 512, height: 512, source: 'fallback' },
    });
  });

  it('rejects text that is not an SVG', () => {
    expect(readSvgSize('<html>')).toEqual({ ok: false, error: { message: 'Not a valid SVG file' } });
    expect(readSvgSize('<html><body/></html>').ok).toBe(false);
    expect(readSvgSize('').ok).toBe(false);
    expect(readSvgSize('hello').ok).toBe(false);
  });

  it('reads an SVG with an XML declaration, a byte order mark or no xmlns', () => {
    expect(readSvgSize(`﻿<?xml version="1.0"?>\n${svg('width="8" height="4"')}`)).toMatchObject({
      ok: true,
      value: { width: 8, height: 4 },
    });
    expect(readSvgSize('<svg width="8" height="4"></svg>')).toMatchObject({ ok: true, value: { width: 8, height: 4 } });
  });
});

describe('hasExternalRefs', () => {
  it('flags an @import of a web font', () => {
    expect(hasExternalRefs(read('external-font.svg'))).toBe(true);
  });

  it('flags href and xlink:href to http(s) or protocol-relative URLs', () => {
    expect(hasExternalRefs(svg('', '<image href="https://example.com/a.png"/>'))).toBe(true);
    expect(hasExternalRefs(svg('', `<image xlink:href='http://example.com/a.png'/>`))).toBe(true);
    expect(hasExternalRefs(svg('', '<image href="//cdn.example.com/a.png"/>'))).toBe(true);
  });

  it('flags url(http…) in styles', () => {
    expect(hasExternalRefs(svg('', '<rect style="fill:url( \'https://example.com/p.svg#g\')"/>'))).toBe(true);
  });

  it('flags each kind of reference that loads a resource', () => {
    expect(hasExternalRefs(svg('', '<use href="https://example.com/sprite.svg#icon"/>'))).toBe(true);
    expect(hasExternalRefs(svg('', '<filter id="f"><feImage href="//cdn.example.com/a.png"/></filter>'))).toBe(true);
    expect(
      hasExternalRefs(
        svg('xmlns:xlink="http://www.w3.org/1999/xlink"', '<font-face><font-face-src><font-face-uri xlink:href="https://example.com/f.svg#f"/></font-face-src></font-face>'),
      ),
    ).toBe(true);
    expect(hasExternalRefs(svg('', '<rect fill="url(https://example.com/p.svg#g)"/>'))).toBe(true);
    expect(hasExternalRefs(svg('', '<style>@import "theme.css";</style>'))).toBe(true);
    expect(hasExternalRefs(svg('', '<style>@font-face { src: url(https://example.com/f.woff2) }</style>'))).toBe(true);
    expect(hasExternalRefs(svg('', '<style><![CDATA[ rect { fill: url("//example.com/p.svg#g") } ]]></style>'))).toBe(true);
  });

  it('ignores hyperlinks, text that mentions @import, and data-* attributes', () => {
    expect(hasExternalRefs(svg('', '<a href="https://example.com/"><rect width="5" height="5"/></a>'))).toBe(false);
    expect(hasExternalRefs(svg('xmlns:xlink="http://www.w3.org/1999/xlink"', '<a xlink:href="//example.com/"><text>Go</text></a>'))).toBe(false);
    expect(hasExternalRefs(svg('', '<text>Use @import url(https://example.com/x.css) in CSS</text>'))).toBe(false);
    expect(hasExternalRefs(svg('', '<rect data-href="https://example.com/" data-bg="url(https://example.com/a.png)"/>'))).toBe(false);
  });

  it('is false for text that is not an SVG', () => {
    expect(hasExternalRefs('<html><img src="https://example.com/a.png"></html>')).toBe(false);
  });

  it('ignores internal references and embedded data', () => {
    expect(hasExternalRefs(read('logo-viewbox.svg'))).toBe(false);
    expect(
      hasExternalRefs(
        svg(
          '',
          '<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/><image href="data:image/png;base64,AAAA"/>',
        ),
      ),
    ).toBe(false);
  });
});

describe('fallbackNotice', () => {
  it('is null when the SVG has a usable size', () => {
    expect(fallbackNotice(read('logo-viewbox.svg'))).toBeNull();
    expect(fallbackNotice(read('logo-sized.svg'))).toBeNull();
    expect(fallbackNotice('<html>')).toBeNull();
  });

  it('names the reason the 512 × 512 size is used', () => {
    expect(fallbackNotice(read('no-size.svg'))).toBe(
      'This SVG has no width, height or viewBox, so it is drawn at 512 × 512 px. Choose Custom to set another size.',
    );
    expect(fallbackNotice(svg('width="100"'))).toBe(
      'This SVG gives only its width in pixels and has no viewBox, so its proportions are unknown and it is drawn at 512 × 512 px. Choose Custom to set another size.',
    );
    expect(fallbackNotice(svg('height="40px"'))).toMatch(/^This SVG gives only its height in pixels and has no viewBox,/);
    expect(fallbackNotice(svg('width="2in" height="1in"'))).toBe(
      'This SVG gives its width and height in units this tool cannot convert to pixels (such as in, mm, em or %) and has no viewBox, so it is drawn at 512 × 512 px. Choose Custom to set another size.',
    );
    // The width is set, in a unit the tool cannot convert: the notice must not say there is no width.
    expect(fallbackNotice(svg('width="50%" height="20"'))).toMatch(/^This SVG gives only its height in pixels and/);
  });

  it('says "no usable viewBox" when a viewBox is present but unusable', () => {
    expect(fallbackNotice(svg('viewBox="0 0 0 0"'))).toBe(
      'This SVG has no width or height and no usable viewBox, so it is drawn at 512 × 512 px. Choose Custom to set another size.',
    );
    expect(fallbackNotice(svg('width="100" viewBox="0 0 0 0"'))).toMatch(
      /^This SVG gives only its width in pixels and has no usable viewBox,/,
    );
    expect(fallbackNotice(svg('width="2in" height="1in" viewBox="nonsense"'))).toMatch(
      /cannot convert to pixels \(such as in, mm, em or %\) and has no usable viewBox,/,
    );
  });
});

describe('scaleSize and the locked ratio', () => {
  it('multiplies and rounds to whole pixels, never below 1', () => {
    expect(scaleSize({ width: 240, height: 120 }, 2)).toEqual({ width: 480, height: 240 });
    expect(scaleSize({ width: 33.3, height: 10.5 }, 1)).toEqual({ width: 33, height: 11 });
    expect(scaleSize({ width: 0.2, height: 0.2 }, 1)).toEqual({ width: 1, height: 1 });
  });

  it('keeps the SVG ratio when one side is typed', () => {
    expect(fitToWidth({ width: 240, height: 120 }, 1000)).toEqual({ width: 1000, height: 500 });
    expect(fitToHeight({ width: 240, height: 120 }, 25)).toEqual({ width: 50, height: 25 });
    expect(fitToWidth({ width: 3, height: 1000 }, 1)).toEqual({ width: 1, height: 333 });
  });
});

describe('checkOutputSize', () => {
  it('accepts sizes browsers can draw', () => {
    expect(checkOutputSize(480, 240)).toBeNull();
    expect(checkOutputSize(8192, 8192)).toBeNull();
  });

  it('rejects a side or an area over the limit, naming the limit', () => {
    expect(MAX_OUTPUT_SIDE).toBe(16384);
    expect(MAX_OUTPUT_PIXELS).toBe(8192 * 8192);
    expect(checkOutputSize(16385, 10)).toMatch(/16,384 px/);
    expect(checkOutputSize(16384, 8192)).toMatch(/67 megapixels/);
    const side = Math.sqrt(MAX_OUTPUT_PIXELS).toLocaleString('en-US');
    expect(checkOutputSize(16384, 8192)).toContain(`${side} × ${side} px`);
    expect(checkOutputSize(0, 10)).not.toBeNull();
  });
});

describe('prepareSvg', () => {
  const parse = (text: string) => new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;

  it('writes the output width and height on the root (Firefox needs them)', () => {
    const r = prepareSvg(read('logo-viewbox.svg'), { width: 480, height: 240 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const root = parse(r.value);
    expect(root.getAttribute('width')).toBe('480');
    expect(root.getAttribute('height')).toBe('240');
    expect(root.getAttribute('viewBox')).toBe('0 0 240 120');
  });

  it('adds a viewBox from the original size so the drawing scales instead of being cropped', () => {
    const r = prepareSvg(svg('width="64" height="32"'), { width: 128, height: 64 });
    expect(r.ok && parse(r.value).getAttribute('viewBox')).toBe('0 0 64 32');
    const fallback = prepareSvg(read('no-size.svg'), { width: 1024, height: 1024 });
    expect(fallback.ok && parse(fallback.value).getAttribute('viewBox')).toBe('0 0 512 512');
  });

  it('adds the SVG namespace when it is missing (an <img> will not render the SVG without it)', () => {
    const r = prepareSvg('<svg width="8" height="4"><rect width="8" height="4"/></svg>', { width: 8, height: 4 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const root = parse(r.value);
    expect(root.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(root.firstElementChild?.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it('rejects text that is not an SVG', () => {
    expect(prepareSvg('<html>', { width: 1, height: 1 }).ok).toBe(false);
  });
});
