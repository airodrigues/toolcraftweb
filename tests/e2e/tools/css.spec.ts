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

  test('the value field keeps the minus key on touch keyboards (negative values are allowed)', async ({ page }) => {
    for (const path of ['/px-to-rem-converter/', '/rem-to-px-converter/']) {
      await page.goto(path);
      // inputmode="decimal" gives iOS a keypad with no minus sign.
      await expect(page.locator(VALUE), path).not.toHaveAttribute('inputmode', /.*/);
      await page.locator(VALUE).fill('-8');
      await expect(page.locator(RESULT), path).toHaveText(path.startsWith('/px') ? '-0.5rem' : '-128px');
    }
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

test.describe('video bitrate calculator', () => {
  const RANGE = '[data-field="range"]';
  const DURATION = '[data-field="duration"]';
  const AUDIO = '[data-field="audio"]';
  const VIDEO = '[data-field="video"]';
  const SIZE = '[data-field="size"]';
  const STATS = '[data-panel="size"] [data-stats]';

  test('1080p, 30 fps, H.264 recommends 8–10 Mbps; other picks update it', async ({ page }) => {
    await page.goto('/video-bitrate-calculator/');
    await page.getByRole('radio', { name: '1080p' }).check();
    await page.getByRole('radio', { name: '30 fps' }).check();
    await page.getByRole('radio', { name: 'H.264' }).check();
    await expect(page.locator(RANGE)).toHaveText('8–10 Mbps');
    await expect(page.locator('[data-field="range-detail"]')).toHaveText(
      '8000–10000 kbps · about 61–76 MB per minute with 128 kbps audio',
    );
    await page.getByRole('radio', { name: '2160p' }).check();
    await page.getByRole('radio', { name: '60 fps' }).check();
    await page.getByRole('radio', { name: 'H.265 (HEVC)' }).check();
    await expect(page.locator(RANGE)).toHaveText('31.8–40.8 Mbps');
    await expect(page.locator('#sr-live')).toHaveText('Recommended: 31.8–40.8 Mbps, 31800 to 40800 kbps');
    await expect(page.locator(RANGE)).toHaveAttribute('aria-live', 'off');
  });

  test('the bar spans the range on the 0–70 Mbps scale', async ({ page }) => {
    await page.goto('/video-bitrate-calculator/');
    await page.getByRole('radio', { name: '2160p' }).check();
    await page.getByRole('radio', { name: '60 fps' }).check();
    // 53–68 Mbps on a 70 Mbps track. Polled: the bar animates to its new place.
    const span = async () => {
      const track = (await page.locator('.vb-track').boundingBox())!;
      const bar = (await page.locator('[data-field="bar"]').boundingBox())!;
      return [(bar.x - track.x) / track.width, bar.width / track.width];
    };
    await expect
      .poll(async () => (await span()).every((v, i) => Math.abs(v - [53 / 70, 15 / 70][i]!) < 0.02))
      .toBe(true);
  });

  test('tabs follow the ARIA pattern and arrow keys switch them', async ({ page }) => {
    await page.goto('/video-bitrate-calculator/');
    const rec = page.getByRole('tab', { name: 'Recommended bitrate' });
    const size = page.getByRole('tab', { name: 'File size ↔ bitrate' });
    await expect(rec).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Recommended bitrate' })).toBeVisible();
    await expect(page.locator(DURATION)).toBeHidden();
    await rec.focus();
    await page.keyboard.press('ArrowRight');
    await expect(size).toBeFocused();
    await expect(size).toHaveAttribute('aria-selected', 'true');
    await expect(rec).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('tabpanel', { name: 'File size ↔ bitrate' })).toBeVisible();
    await expect(page.locator(RANGE)).toBeHidden();
    await page.keyboard.press('Home');
    await expect(rec).toBeFocused();
    await expect(rec).toHaveAttribute('aria-selected', 'true');
  });

  test('bitrate 8000 for 00:01:00 is 60.96 MB', async ({ page }) => {
    await page.goto('/video-bitrate-calculator/');
    await page.getByRole('tab', { name: 'File size ↔ bitrate' }).click();
    await expect(page.locator(AUDIO)).toHaveValue('128');
    await page.locator(VIDEO).fill('8000');
    await page.locator(DURATION).fill('00:01:00');
    await expect(page.locator(SIZE)).toHaveValue('60.96');
    await expect(page.locator(STATS)).toHaveText('8000 kbps video + 128 kbps audio for 00:01:00 = 60.96 MB');
    await expect(page.locator('#sr-live')).toHaveText('8000 kbps video + 128 kbps audio for 00:01:00 = 60.96 MB');
  });

  test('a file size gives the video bitrate; the audio counts', async ({ page }) => {
    await page.goto('/video-bitrate-calculator/');
    await page.getByRole('tab', { name: 'File size ↔ bitrate' }).click();
    await page.locator(DURATION).fill('10:00');
    await page.locator(SIZE).fill('500');
    await expect(page.locator(VIDEO)).toHaveValue('6538');
    await expect(page.locator(STATS)).toHaveText('500 MB in 00:10:00 with 128 kbps audio = 6538 kbps video (6.5 Mbps)');
    await page.locator(AUDIO).fill('0');
    await expect(page.locator(VIDEO)).toHaveValue('6666');
  });

  test('a bad duration is flagged', async ({ page }) => {
    await page.goto('/video-bitrate-calculator/');
    await page.getByRole('tab', { name: 'File size ↔ bitrate' }).click();
    await page.locator(VIDEO).fill('8000');
    await page.locator(DURATION).fill('00:75:00');
    await expect(page.locator(STATS)).toHaveText('Minutes must be below 60 in hh:mm:ss');
    await expect(page.locator(DURATION)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(SIZE)).toHaveValue('');
  });
});

test.describe('box-shadow generator', () => {
  const PAGE = '/box-shadow-generator/';
  const CSS = '[data-field="css"]';
  const STATUS = '[data-field="status"]';
  const LAYER_RADIOS = '[data-field="layers"] input[type="radio"]';
  const SOFT = 'box-shadow: 0px 8px 24px -4px rgba(0, 0, 0, 0.12);';
  const OFFSET = 'box-shadow: 4px 4px 0px 0px rgba(228, 87, 46, 1);';

  test('starts on the Soft preset', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator(CSS)).toHaveText(SOFT);
    await expect(page.getByRole('button', { name: 'Soft' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(CSS)).toHaveAttribute('aria-live', 'off');
  });

  test('the Workshop offset preset, shared with ?s=, restores the same output', async ({ page }) => {
    await page.goto(PAGE);
    const preset = page.getByRole('button', { name: 'Workshop offset' });
    await preset.click();
    await expect(page.locator(CSS)).toContainText('box-shadow: 4px 4px 0px 0px');
    await expect(page.locator(CSS)).toHaveText(OFFSET);
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Soft' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/\?s=4\.4\.0\.0\.E4572E\.100\.0$/);
    const url = page.url();

    await page.goto(url);
    await expect(page.locator(CSS)).toHaveText(OFFSET);
    await expect(page.getByRole('button', { name: 'Workshop offset' })).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator(CSS)).toHaveText(OFFSET);
  });

  test('each slider has a labelled number input; they stay in step', async ({ page }) => {
    await page.goto(PAGE);
    // Signed fields keep the minus key on touch keyboards: no inputmode="numeric" there.
    for (const name of ['Horizontal offset (px)', 'Vertical offset (px)', 'Spread (px)']) {
      await expect(page.getByRole('spinbutton', { name }), name).not.toHaveAttribute('inputmode', /.*/);
    }
    await page.getByRole('spinbutton', { name: 'Horizontal offset (px)' }).fill('10');
    await expect(page.getByRole('slider', { name: 'Horizontal offset (px)' })).toHaveValue('10');
    await expect(page.locator(CSS)).toHaveText('box-shadow: 10px 8px 24px -4px rgba(0, 0, 0, 0.12);');

    await page.getByRole('slider', { name: 'Blur (px)' }).fill('40');
    await expect(page.getByRole('spinbutton', { name: 'Blur (px)' })).toHaveValue('40');
    await page.getByRole('spinbutton', { name: 'Spread (px)' }).fill('-10');
    await page.getByRole('spinbutton', { name: 'Vertical offset (px)' }).fill('-6');
    await page.getByRole('spinbutton', { name: 'Opacity (%)' }).fill('50');
    await page.getByRole('checkbox', { name: 'Inset (inner shadow)' }).check();
    await expect(page.locator(CSS)).toHaveText('box-shadow: inset 10px -6px 40px -10px rgba(0, 0, 0, 0.5);');
    await expect(page.getByRole('button', { name: 'Soft' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/\?s=10\.-6\.40\.-10\.000000\.50\.1$/);
    await expect(page.locator('#sr-live')).toHaveText('Layer 1: inset 10px -6px 40px -10px rgba(0, 0, 0, 0.5)');
  });

  test('an out-of-range number is flagged, then clamped when you leave the field', async ({ page }) => {
    await page.goto(PAGE);
    const blur = page.getByRole('spinbutton', { name: 'Blur (px)' });
    await blur.fill('500');
    await expect(blur).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(CSS)).toHaveText(SOFT);
    await blur.blur();
    await expect(blur).toHaveValue('200');
    await expect(blur).not.toHaveAttribute('aria-invalid');
    await expect(page.locator(CSS)).toHaveText('box-shadow: 0px 8px 200px -4px rgba(0, 0, 0, 0.12);');
  });

  test('the color picker sets the shadow color', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByLabel('Color', { exact: true }).fill('#336699');
    await expect(page.locator(CSS)).toHaveText('box-shadow: 0px 8px 24px -4px rgba(51, 102, 153, 0.12);');
  });

  test('layers can be added, reordered and removed from the keyboard', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Add layer' }).click();
    await expect(page.locator(LAYER_RADIOS)).toHaveCount(2);
    await expect(page.getByRole('radio', { name: /^Layer 2/ })).toBeChecked();
    await expect(page.locator(CSS)).toHaveText(
      'box-shadow: 0px 8px 24px -4px rgba(0, 0, 0, 0.12), 0px 4px 12px 0px rgba(0, 0, 0, 0.2);',
    );
    await expect(page.locator(STATUS)).toHaveText('2 layers · the first layer is drawn on top');
    // Items the client builds get the same styles as the server-rendered ones.
    const borders = await page
      .locator('.bs-layer-pick')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopStyle));
    expect(borders).toEqual(['solid', 'solid']);

    // Move layer 2 up with the keyboard; Move up is then disabled, so focus goes to the layer.
    const up = page.getByRole('button', { name: 'Move up' });
    await up.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(CSS)).toHaveText(
      'box-shadow: 0px 4px 12px 0px rgba(0, 0, 0, 0.2), 0px 8px 24px -4px rgba(0, 0, 0, 0.12);',
    );
    await expect(up).toBeDisabled();
    await expect(page.getByRole('radio', { name: /^Layer 1/ })).toBeChecked();
    await expect(page.getByRole('radio', { name: /^Layer 1/ })).toBeFocused();
    await expect(page.locator('#sr-live')).toHaveText('Moved to layer 1 of 2');

    // Move it back down: it is then last, so Move down is disabled and focus goes to the layer.
    await page.getByRole('button', { name: 'Move down' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('radio', { name: /^Layer 2/ })).toBeFocused();

    // Remove it: focus goes to the layer that takes its place.
    await page.getByRole('button', { name: 'Remove' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(LAYER_RADIOS)).toHaveCount(1);
    await expect(page.locator(CSS)).toHaveText(SOFT);
    await expect(page.getByRole('radio', { name: /^Layer 1/ })).toBeFocused();
    await expect(page.locator('#sr-live')).toHaveText('Layer removed · 1 layer');

    // Remove the last one: the output is none and focus goes to Add layer.
    await page.getByRole('button', { name: 'Remove' }).click();
    await expect(page.locator(CSS)).toHaveText('box-shadow: none;');
    await expect(page.getByRole('button', { name: 'Add layer' })).toBeFocused();
    await expect(page).toHaveURL(/\?s=none$/);
  });

  test('the preview surface switches between light and dark', async ({ page }) => {
    await page.goto(PAGE);
    const stage = page.locator('[data-field="stage"]');
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect(stage).toHaveAttribute('data-surface', 'dark');
    await page.getByRole('radio', { name: 'Light' }).check();
    await expect(stage).toHaveAttribute('data-surface', 'light');
    const shadow = await page.locator('[data-field="preview"]').evaluate((el) => getComputedStyle(el).boxShadow);
    expect(shadow).toContain('24px');
  });

  test('a malformed or hostile ?s= is ignored', async ({ page }) => {
    for (const s of [
      '%%%',
      '999.4.0.0.E4572E.100.0',
      '4.4.0.0.E4572E;background:url(x).100.0',
      '<img src=x onerror=alert(1)>',
    ]) {
      await page.goto(`${PAGE}?s=${encodeURIComponent(s)}`);
      await expect(page.locator(CSS), s).toHaveText(SOFT);
      await expect(page.locator(STATUS), s).toHaveText(
        'The shared link could not be read, so the default shadow is shown',
      );
      await expect(page.locator('.widget img')).toHaveCount(0);
    }
  });
});
