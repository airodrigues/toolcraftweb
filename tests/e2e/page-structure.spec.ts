import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { clusters } from '../../src/data/clusters';

const SITE = 'https://toolcraftweb.com';

/**
 * Internal routes linked from the footer that do not exist yet. Task 14 adds
 * these pages and deletes this constant; every other internal link must be 200.
 */
export const PENDING_ROUTES = ['/about/', '/contact/', '/privacy/', '/terms/'] as const;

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

const TOOL_H2S = ['How to', 'Why use', 'Good to know', 'Frequently asked questions', 'Related tools'];

async function checkCommon(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), `${path} status`).toBe(200);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}${path}`);
  const description = await page.locator('meta[name="description"]').getAttribute('content');
  expect(description?.trim().length ?? 0, `${path} meta description`).toBeGreaterThan(0);

  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(blocks.length, `${path} JSON-LD`).toBeGreaterThan(0);
  for (const block of blocks) expect(() => JSON.parse(block)).not.toThrow();
}

for (const path of HUB_PATHS) {
  test(`hub ${path} has the page structure`, async ({ page }) => {
    await checkCommon(page, path);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual([
      'CollectionPage',
      'ItemList',
      'BreadcrumbList',
    ]);
    await expect(page.locator('nav[aria-label="Breadcrumb"]')).toBeVisible();
  });
}

for (const path of TOOL_PATHS) {
  test(`tool ${path} has the page structure`, async ({ page }) => {
    await checkCommon(page, path);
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
      expect(await widget.getAttribute('data-config')).not.toBeNull();
      const box = (await widget.boundingBox())!;
      // The widget's top edge, plus a usable strip of it, sits inside the first screen.
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + Math.min(box.height, 120)).toBeLessThanOrEqual(viewport.height);
    });
  }
}

test('every internal link on tool and hub pages returns 200', async ({ page, request }) => {
  test.setTimeout(120_000);
  const pending = new Set<string>(PENDING_ROUTES);
  const links = new Set<string>();
  for (const path of [...HUB_PATHS, ...TOOL_PATHS]) {
    await page.goto(path);
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    for (const href of hrefs) {
      if (href.startsWith('//')) continue;
      const clean = href.replace(/[?#].*$/, '');
      if (!pending.has(clean)) links.add(clean);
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
