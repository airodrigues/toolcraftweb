import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildHeaders, inlineScriptHashes } from '../../scripts/write-headers.mjs';

const CSP =
  "Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-abc' 'wasm-unsafe-eval' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

const sha = (body: string) => `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`;

/** The lines of one `_headers` block (the path line, then its indented headers). */
function block(headers: string, path: string): string[] {
  const lines = headers.split('\n');
  const start = lines.indexOf(path);
  expect(start, `block ${path}`).toBeGreaterThanOrEqual(0);
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (!/^\s+\S/.test(line)) break;
    out.push(line.trim());
  }
  return out;
}

describe('buildHeaders', () => {
  const headers = buildHeaders(['sha256-abc']);

  it('sets the CSP and the security headers on every path', () => {
    const all = block(headers, '/*');
    expect(all).toContain(CSP);
    expect(all).toContain('X-Content-Type-Options: nosniff');
    expect(all).toContain('Referrer-Policy: strict-origin-when-cross-origin');
    expect(all).toContain('Permissions-Policy: camera=(), microphone=(), geolocation=()');
  });

  it('caches hashed assets for a year', () => {
    expect(block(headers, '/_astro/*')).toContain('Cache-Control: public, max-age=31536000, immutable');
  });

  it('lists several hashes in order, each quoted', () => {
    expect(buildHeaders(['sha256-a', 'sha256-b'])).toContain("script-src 'self' 'sha256-a' 'sha256-b' 'wasm-unsafe-eval'");
  });

  it('stays within the Cloudflare Pages limit of 2,000 characters per header line', () => {
    for (const line of headers.split('\n')) expect(line.length).toBeLessThanOrEqual(2000);
  });
});

describe('inlineScriptHashes', () => {
  const theme = "\n(function(){document.documentElement.dataset.theme='dark'})();\n";
  const mod = 'var e=`tcw-theme`;console.log(e)';
  const page = [
    '<html><head>',
    `<script>${theme}</script>`,
    '<script type="application/ld+json">{"@context":"https://schema.org"}</script>',
    '<script type="module" src="/_astro/a.js"></script>',
    '</head><body>',
    `<script type="module">${mod}</script>`,
    '</body></html>',
  ].join('');

  it('hashes classic and module inline scripts, skipping JSON-LD and external scripts', () => {
    expect(inlineScriptHashes([page])).toEqual([sha(theme), sha(mod)]);
  });

  it('de-duplicates the same script across pages', () => {
    expect(inlineScriptHashes([page, page])).toEqual([sha(theme), sha(mod)]);
  });

  it('hashes the UTF-8 bytes, so non-ASCII text matches what the browser computes', () => {
    const body = 'console.log("→ ç")';
    expect(inlineScriptHashes([`<script>${body}</script>`])).toEqual([sha(body)]);
  });

  it('counts text/javascript as executable, and other data types as not', () => {
    expect(
      inlineScriptHashes([
        '<script type="text/javascript">a()</script><script type="importmap">{}</script><script type="text/plain">x</script>',
      ]),
    ).toEqual([sha('a()'), sha('{}')]);
  });
});
