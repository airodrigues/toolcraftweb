import { expect, test } from '@playwright/test';

const TOGGLE = '[data-theme-toggle]';
const THEME_COLOR = 'meta[name="theme-color"]';

test.describe('theme', () => {
  test('follows prefers-color-scheme: dark when nothing is stored', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('html[data-theme="dark"]')).toHaveCount(1);
    await context.close();
  });

  test('follows prefers-color-scheme: light when nothing is stored', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('html[data-theme="light"]')).toHaveCount(1);
    await context.close();
  });

  test('toggle flips the theme and the choice survives a reload', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await expect(page.locator(TOGGLE)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(THEME_COLOR)).toHaveAttribute('content', '#16140f');

    await page.locator(TOGGLE).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator(TOGGLE)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator(THEME_COLOR)).toHaveAttribute('content', '#f4efe6');
    expect(await page.evaluate(() => localStorage.getItem('tcw-theme'))).toBe('light');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('tcw-theme'))).toBe('light');
    await context.close();
  });

  test('the toggle is a named toggle button with exactly one theme-color meta', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', /true|false/);
    await expect(page.locator(THEME_COLOR)).toHaveCount(1);
  });

  test('a manual choice wins over an OS change even when localStorage throws', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    await page.addInitScript(() => {
      const fail = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
      Object.defineProperty(window, 'localStorage', { get: fail, configurable: true });
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Without a manual choice the page follows the OS live.
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.locator(TOGGLE).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await context.close();
  });

  test('body background matches the paper token in each theme', async ({ browser }) => {
    for (const [scheme, rgb] of [
      ['light', 'rgb(244, 239, 230)'],
      ['dark', 'rgb(22, 20, 15)'],
    ] as const) {
      const context = await browser.newContext({ colorScheme: scheme });
      const page = await context.newPage();
      await page.goto('/');
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bg, `${scheme} body background`).toBe(rgb);
      await context.close();
    }
  });

  test('no console errors on load', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
  });

  test('header exposes the logo, hub nav and toggle', async ({ page }) => {
    await page.goto('/');
    const header = page.locator('header');
    await expect(header.getByRole('link', { name: 'ToolCraftWeb' })).toHaveAttribute('href', '/');
    await expect(header.getByRole('link', { name: 'Image', exact: true })).toHaveAttribute('href', '/image-converters/');
    await expect(header.getByRole('link', { name: 'Text & Data' })).toHaveAttribute('href', '/text-data-tools/');
    await expect(header.getByRole('link', { name: 'CSS & Design' })).toHaveAttribute('href', '/css-design-tools/');
    await expect(page.locator(TOGGLE)).toBeVisible();
  });

  test('head has an absolute canonical and no third-party requests', async ({ page }) => {
    const foreign: string[] = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (!['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol.startsWith('http')) {
        foreign.push(req.url());
      }
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://toolcraftweb.com/');
    expect(foreign).toEqual([]);
  });
});
