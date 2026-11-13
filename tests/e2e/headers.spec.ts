// Runs only in the `headers` projects, against `wrangler pages dev dist`, so
// Cloudflare's own handling of dist/_headers is what the browser sees.
import { readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const dist = fileURLToPath(new URL('../../dist/', import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

/** Every page the build emitted, as a URL path (`/`, `/svg-to-png/`, …). */
const PAGES = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name === 'index.html')
  .map((e) => `/${e.parentPath.slice(dist.length).replace(/\\/g, '/')}/`.replace(/\/+/g, '/'))
  .sort();

const WASM = readdirSync(`${dist}_astro`).filter((f) => f.endsWith('.wasm'));

/**
 * Collect every CSP complaint on this page: console messages that mention the
 * policy, and `securitypolicyviolation` events (some violations only fire those).
 */
function watchCsp(page: Page) {
  const messages: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) messages.push(m.text());
  });
  page.on('pageerror', (e) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(e.message)) messages.push(e.message);
  });
  return {
    async violations() {
      const events = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
      return [...messages, ...events];
    },
  };
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__csp.push(`${e.violatedDirective} blocked ${e.blockedURI || '(inline)'} in ${e.sourceFile}:${e.lineNumber}`);
    });
  });
});

/** The decompressed content of every FlateDecode stream in a PDF. */
function pdfOperators(bytes: Buffer): string {
  const text = bytes.toString('latin1');
  const out: string[] = [];
  for (const m of text.matchAll(/stream\r?\n/g)) {
    const start = m.index! + m[0].length;
    try {
      out.push(inflateSync(bytes.subarray(start, text.indexOf('endstream', start))).toString('latin1'));
    } catch {
      // not a compressed stream
    }
  }
  return out.join('\n');
}

/** Make the canvas refuse WebP the way Safari does, so the jSquash WebAssembly encoder runs. */
async function actLikeSafari(page: Page) {
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, quality?: number) {
      return toBlob.call(this, cb, type === 'image/webp' ? 'image/png' : type, quality);
    };
  });
}

test.describe('response headers (Cloudflare Pages, local)', () => {
  test('every page carries the CSP and the security headers', async ({ request }) => {
    const res = await request.get('/');
    const h = res.headers();
    expect(h['content-security-policy']).toContain("default-src 'self'");
    expect(h['content-security-policy']).toMatch(/script-src 'self' 'sha256-[^']+'/);
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
  });

  test('hashed assets are immutable, and the WebP encoder is served as application/wasm', async ({ request }) => {
    expect(WASM.length).toBeGreaterThan(0);
    for (const file of WASM) {
      const res = await request.get(`/_astro/${file}`);
      expect(res.status(), file).toBe(200);
      expect(res.headers()['content-type'], file).toBe('application/wasm');
      expect(res.headers()['cache-control'], file).toBe('public, max-age=31536000, immutable');
    }
  });

  test('robots.txt allows everything and points at the sitemap', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const text = await res.text();
    expect(text).toMatch(/^User-agent: \*$/m);
    expect(text).toMatch(/^Allow: \/$/m);
    expect(text).toMatch(/^Sitemap: https:\/\/toolcraftweb\.com\/sitemap-index\.xml$/m);
  });
});

test.describe('the CSP blocks nothing the site uses', () => {
  test('every page loads without a CSP message', async ({ page }) => {
    expect(PAGES.length).toBeGreaterThanOrEqual(28); // 28 index.html pages; 404.html is visited below
    for (const path of [...PAGES, '/does-not-exist/']) {
      const csp = watchCsp(page);
      await page.goto(path);
      await page.waitForLoadState('load');
      expect(await csp.violations(), path).toEqual([]);
      page.removeAllListeners('console');
      page.removeAllListeners('pageerror');
    }
  });

  test('svg to png rasterizes through a blob: image', async ({ page }) => {
    const csp = watchCsp(page);
    await page.goto('/svg-to-png/');
    await page.locator('[data-widget="svg-to-png"] input[type="file"]').setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator('[data-widget="svg-to-png"] [data-stats]')).toHaveText(/^PNG 240 × 120 px · /);
    await expect(page.locator('[data-field="preview-img"]')).toBeVisible();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PNG' }).click()]);
    expect(readFileSync((await file.path())!).subarray(1, 4).toString()).toBe('PNG');
    expect(await csp.violations()).toEqual([]);
  });

  test('svg to ico and png to ico rasterize', async ({ page }) => {
    const csp = watchCsp(page);
    await page.goto('/svg-to-ico/');
    await page.locator('[data-widget="ico"] input[type="file"]').setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator('[data-widget="ico"] [data-stats]')).toHaveText(/^ICO · /);
    await page.goto('/png-to-ico/');
    await page.locator('[data-widget="ico"] input[type="file"]').setInputFiles(fixture('photo-64.png'));
    await expect(page.locator('[data-widget="ico"] [data-stats]')).toHaveText(/^ICO · /);
    expect(await csp.violations()).toEqual([]);
  });

  test('png to webp with the native encoder, and webp to png', async ({ page }) => {
    const csp = watchCsp(page);
    await page.goto('/png-to-webp/');
    await page.locator('[data-widget="png-to-webp"] input[type="file"]').setInputFiles(fixture('sample.png'));
    await expect(page.locator('[data-widget="png-to-webp"] [data-stats]')).toHaveText(/^1 file converted · /, { timeout: 20_000 });
    await page.goto('/webp-to-png/');
    await page.locator('[data-widget="webp-to-png"] input[type="file"]').setInputFiles(fixture('sample.webp'));
    await expect(page.locator('[data-widget="webp-to-png"] [data-stats]')).toHaveText(/^1 file converted · /, { timeout: 20_000 });
    expect(await csp.violations()).toEqual([]);
  });

  test('png to webp through the jSquash WebAssembly fallback', async ({ page }) => {
    await actLikeSafari(page);
    const wasm: string[] = [];
    page.on('response', (r) => {
      if (r.url().endsWith('.wasm')) wasm.push(`${r.status()} ${r.headers()['content-type']}`);
    });
    const csp = watchCsp(page);
    await page.goto('/png-to-webp/');
    await page.locator('[data-widget="png-to-webp"] input[type="file"]').setInputFiles(fixture('sample.png'));
    await expect(page.locator('[data-widget="png-to-webp"] [data-stats]')).toHaveText(/^1 file converted · /, { timeout: 30_000 });
    await expect(page.locator('[data-field="notices"]')).toContainText('The WebP encoder built into this tool (libwebp)');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download sample.webp' }).click()]);
    expect(readFileSync((await file.path())!).subarray(8, 12).toString()).toBe('WEBP');
    expect(wasm).toEqual(['200 application/wasm']);
    expect(await csp.violations()).toEqual([]);
  });

  test('csv to json loads papaparse; yaml to json loads js-yaml', async ({ page }) => {
    const csp = watchCsp(page);
    await page.goto('/csv-to-json/');
    await page.locator('[data-field="file"]').setInputFiles(fixture('excel-export.csv'));
    await expect(page.locator('[data-stats]')).toHaveText('Detected delimiter: semicolon · 2 records');
    await page.goto('/yaml-to-json/');
    await page.locator('[data-field="input"]').fill('a: 1\n');
    await expect(page.locator('[data-field="output"]')).not.toHaveValue('');
    await page.goto('/json-to-csv/');
    await page.locator('[data-field="input"]').fill('[{"a":1}]');
    await expect(page.locator('[data-stats]')).toHaveText('1 row · 1 column');
    expect(await csp.violations()).toEqual([]);
  });

  test('svg to pdf runs jsPDF and svg2pdf on an SVG with its own <style>', async ({ page }) => {
    const csp = watchCsp(page);
    await page.goto('/svg-to-pdf/');
    await page.getByRole('radio', { name: 'SVG code' }).check();
    await page
      .locator('[data-field="code"]')
      .fill(
        '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60"><style>.a{fill:#e4572e}</style><rect class="a" width="120" height="60"/></svg>',
      );
    await expect(page.locator('[data-widget="svg-to-pdf"] [data-stats]')).toHaveText(/^PDF · 90 × 45 pt · /);
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
    const pdf = readFileSync((await file.path())!);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    // The fill came from the SVG's <style>: #e4572e is drawn as 0.89 0.34 0.18.
    expect(pdfOperators(pdf)).toMatch(/^0\.89 0\.34 0\.18 rg$/m);
    expect(await csp.violations()).toEqual([]);
  });

  test('the box-shadow generator renders and updates its inline styles', async ({ page }) => {
    const csp = watchCsp(page);
    await page.goto('/box-shadow-generator/');
    const preview = page.locator('[data-widget="box-shadow"] [data-field="preview"]');
    // The server-rendered style attribute applies before any script runs…
    expect(await preview.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('-4px');
    await page.getByRole('button', { name: 'Workshop offset' }).click();
    await expect(page.locator('[data-field="css"]')).toHaveText('box-shadow: 4px 4px 0px 0px rgba(228, 87, 46, 1);');
    // …and so does the updated one.
    expect(await preview.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('rgb(228, 87, 46)');
    expect(await csp.violations()).toEqual([]);
  });
});
