import { expect, test } from '@playwright/test';
import { clusters } from '../../src/data/clusters';

const SITE = 'https://toolcraftweb.com';
const EMAIL = 'hello@toolcraftweb.com';

test.describe('home', () => {
  test('lists all 20 tools as cards, grouped under the three clusters', async ({ page }) => {
    await page.goto('/');
    const cards = page.locator('main a.tool-card');
    await expect(cards).toHaveCount(20);
    const hrefs = await cards.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(new Set(hrefs).size).toBe(20);
    for (const c of clusters) {
      const section = page.locator(`section#${c.id}`);
      await expect(section.getByRole('heading', { level: 2 })).toContainText(c.name);
      await expect(section.locator(`a[href="/${c.id}/"]`).first()).toBeVisible();
    }
  });

  test('pitches privacy with the 0 bytes uploaded block', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main')).toContainText(/0\s*bytes/);
    await expect(page.locator('main')).toContainText('uploaded');
  });

  test('carries the WebSite + Organization JSON-LD and the home OG card', async ({ page }) => {
    await page.goto('/');
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual(['WebSite', 'Organization']);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${SITE}/og/home.png`);
  });
});

test.describe('og images', () => {
  for (const name of ['svg-to-png', 'home', ...clusters.map((c) => c.id)]) {
    test(`/og/${name}.png is a PNG`, async ({ request }) => {
      const res = await request.get(`/og/${name}.png`);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
      const body = await res.body();
      expect([...body.subarray(1, 4)].map((b) => String.fromCharCode(b)).join('')).toBe('PNG');
      expect(body.readUInt32BE(16)).toBe(1200);
      expect(body.readUInt32BE(20)).toBe(630);
    });
  }

  test('a hub points og:image at its own card', async ({ page }) => {
    await page.goto('/image-converters/');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${SITE}/og/image-converters.png`);
  });
});

test.describe('404', () => {
  test('an unknown URL returns 404 with a way back to the hubs', async ({ page }) => {
    const res = await page.goto('/does-not-exist/');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main a[href="/image-converters/"]')).toBeVisible();
    await expect(page.locator('main a[href="/text-data-tools/"]')).toBeVisible();
    await expect(page.locator('main a[href="/css-design-tools/"]')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  });
});

test.describe('legal pages', () => {
  test('/privacy/ names the contact address, local processing, analytics and the URL state', async ({ page }) => {
    await page.goto('/privacy/');
    const main = page.locator('main');
    await expect(main).toContainText(EMAIL);
    await expect(main.locator(`a[href="mailto:${EMAIL}"]`).first()).toBeVisible();
    await expect(main).toContainText('Cloudflare Web Analytics');
    await expect(main).toContainText(/cookies/i);
    await expect(main).toContainText(/account/i);
    await expect(main).toContainText('?base=');
    await expect(main.locator('time[datetime]').first()).toBeVisible();
  });

  test('/privacy/ says exactly what analytics receives: the address as opened, not later changes', async ({ page }) => {
    await page.goto('/privacy/');
    const main = page.locator('main');
    await expect(main).not.toContainText('nothing is sent when it does');
    await expect(main).toContainText('the page address you opened, including any settings in it');
    await expect(main).toContainText('Settings you change after the page has loaded are not counted as new page views');
    await expect(main).toContainText('can include the page address as it is at that moment');
    await expect(main).not.toContainText('loaded are not sent');
    await expect(main).toContainText(/Cloudflare says/);
    await expect(main.locator('time[datetime]').first()).toHaveAttribute('datetime', /^2026-11-1[3-9]/);
  });

  test('the test build has no analytics beacon (PUBLIC_CF_BEACON_TOKEN is unset)', async ({ page }) => {
    for (const path of ['/', '/privacy/', '/px-to-rem-converter/']) {
      await page.goto(path);
      await expect(page.locator('script[src*="cloudflareinsights"]'), path).toHaveCount(0);
      await expect(page.locator('script[data-cf-beacon]'), path).toHaveCount(0);
    }
  });

  test('/terms/ covers warranty, acceptable use and liability', async ({ page }) => {
    await page.goto('/terms/');
    const main = page.locator('main');
    await expect(main).toContainText(/as is/i);
    await expect(main).toContainText(/warrant/i);
    await expect(main).toContainText(/acceptable use/i);
    await expect(main).toContainText(/liabilit/i);
  });

  test('/contact/ offers a mailto link', async ({ page }) => {
    await page.goto('/contact/');
    await expect(page.locator(`main a[href="mailto:${EMAIL}"]`).first()).toBeVisible();
  });

  test('/about/ lists the bundled libraries and fonts with their licences', async ({ page }) => {
    await page.goto('/about/');
    const licenses = page.locator('#licenses');
    for (const name of ['Papa Parse', 'js-yaml', 'fflate', 'jSquash', 'libwebp', 'jsPDF', 'svg2pdf.js', 'Fraunces', 'IBM Plex Sans', 'JetBrains Mono']) {
      await expect(licenses, name).toContainText(name);
    }
    await expect(licenses).toContainText('Apache-2.0');
    await expect(licenses).toContainText('SIL Open Font License');
    await expect(licenses.locator('a[href="/third-party-licenses.txt"]')).toBeVisible();
  });

  test('/third-party-licenses.txt serves the full licence texts', async ({ request }) => {
    const res = await request.get('/third-party-licenses.txt');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/plain');
    const text = await res.text();
    expect(text).toContain('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION');
    expect(text).toContain('Copyright (c) 2010, Google Inc.');
    expect(text).toContain('SIL OPEN FONT LICENSE');
    expect(text).toContain('Permission is hereby granted, free of charge');
  });
});

test.describe('robots.txt', () => {
  test('allows every crawler and points at the sitemap index', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    expect((await res.text()).trim().split(/\r?\n/)).toEqual([
      'User-agent: *',
      'Allow: /',
      '',
      `Sitemap: ${SITE}/sitemap-index.xml`,
    ]);
  });
});
