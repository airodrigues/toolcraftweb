// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { inspectSvg } from '../../../../src/engines/image/svg-meta';
import { sanitizeForPdf, unsupportedFeatures } from '../../../../src/engines/image/svg-sanitize';

const svg = (body: string, attrs = 'viewBox="0 0 100 50"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${attrs}>${body}</svg>`;

function inspect(text: string) {
  const r = inspectSvg(text);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const clean = (body: string) => {
  const { root } = inspect(svg(body));
  const out = sanitizeForPdf(root);
  return { out, xml: new XMLSerializer().serializeToString(out.svg), original: root };
};

describe('inspectSvg (one parse for size, notices and refs)', () => {
  it('reports the size, the fallback notice and external refs in both scopes', () => {
    const v = inspect(svg('<image href="photo.png" width="10" height="10"/>'));
    expect(v.size).toEqual({ width: 100, height: 50, source: 'viewBox' });
    expect(v.fallback).toBeNull();
    expect(v.externalRefs.web).toBe(false); // a relative path is not a web address
    expect(v.externalRefs.any).toBe(true); // but it does point outside the file
  });

  it('a web address counts in both scopes; data: and #fragment refs count in neither', () => {
    const web = inspect(svg('<image href="https://example.com/x.png" width="1" height="1"/>'));
    expect(web.externalRefs).toEqual({ web: true, any: true });
    const local = inspect(
      svg('<defs><g id="a"/></defs><use href="#a"/><image href="data:image/png;base64,AAAA" width="1" height="1"/><rect fill="url(#g)"/>'),
    );
    expect(local.externalRefs).toEqual({ web: false, any: false });
  });

  it('fails on text that is not an SVG', () => {
    expect(inspectSvg('<html/>').ok).toBe(false);
  });

  it('the fallback notice takes the tool’s own advice', () => {
    const v = inspectSvg(svg('', ''), 'Choose A4 or Letter.');
    expect(v.ok && v.value.fallback).toMatch(/512 × 512 px\. Choose A4 or Letter\.$/);
  });
});

describe('sanitizeForPdf', () => {
  it('works on a clone: the parsed original is untouched', () => {
    const { original, out } = clean('<script>alert(1)</script>');
    expect(out.svg).not.toBe(original);
    expect(original.getElementsByTagName('script')).toHaveLength(1);
  });

  it('removes external image, use and feImage hrefs (http, https, //, relative, file, blob)', () => {
    const { xml, out } = clean(
      [
        '<image href="https://example.com/x.png" width="1" height="1"/>',
        '<image xlink:href="//cdn.example.com/y.png" width="1" height="1"/>',
        '<image href="photo.png" width="1" height="1"/>',
        '<image href="file:///C:/a.png" width="1" height="1"/>',
        '<image href="blob:https://x/1" width="1" height="1"/>',
        '<filter id="f"><feImage href="http://example.com/z.png"/></filter>',
      ].join(''),
    );
    expect(xml).not.toMatch(/example\.com|photo\.png|file:|blob:/);
    expect(out.removed).toBeGreaterThanOrEqual(6);
    expect(inspectSvg(xml).ok && inspect(xml).externalRefs.any).toBe(false);
  });

  it('keeps data: images and #fragment references', () => {
    const { xml, out } = clean(
      '<defs><circle id="c" r="5"/><linearGradient id="g"/></defs><use href="#c"/><use xlink:href="#c"/><rect fill="url(#g)" width="5" height="5"/><image href="data:image/png;base64,AAAA" width="1" height="1"/>',
    );
    expect(xml).toContain('href="#c"');
    expect(xml).toContain('xlink:href="#c"');
    expect(xml).toContain('url(#g)');
    expect(xml).toContain('data:image/png;base64,AAAA');
    expect(out.removed).toBe(0);
  });

  it('removes @import and external url() from styles, keeping the other rules', () => {
    const { xml } = clean(
      '<style>@import url(https://fonts.example.com/css); @font-face { font-family: X; src: url("//f.example.com/x.woff2"); } rect { fill: red; }</style><rect width="5" height="5" style="fill: url(https://example.com/p.svg#p)"/>',
    );
    expect(xml).not.toMatch(/@import|example\.com/);
    expect(xml).toContain('rect { fill: red; }');
  });

  it('removes a style it cannot clean completely', () => {
    const { out } = clean('<style>@import "https://x.example/a.css" ; rect{fill:red}</style>');
    expect(new XMLSerializer().serializeToString(out.svg)).not.toMatch(/@import|x\.example/);
  });

  it('strips scripts, event handlers and javascript: URLs; keeps web links', () => {
    const { xml } = clean(
      '<script>alert(1)</script><rect onclick="alert(2)" onload="x()" width="5" height="5"/><a href="javascript:alert(3)"><rect width="1" height="1"/></a><a href="https://example.org/"><rect width="1" height="1"/></a>',
    );
    expect(xml).not.toMatch(/script|onclick|onload|javascript:/i);
    expect(xml).toContain('href="https://example.org/"');
  });

  it('removes <use> elements whose target is missing (svg2pdf would throw)', () => {
    const { xml } = clean('<use href="#missing"/><use href="other.svg#a"/><g id="ok"/><use href="#ok"/>');
    expect(xml.match(/<use/g)).toHaveLength(1);
    expect(xml).toContain('href="#ok"');
  });

  it('cleans an SVG embedded as a data: image too', () => {
    const inner = svg('<image href="https://example.com/inner.png" width="1" height="1"/><script>x()</script>');
    const { xml } = clean(`<image href="data:image/svg+xml;base64,${btoa(inner)}" width="10" height="10"/>`);
    const href = /href="(data:image\/svg\+xml[^"]*)"/.exec(xml)![1]!;
    const decoded = decodeURIComponent(href.slice(href.indexOf(',') + 1));
    expect(decoded).toContain('<svg');
    expect(decoded).not.toMatch(/example\.com|script/);
  });
});

describe('unsupportedFeatures', () => {
  it('names filters, masks, foreignObject and text on a path', () => {
    const { root } = inspect(
      svg(
        '<filter id="f"/><mask id="m"/><rect filter="url(#f)" mask="url(#m)"/><foreignObject/><text><textPath href="#p">a</textPath></text>',
      ),
    );
    expect(unsupportedFeatures(root)).toEqual(['filters', 'masks', 'HTML in <foreignObject>', 'text on a path']);
  });

  it('is empty for plain shapes, text and gradients', () => {
    const { root } = inspect(svg('<linearGradient id="g"/><rect fill="url(#g)"/><text>Hi</text>'));
    expect(unsupportedFeatures(root)).toEqual([]);
  });
});
