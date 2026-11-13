import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const VALUE = '[data-field="value"]';
const BASE = '[data-field="base"]';
const RESULT = '[data-field="result"]';
const FORMULA = '[data-field="formula"]';
const BATCH_IN = '[data-field="batch-input"]';
const BATCH_OUT = '[data-field="batch-output"]';
const SWAP = '[data-field="swap"]';
const RATIO_W = '[data-field="ratio-w"]';
const RATIO_H = '[data-field="ratio-h"]';
const WIDTH = '[data-field="width"]';
const HEIGHT = '[data-field="height"]';

/** Click Download and return the suggested name and the file contents. */
async function download(page: Page, button: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: file.suggestedFilename(), body: readFileSync((await file.path())!, 'utf8') };
}

test.describe('px / rem converters', () => {
  test('px to rem: 24px is 1.5rem at the default 16px root', async ({ page }) => {
    await page.goto('/px-to-rem-converter/');
    await expect(page.locator(BASE)).toHaveValue('16');
    await page.locator(VALUE).fill('24');
    await expect(page.locator(RESULT)).toHaveText('1.5rem');
    await expect(page.locator(FORMULA)).toHaveText('24px ÷ 16px = 1.5rem');
  });

  test('px to rem: ?base=10 sets the root font size', async ({ page }) => {
    await page.goto('/px-to-rem-converter/?base=10');
    await expect(page.locator(BASE)).toHaveValue('10');
    await page.locator(VALUE).fill('24');
    await expect(page.locator(RESULT)).toHaveText('2.4rem');
    await expect(page.locator(SWAP)).toHaveAttribute('href', '/rem-to-px-converter/?base=10');
  });

  test('px to rem: changing the root updates the address and the swap link', async ({ page }) => {
    await page.goto('/px-to-rem-converter/');
    await page.locator(VALUE).fill('24');
    await page.locator(BASE).fill('20');
    await expect(page.locator(RESULT)).toHaveText('1.2rem');
    await expect(page).toHaveURL(/\/px-to-rem-converter\/\?base=20$/);
    await expect(page.locator(SWAP)).toHaveAttribute('href', '/rem-to-px-converter/?base=20');

    await page.locator(BASE).fill('16');
    await expect(page).toHaveURL(/\/px-to-rem-converter\/$/);

    await page.locator(BASE).fill('0');
    await expect(page.locator(RESULT)).toHaveText('—');
    await expect(page.locator(BASE)).toHaveAttribute('aria-invalid', 'true');
  });

  test('px to rem: a rem value is flagged, not converted', async ({ page }) => {
    await page.goto('/px-to-rem-converter/');
    await page.locator(VALUE).fill('1.5rem');
    await expect(page.locator(RESULT)).toHaveText('—');
    await expect(page.locator(FORMULA)).toHaveText('Already in rem');
    await expect(page.locator(VALUE)).toHaveAttribute('aria-invalid', 'true');
  });

  test('px to rem: batch converts one value per line and downloads', async ({ page }) => {
    await page.goto('/px-to-rem-converter/');
    await page.locator(BATCH_IN).fill('12\n14px\n\nabc');
    await expect(page.locator(BATCH_OUT)).toHaveValue('0.75rem\n0.875rem\n/* abc: Not a number */');
    await expect(page.locator('[data-stats]')).toHaveText('2 values converted · 1 not converted');
    expect(await download(page, 'Download .txt')).toEqual({
      name: 'rem-values.txt',
      body: '0.75rem\n0.875rem\n/* abc: Not a number */\n',
    });
  });

  test('px to rem: results are announced once typing pauses', async ({ page }) => {
    await page.goto('/px-to-rem-converter/');
    const live = page.locator('#sr-live');
    await expect(page.locator(RESULT)).toHaveAttribute('aria-live', 'off');
    await page.locator(VALUE).fill('24');
    await expect(live).toHaveText('Result: 1.5rem');
    await page.locator(VALUE).fill('1.5rem');
    await expect(live).toHaveText('Already in rem');
    await page.locator(BATCH_IN).fill('12\n14px\nabc');
    await expect(live).toHaveText('Batch: 2 values converted · 1 not converted');
    await page.locator(VALUE).fill('32');
    await page.locator(BASE).fill('10');
    await expect(live).toHaveText('Result: 3.2rem. Batch: 2 values converted · 1 not converted');
  });

  test('rem to px: 1.5rem is 24px, and the swap link goes back', async ({ page }) => {
    await page.goto('/rem-to-px-converter/');
    await page.locator(VALUE).fill('1.5');
    await expect(page.locator(RESULT)).toHaveText('24px');
    await page.locator(SWAP).click();
    await expect(page).toHaveURL(/\/px-to-rem-converter\/$/);
  });
});

test.describe('aspect ratio calculators', () => {
  test('16:9: the ratio is prefilled and a width solves the height', async ({ page }) => {
    await page.goto('/aspect-ratio-calculator-16-9/');
    await expect(page.locator(RATIO_W)).toHaveValue('16');
    await expect(page.locator(RATIO_H)).toHaveValue('9');
    await page.locator(WIDTH).fill('1280');
    await expect(page.locator(HEIGHT)).toHaveValue('720');
    await expect(page.locator('[data-stats]')).toHaveText('1280 × 720 px · ratio 16:9');
    await expect(page).toHaveURL(/\?w=1280&h=720&ratio=16%3A9$/);
  });

  test('4:3: a height solves the width', async ({ page }) => {
    await page.goto('/aspect-ratio-calculator-4-3/');
    await expect(page.locator(RATIO_W)).toHaveValue('4');
    await expect(page.locator(RATIO_H)).toHaveValue('3');
    await page.locator(HEIGHT).fill('600');
    await expect(page.locator(WIDTH)).toHaveValue('800');
  });

  test('a rounded side is reported, and a ratio change keeps the side last typed', async ({ page }) => {
    await page.goto('/aspect-ratio-calculator/');
    await page.locator(WIDTH).fill('1000');
    await expect(page.locator(HEIGHT)).toHaveValue('563');
    await expect(page.locator('[data-stats]')).toHaveText('1000 × 563 px · ratio 16:9 · height rounded from 562.5');
    await page.locator(RATIO_W).fill('4');
    await page.locator(RATIO_H).fill('3');
    await expect(page.locator(WIDTH)).toHaveValue('1000');
    await expect(page.locator(HEIGHT)).toHaveValue('750');
  });

  test('find the ratio of a size, then use it', async ({ page }) => {
    await page.goto('/aspect-ratio-calculator/');
    await page.locator('[data-field="reduce-w"]').fill('1366');
    await page.locator('[data-field="reduce-h"]').fill('768');
    await expect(page.locator('[data-field="reduced"]')).toHaveText('1366 × 768 = 683:384 (1.7786:1) ≈ 16:9');
    await page.getByRole('button', { name: 'Use this ratio' }).click();
    await expect(page.locator(RATIO_W)).toHaveValue('683');
    await expect(page.locator(RATIO_H)).toHaveValue('384');
    await expect(page.locator(WIDTH)).toHaveValue('1366');
    await expect(page.locator(HEIGHT)).toHaveValue('768');
  });

  test('a shared link restores the ratio and size', async ({ page }) => {
    await page.goto('/aspect-ratio-calculator/?w=1080&h=1350&ratio=4:5');
    await expect(page.locator(RATIO_W)).toHaveValue('4');
    await expect(page.locator(RATIO_H)).toHaveValue('5');
    await expect(page.locator(WIDTH)).toHaveValue('1080');
    await expect(page.locator(HEIGHT)).toHaveValue('1350');
  });

  test('the preview box takes the ratio', async ({ page }) => {
    await page.goto('/aspect-ratio-calculator/');
    const box = page.locator('[data-field="preview"]');
    for (const [w, h] of [
      [16, 9],
      [9, 16],
      [4, 1],
    ] as const) {
      await page.locator(RATIO_W).fill(String(w));
      await page.locator(RATIO_H).fill(String(h));
      await expect(page.locator('[data-field="preview-label"]')).toHaveText(`${w}:${h}`);
      const b = (await box.boundingBox())!;
      expect(Math.abs(b.width / b.height - w / h), `${w}:${h}`).toBeLessThan(0.03);
    }
  });
});
