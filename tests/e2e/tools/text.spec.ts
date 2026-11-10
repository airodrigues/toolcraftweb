import { expect, test } from '@playwright/test';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test.describe('text tools', () => {
  test('remove line breaks: space mode is the default', async ({ page }) => {
    await page.goto('/remove-line-breaks-online/');
    await expect(page.locator('input[name="tt-mode"][value="space"]')).toBeChecked();
    await page.locator('#tt-input').fill('a\nb');
    await expect(page.locator('#tt-output')).toHaveValue('a b');
    await expect(page.locator('[data-stats]')).toContainText('2 lines');

    await page.getByLabel('Keep paragraphs').check();
    await page.locator('#tt-input').fill('a\nb\n\nc\nd');
    await expect(page.locator('#tt-output')).toHaveValue('a b\n\nc d');
  });

  test('remove extra spaces collapses runs of spaces', async ({ page }) => {
    await page.goto('/remove-extra-spaces-from-text/');
    await page.locator('#tt-input').fill('a   b');
    await expect(page.locator('#tt-output')).toHaveValue('a b');
  });

  test('slugify turns a title into a slug', async ({ page }) => {
    await page.goto('/slugify-text-online/');
    await page.locator('#slug-input').fill('Hello World');
    await expect(page.locator('#slug-output')).toHaveValue('hello-world');

    await page.getByLabel('Underscore').check();
    await expect(page.locator('#slug-output')).toHaveValue('hello_world');

    await page.getByLabel('One per line').check();
    await page.locator('#slug-input').fill('A B\n\nC D');
    await expect(page.locator('#slug-output')).toHaveValue('a_b\nc_d');
  });

  test('uuid generator: Generate gives 10 v4 UUIDs', async ({ page }) => {
    await page.goto('/uuid-v4-generator/');
    await expect(page.locator('#uuid-output')).not.toHaveValue('');
    const first = await page.locator('#uuid-output').inputValue();

    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.locator('#uuid-output')).not.toHaveValue(first);
    const lines = (await page.locator('#uuid-output').inputValue()).split('\n');
    expect(lines).toHaveLength(10);
    for (const line of lines) expect(line).toMatch(V4);

    await page.getByLabel('Uppercase').check();
    await page.getByLabel('No hyphens').check();
    await page.getByLabel('Braces').check();
    const formatted = (await page.locator('#uuid-output').inputValue()).split('\n');
    expect(formatted).toHaveLength(10);
    for (const line of formatted) expect(line).toMatch(/^\{[0-9A-F]{32}\}$/);
    // Re-formatting keeps the same values.
    expect(formatted[0]!.slice(1, -1).toLowerCase()).toBe(lines[0]!.replace(/-/g, ''));
  });

  test('uuid count is clamped to 1000', async ({ page }) => {
    await page.goto('/uuid-v4-generator/');
    await page.locator('#uuid-count').fill('5000');
    await page.locator('#uuid-count').press('Enter');
    await expect(page.locator('#uuid-count')).toHaveValue('1000');
    expect((await page.locator('#uuid-output').inputValue()).split('\n')).toHaveLength(1000);
  });

  test('Copy shows the "Copied" toast', async ({ page }) => {
    await page.goto('/slugify-text-online/');
    await page.locator('#slug-input').fill('Hello World');
    await expect(page.locator('#slug-output')).toHaveValue('hello-world');
    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.locator('#toast')).toHaveText('Copied');
    await expect(page.locator('#toast')).toBeVisible();
  });

  test('Download saves uuids.txt', async ({ page }) => {
    await page.goto('/uuid-v4-generator/');
    await expect(page.locator('#uuid-output')).not.toHaveValue('');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download .txt' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('uuids.txt');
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
    await page.locator('#tt-input').focus();
    await page.keyboard.type('x');
    await page.keyboard.press('Enter');
    await page.keyboard.type('y');
    await expect(page.locator('#tt-output')).toHaveValue('x y');
    // Tab reaches the mode radios; arrow keys change the selection.
    await page.locator('input[name="tt-mode"][value="space"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('input[name="tt-mode"][value="keep-paragraphs"]')).toBeChecked();
  });
});
