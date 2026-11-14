// Writes dist/_headers for Cloudflare Pages: the CSP (with the hash of every
// inline script the build emitted), the other security headers, and immutable
// caching for Astro's hashed assets.
// Usage: node scripts/write-headers.mjs   (runs after `astro build`)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Script types the browser executes, so CSP `script-src` governs them. */
const EXECUTABLE_TYPES = new Set(['', 'module', 'importmap', 'text/javascript', 'application/javascript']);

/**
 * The `sha256-…` source of every executable inline `<script>` in `htmls`,
 * de-duplicated, in first-seen order. External (`src`) scripts and data
 * blocks such as `application/ld+json` are skipped: CSP does not hash them.
 * @param {string[]} htmls
 * @returns {string[]}
 */
export function inlineScriptHashes(htmls) {
  const hashes = new Set();
  for (const html of htmls) {
    for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      if (/\ssrc\s*=/i.test(` ${attrs}`)) continue;
      const type = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attrs)?.[1]?.toLowerCase() ?? '';
      if (!EXECUTABLE_TYPES.has(type)) continue;
      hashes.add(`sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`);
    }
  }
  return [...hashes];
}

/**
 * The `_headers` file. Why each CSP source is there:
 * - script hashes: Astro's inline theme bootstrap and small inline modules;
 * - 'wasm-unsafe-eval': the jSquash WebP encoder (Safari fallback);
 * - static.cloudflareinsights.com / cloudflareinsights.com: the Web Analytics beacon and its reports;
 * - style 'unsafe-inline': server-rendered style attributes (box-shadow preview) and inlined stylesheets;
 * - img data:/blob:: previews and rasterizing SVGs through blob-URL images;
 * - worker-src blob:: libraries that start workers from blobs.
 * @param {string[]} inlineScriptHashes
 * @returns {string}
 */
export function buildHeaders(inlineScriptHashes) {
  const scriptSrc = ["'self'", ...inlineScriptHashes.map((h) => `'${h}'`), "'wasm-unsafe-eval'", 'https://static.cloudflareinsights.com'];
  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://cloudflareinsights.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return [
    '/*',
    `  Content-Security-Policy: ${csp}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '',
    '/_astro/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
}

/** Every .html file under `dir`. */
function htmlFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath, e.name));
}

/** True when this file is the script node was asked to run (drive-letter case varies on Windows). */
const isMain = () => {
  if (!process.argv[1]) return false;
  const norm = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p));
  return norm(fileURLToPath(import.meta.url)) === norm(process.argv[1]);
};

if (isMain()) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const files = htmlFiles(dist);
  if (files.length === 0) throw new Error('write-headers: no HTML in dist/ — run astro build first');
  const hashes = inlineScriptHashes(files.map((f) => readFileSync(f, 'utf8')));
  const out = buildHeaders(hashes);
  for (const line of out.split('\n')) {
    if (line.length > 2000) throw new Error(`write-headers: a _headers line is ${line.length} characters (Cloudflare's limit is 2,000)`);
  }
  writeFileSync(join(dist, '_headers'), out);
  console.log(`write-headers: dist/_headers with ${hashes.length} inline script hash(es) from ${files.length} pages`);
}
