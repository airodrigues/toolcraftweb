import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { clusters } from '../../src/data/clusters';

const SITE = 'https://toolcraftweb.com';

/**
 * Tool slugs, read from the catalog directory. `src/data/index.ts` relies on
 * Vite's import.meta.glob, which Playwright's loader does not provide; the
 * catalog guarantees each file name equals its slug.
 */
const TOOL_SLUGS = readdirSync(fileURLToPath(new URL('../../src/data/tools/', import.meta.url)))
  .filter((f) => f.endsWith('.ts'))
  .map((f) => f.slice(0, -3))
  .sort();

const HUB_PATHS = clusters.map((c) => `/${c.id}/`);
const TOOL_PATHS = TOOL_SLUGS.map((s) => `/${s}/`);
/** Home and the site pages (About, Contact, Privacy, Terms). */
const SITE_PATHS = ['/', '/about/', '/contact/', '/privacy/', '/terms/'];

const TOOL_H2S = ['How to', 'Why use', 'Good to know', 'Frequently asked questions', 'Related tools'];

async function checkCommon(page: Page, path: string) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  const response = await page.goto(path);
  expect(response?.status(), `${path} status`).toBe(200);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${path}`);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  expect(description?.trim().length ?? 0, `${path} meta description`).toBeGreaterThan(0);

  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(blocks.length, `${path} JSON-LD`).toBeGreaterThan(0);
  for (const block of blocks) expect(() => JSON.parse(block)).not.toThrow();

  const title = await page.title();
  expect(title.length, `${path} <title> "${title}"`).toBeGreaterThan(0);
  expect(title.length, `${path} <title> "${title}"`).toBeLessThanOrEqual(60);
  for (const property of ['og:type', 'og:title', 'og:description', 'og:url']) {
    const content = await page.locator(`meta[property="${property}"]`).getAttribute('content');
    expect(content?.trim().length ?? 0, `${path} ${property}`).toBeGreaterThan(0);
  }
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', `${SITE}${path}`);

  // Headings never skip a level (h1 → h2 → h3), and the first is the h1.
  const levels = await page
    .locator('h1, h2, h3, h4, h5, h6')
    .evaluateAll((hs) => hs.map((h) => Number(h.tagName.slice(1))));
  expect(levels[0], `${path} first heading`).toBe(1);
  for (let i = 1; i < levels.length; i++) {
    expect(levels[i]!, `${path} heading ${i} skips a level in ${JSON.stringify(levels)}`).toBeLessThanOrEqual(
      levels[i - 1]! + 1,
    );
  }

  await page.waitForLoadState('networkidle');
  expect(errors, `${path} console errors`).toEqual([]);
  return title;
}

/** At phone width nothing scrolls sideways: not the page, and no block unless it is keyboard-focusable. */
async function checkNoOverflow(page: Page, path: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  const width = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect(width.scroll, `${path} page width`).toBeLessThanOrEqual(width.viewport);
  const scrollers = await page.locator('pre').evaluateAll((pres) =>
    pres.map((pre) => ({
      text: pre.textContent!.slice(0, 40),
      overflows: pre.scrollWidth > pre.clientWidth,
      focusable: pre.tabIndex >= 0,
    })),
  );
  for (const s of scrollers) {
    expect(!s.overflows || s.focusable, `${path} <pre> "${s.text}" scrolls but is not focusable`).toBe(true);
  }
}

for (const path of SITE_PATHS) {
  test(`page ${path} has the page structure`, async ({ page }) => {
    await checkCommon(page, path);
    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage, `${path} og:image`).toBe(`${SITE}/og/home.png`);
    if (path !== '/') await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeVisible();
  });

  test(`page ${path} does not overflow at 390px`, async ({ page }) => {
    await checkNoOverflow(page, path);
  });
}

test('the 404 page does not overflow at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/does-not-exist/');
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(width.scroll).toBeLessThanOrEqual(width.viewport);
});

for (const path of HUB_PATHS) {
  test(`hub ${path} has the page structure`, async ({ page }) => {
    await checkCommon(page, path);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual([
      'CollectionPage',
      'ItemList',
      'BreadcrumbList',
      'Organization',
    ]);
    await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeVisible();
  });

  test(`hub ${path} does not overflow at 390px`, async ({ page }) => {
    await checkNoOverflow(page, path);
  });
}

for (const path of TOOL_PATHS) {
  test(`tool ${path} has the page structure`, async ({ page }) => {
    await checkCommon(page, path);
    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage, `${path} og:image`).toBe(`${SITE}/og${path.slice(0, -1)}.png`);
    const h2s = await page.locator('h2').allTextContents();
    for (const expected of TOOL_H2S) {
      expect(
        h2s.some((h) => h.includes(expected)),
        `${path} h2 "${expected}" in ${JSON.stringify(h2s)}`,
      ).toBe(true);
    }
    await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeVisible();
  });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    test(`tool ${path} widget is above the fold at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);
      const widget = page.locator('[data-widget]').first();
      await expect(widget).toBeVisible();
      const box = (await widget.boundingBox())!;
      // The widget's top edge, plus a usable strip of it, sits inside the first screen.
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + Math.min(box.height, 120)).toBeLessThanOrEqual(viewport.height);
    });
  }

  test(`tool ${path} does not overflow at 390px`, async ({ page }) => {
    await checkNoOverflow(page, path);
  });
}

test('the header marks the hub as the current page, or as the section of a tool page', async ({ page }) => {
  const hubLink = page.locator('header a[href="/text-data-tools/"]');
  await page.goto('/text-data-tools/');
  await expect(hubLink).toHaveAttribute('aria-current', 'page');
  await page.goto('/slugify-text-online/');
  await expect(hubLink).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('header a[aria-current="page"]')).toHaveCount(0);
});

test('every page has a unique <title>', async ({ page }) => {
  const seen = new Map<string, string>();
  for (const path of [...SITE_PATHS, ...HUB_PATHS, ...TOOL_PATHS]) {
    await page.goto(path);
    const title = await page.title();
    expect(seen.get(title), `${path} repeats the title of ${seen.get(title)}`).toBeUndefined();
    seen.set(title, path);
  }
});

test('the sitemap gives every tool and hub with tools a <lastmod>', async ({ request }) => {
  const xml = await (await request.get('/sitemap-0.xml')).text();
  const entries = new Map(
    [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map((m) => [m[1]!, m[2]]),
  );
  for (const path of TOOL_PATHS) {
    expect(entries.get(`${SITE}${path}`), `${path} lastmod`).toMatch(/^\d{4}-\d{2}-\d{2}/);
  }
  expect(entries.get(`${SITE}/text-data-tools/`), 'hub lastmod').toMatch(/^\d{4}-\d{2}-\d{2}/);
  expect(entries.get(`${SITE}/`), 'home lastmod').toMatch(/^\d{4}-\d{2}-\d{2}/);
});

test('every internal link on every page returns 200', async ({ page, request }) => {
  test.setTimeout(180_000);
  const links = new Set<string>();
  for (const path of [...SITE_PATHS, ...HUB_PATHS, ...TOOL_PATHS, '/does-not-exist/']) {
    await page.goto(path);
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    for (const href of hrefs) {
      if (href.startsWith('//')) continue;
      links.add(href.replace(/[?#].*$/, ''));
    }
  }
  expect(links.size).toBeGreaterThan(0);
  const broken: string[] = [];
  for (const href of links) {
    const res = await request.get(href, { maxRedirects: 0 });
    if (res.status() !== 200) broken.push(`${href} → ${res.status()}`);
  }
  expect(broken).toEqual([]);
});

/**
 * Spec §11: every page in both themes. The theme is forced through the stored
 * choice (localStorage['tcw-theme']), the way the toggle persists it. Each run
 * also proves the privacy rule: every request stays on the page's own origin.
 */
for (const theme of ['light', 'dark'] as const) {
  for (const path of [...SITE_PATHS, ...HUB_PATHS, ...TOOL_PATHS]) {
    test(`${path} in the ${theme} theme loads cleanly, shows its content and makes no third-party request`, async ({
      page,
      baseURL,
    }) => {
      const origin = new URL(baseURL!).origin;
      const errors: string[] = [];
      const foreign: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('request', (req) => {
        const url = new URL(req.url());
        if (url.protocol.startsWith('http') && url.origin !== origin) foreign.push(req.url());
      });
      await page.addInitScript((t) => {
        try {
          localStorage.setItem('tcw-theme', t);
        } catch {}
      }, theme);

      const response = await page.goto(path);
      expect(response?.status(), `${path} status`).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      if (TOOL_PATHS.includes(path)) await expect(page.locator('[data-widget]').first()).toBeVisible();
      else if (HUB_PATHS.includes(path)) await expect(page.locator('main a.tool-card').first()).toBeVisible();
      else await expect(page.locator('main h1')).toBeVisible();

      await page.waitForLoadState('networkidle');
      expect(errors, `${path} console errors (${theme})`).toEqual([]);
      expect(foreign, `${path} third-party requests (${theme})`).toEqual([]);
    });
  }
}

/**
 * Spec §13: a per-page bundle budget, checked in CI. Counts every script the
 * page loads on its own (no interaction), uncompressed. Today the heaviest
 * page loads about 22 KB; the lazy libraries (Papa Parse, js-yaml, jsPDF,
 * svg2pdf.js, the jSquash WebP encoder) are each far larger, so loading any of
 * them eagerly breaks the budget, and they are also named below.
 */
const SCRIPT_BUDGET_BYTES = 50 * 1024;
const LAZY_ONLY = /\/_astro\/(?:csv-to-json|yaml-to-json|json-to-csv|jspdf|svg2pdf|encode|webp_enc)[.\w-]*\.(?:js|wasm)$/;

test('every page stays within the script budget and loads no heavy library up front', async ({ page }) => {
  test.setTimeout(120_000);
  for (const path of ['/does-not-exist/', ...SITE_PATHS, ...HUB_PATHS, ...TOOL_PATHS]) {
    const scripts: { url: string; bytes: number }[] = [];
    const listener = async (res: import('@playwright/test').Response) => {
      if (res.request().resourceType() !== 'script') return;
      scripts.push({ url: res.url(), bytes: (await res.body().catch(() => Buffer.alloc(0))).length });
    };
    page.on('response', listener);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    page.off('response', listener);
    const total = scripts.reduce((sum, s) => sum + s.bytes, 0);
    expect(total, `${path} loads ${total} bytes of script: ${scripts.map((s) => s.url).join(', ')}`).toBeLessThanOrEqual(
      SCRIPT_BUDGET_BYTES,
    );
    expect(scripts.map((s) => s.url).filter((u) => LAZY_ONLY.test(u)), path).toEqual([]);
  }
});
