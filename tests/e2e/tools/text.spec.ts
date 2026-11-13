import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const IN = '[data-field="input"]';
const OUT = '[data-field="output"]';
const COUNT = '[data-field="count"]';
const MODE = (value: string) => `input[data-option="mode"][value="${value}"]`;

/** Click Download and return the suggested name and the file contents. */
async function download(page: Page, button: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: file.suggestedFilename(), body: readFileSync((await file.path())!, 'utf8') };
}

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test.describe('text tools', () => {
  test('remove line breaks: space mode is the default', async ({ page }) => {
    await page.goto('/remove-line-breaks-online/');
    await expect(page.locator(MODE('space'))).toBeChecked();
    await page.locator(IN).fill('a\nb');
    await expect(page.locator(OUT)).toHaveValue('a b');
    await expect(page.locator('[data-stats]')).toContainText('2 lines');

    await page.getByLabel('Keep paragraphs').check();
    await page.locator(IN).fill('a\nb\n\nc\nd');
    await expect(page.locator(OUT)).toHaveValue('a b\n\nc d');

    // Remove joins with nothing in between, eating the indentation around each break.
    await page.getByLabel('Remove', { exact: true }).check();
    await page.locator(IN).fill('    abc123\n    def456\n    ghi');
    await expect(page.locator(OUT)).toHaveValue('    abc123def456ghi');
  });

  test('Copy and Download right after typing use the new output, not the old one', async ({ page, context, browserName }) => {
    await page.clock.install(); // the 150 ms debounce never fires on its own
    await page.goto('/remove-line-breaks-online/');
    await page.locator(IN).fill('a\nb');
    expect((await download(page, 'Download .txt')).body).toBe('a b\n');

    await page.goto('/slugify-text-online/');
    await page.locator(IN).fill('Hello World');
    expect((await download(page, 'Download .txt')).body).toBe('hello-world\n');
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.locator(IN).fill('Second Try');
      await page.getByRole('button', { name: 'Copy' }).click();
      await expect(page.locator('#toast')).toHaveText('Copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('second-try');
    }
  });

  test('remove line breaks: download is named and ends with one newline', async ({ page }) => {
    await page.goto('/remove-line-breaks-online/');
    await page.locator(IN).fill('a\nb');
    await expect(page.locator(OUT)).toHaveValue('a b');
    expect(await download(page, 'Download .txt')).toEqual({ name: 'text-without-line-breaks.txt', body: 'a b\n' });
  });

  test('remove extra spaces collapses runs of spaces', async ({ page }) => {
    await page.goto('/remove-extra-spaces-from-text/');
    await page.locator(IN).fill('a   b');
    await expect(page.locator(OUT)).toHaveValue('a b');
  });

  test('remove extra spaces: each option can be switched off', async ({ page }) => {
    await page.goto('/remove-extra-spaces-from-text/');
    const input = '  Acme\u00A0Corp\u200B \t\tx  \n\n  y';
    await page.locator(IN).fill(input);
    await expect(page.locator(OUT)).toHaveValue('Acme Corp x\ny');

    await page.getByLabel('Remove empty lines').uncheck();
    await expect(page.locator(OUT)).toHaveValue('Acme Corp x\n\ny');
    await page.getByLabel('Trim lines').uncheck();
    await expect(page.locator(OUT)).toHaveValue(' Acme Corp x \n\n y');
    await page.getByLabel('Collapse spaces').uncheck();
    await expect(page.locator(OUT)).toHaveValue('  Acme Corp   x  \n\n  y');
    await page.getByLabel('Tabs to spaces').uncheck();
    await expect(page.locator(OUT)).toHaveValue('  Acme Corp \t\tx  \n\n  y');
    await page.getByLabel('Normalise special spaces').uncheck();
    await expect(page.locator(OUT)).toHaveValue(input);

    expect((await download(page, 'Download .txt')).name).toBe('text-without-extra-spaces.txt');
  });

  test('slugify turns a title into a slug', async ({ page }) => {
    await page.goto('/slugify-text-online/');
    await page.locator(IN).fill('Hello World');
    await expect(page.locator(OUT)).toHaveValue('hello-world');

    await page.getByLabel('Underscore').check();
    await expect(page.locator(OUT)).toHaveValue('hello_world');

    await page.getByLabel('One per line').check();
    // Blank lines stay blank so the output lines up with the input; only slugs are counted.
    await page.locator(IN).fill('A B\n\nC D');
    await expect(page.locator(OUT)).toHaveValue('a_b\n\nc_d');
    await expect(page.locator('[data-stats]')).toHaveText('2 slugs');
  });

  test('uuid generator: Generate gives 10 v4 UUIDs', async ({ page }) => {
    await page.goto('/uuid-v4-generator/');
    await expect(page.locator(OUT)).not.toHaveValue('');
    const first = await page.locator(OUT).inputValue();

    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.locator(OUT)).not.toHaveValue(first);
    const lines = (await page.locator(OUT).inputValue()).split('\n');
    expect(lines).toHaveLength(10);
    for (const line of lines) expect(line).toMatch(V4);

    await page.getByLabel('Uppercase').check();
    await page.getByLabel('No hyphens').check();
    await page.getByLabel('Braces').check();
    const formatted = (await page.locator(OUT).inputValue()).split('\n');
    expect(formatted).toHaveLength(10);
    for (const line of formatted) expect(line).toMatch(/^\{[0-9A-F]{32}\}$/);
    // Re-formatting keeps the same values.
    expect(formatted[0]!.slice(1, -1).toLowerCase()).toBe(lines[0]!.replace(/-/g, ''));
  });

  test('uuid count is clamped to 1000', async ({ page }) => {
    await page.goto('/uuid-v4-generator/');
    await page.locator(COUNT).fill('5000');
    await page.locator(COUNT).press('Enter');
    await expect(page.locator(COUNT)).toHaveValue('1000');
    expect((await page.locator(OUT).inputValue()).split('\n')).toHaveLength(1000);
  });

  test('Copy shows the "Copied" toast', async ({ page }) => {
    await page.goto('/slugify-text-online/');
    await page.locator(IN).fill('Hello World');
    await expect(page.locator(OUT)).toHaveValue('hello-world');
    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.locator('#toast')).toHaveText('Copied');
    await expect(page.locator('#toast')).toBeVisible();
  });

  test('Copy puts the output on the clipboard', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard-read permission is Chromium-only in Playwright');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/slugify-text-online/');
    await page.locator(IN).fill('Hello World');
    await expect(page.locator(OUT)).toHaveValue('hello-world');
    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.locator('#toast')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('hello-world');
  });

  test('Download saves uuids.txt, one per line', async ({ page }) => {
    await page.goto('/uuid-v4-generator/');
    await expect(page.locator(OUT)).not.toHaveValue('');
    const value = await page.locator(OUT).inputValue();
    expect(await download(page, 'Download .txt')).toEqual({ name: 'uuids.txt', body: `${value}\n` });
  });

  test('option rows: on mobile the label has its own row and chips align', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/remove-line-breaks-online/', '/remove-extra-spaces-from-text/', '/slugify-text-online/']) {
      await page.goto(path);
      for (const group of await page.locator('.widget-options').all()) {
        const label = (await group.locator('.widget-options-label').boundingBox())!;
        const chips = await group.locator('.opt').evaluateAll((els) =>
          els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.left, y: r.top })),
        );
        expect(chips.length, path).toBeGreaterThan(0);
        for (const chip of chips) {
          expect(chip.y, `${path} chip below its label`).toBeGreaterThanOrEqual(label.y + label.height);
          expect(chip.x, `${path} chip aligned with first chip`).toBeGreaterThanOrEqual(chips[0]!.x - 0.5);
        }
        // Wrapped chips start at the same left edge as the first chip.
        const rowStarts = chips.filter((c, i) => i === 0 || c.y > chips[i - 1]!.y + 1);
        for (const start of rowStarts) expect(Math.abs(start.x - chips[0]!.x), path).toBeLessThanOrEqual(0.5);
      }
    }
  });

  test('widgets are keyboard-operable', async ({ page }) => {
    await page.goto('/remove-line-breaks-online/');
    await page.locator(IN).focus();
    await page.keyboard.type('x');
    await page.keyboard.press('Enter');
    await page.keyboard.type('y');
    await expect(page.locator(OUT)).toHaveValue('x y');
    // Tab from the input reaches the checked mode radio; arrow keys change the selection.
    const radio = page.locator(MODE('space'));
    for (let i = 0; i < 5 && !(await radio.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(radio).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(MODE('keep-paragraphs'))).toBeChecked();
  });
});
