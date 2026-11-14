import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const IN = '[data-field="input"]';
const OUT = '[data-field="output"]';
const FILE = '[data-field="file"]';
const ALERT = '[data-field="error"]';
const FIXTURE = fileURLToPath(new URL('../../fixtures/excel-export.csv', import.meta.url));

/** Click Download and return the suggested name and the file contents. */
async function download(page: Page, button: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: file.suggestedFilename(), body: readFileSync((await file.path())!, 'utf8') };
}

test.describe('data tools', () => {
  test('json to csv: converts, previews and downloads data.csv', async ({ page }) => {
    await page.goto('/json-to-csv/');
    await page.locator(IN).fill('[{"a":1}]');
    await expect(page.locator(OUT)).not.toHaveValue('');
    expect((await page.locator(OUT).inputValue()).replace(/\r\n/g, '\n')).toBe('a\n1');
    await expect(page.locator('[data-field="preview-table"] tbody tr')).toHaveCount(1);
    await expect(page.locator('[data-stats]')).toHaveText('1 row · 1 column');
    await expect(page.locator(ALERT)).toBeHidden();

    expect(await download(page, 'Download .csv')).toEqual({ name: 'data.csv', body: 'a\r\n1\r\n' });
  });

  test('json to csv: invalid JSON shows an error with the line, linked to the input', async ({ page }) => {
    await page.goto('/json-to-csv/');
    await page.locator(IN).fill('{bad');
    await expect(page.locator(ALERT)).toContainText('Line 1, column 2');
    await expect(page.locator(OUT)).toHaveValue('');
    await expect(page.locator('[data-field="preview"]')).toBeHidden();
    // Linked like every other widget's errors, and not an assertive alert that
    // interrupts a screen reader on every typing pause.
    await expect(page.locator(ALERT)).not.toHaveAttribute('role', 'alert');
    await expect(page.locator(IN)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(IN)).toHaveAttribute('aria-describedby', 'json-to-csv-error');
    await expect(page.locator('#json-to-csv-error')).toBeVisible();
    await expect(page.locator('#sr-live')).toHaveText('');

    // Fixing the input clears the error and the link.
    await page.locator(IN).fill('{"a": 1}');
    await expect(page.locator(ALERT)).toBeHidden();
    await expect(page.locator(IN)).not.toHaveAttribute('aria-invalid', /.*/);
    await expect(page.locator(IN)).not.toHaveAttribute('aria-describedby', /.*/);
  });

  test('json to csv: an error caused by a paste is announced politely', async ({ page }) => {
    await page.goto('/json-to-csv/');
    await page.evaluate(() => {
      const ta = document.querySelector<HTMLTextAreaElement>('[data-field="input"]')!;
      ta.dispatchEvent(new Event('paste', { bubbles: true }));
      ta.value = '{bad';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#sr-live')).toContainText('Line 1, column 2');
  });

  test('json to csv: Download right after typing saves the new output, not the old one', async ({ page }) => {
    await page.clock.install(); // the 250 ms debounce never fires on its own
    await page.goto('/json-to-csv/');
    await page.getByRole('button', { name: 'Load sample' }).click();
    await expect(page.locator('[data-stats]')).toHaveText('3 rows · 7 columns');
    await page.locator(IN).fill('[{"a":1}]');
    expect(await download(page, 'Download .csv')).toEqual({ name: 'data.csv', body: 'a\r\n1\r\n' });
  });

  test('a converter that cannot load (e.g. after a redeploy) asks for a reload', async ({ page }) => {
    await page.route(/\/_astro\/csv-to-json\.[\w-]+\.js$/, (route) => route.abort());
    await page.goto('/csv-to-json/');
    await page.locator(IN).fill('a,b\n1,2');
    await expect(page.locator(ALERT)).toHaveText('The converter could not be loaded. Reload the page and try again.');
  });

  test('json to csv: delimiter option and sample', async ({ page }) => {
    await page.goto('/json-to-csv/');
    await page.getByRole('button', { name: 'Load sample' }).click();
    await expect(page.locator('[data-field="preview-table"] tbody tr')).toHaveCount(3);
    await page.getByLabel('Semicolon (;)').check();
    await expect(page.locator(OUT)).toHaveValue(/^id;name;email;address\.city;address\.country;tags;active\n/);
    // Copy/Download use the engine's CSV, whose rows end with CRLF (a textarea shows them as LF).
    const { body } = await download(page, 'Download .csv');
    expect(body.split('\r\n')).toHaveLength(5);
    expect(body.endsWith('true\r\n')).toBe(true);
  });

  test('csv to json: an Excel export opened from disk', async ({ page }) => {
    await page.goto('/csv-to-json/');
    await page.locator(FILE).setInputFiles(FIXTURE);
    await expect(page.locator(OUT)).not.toHaveValue('');
    const data = JSON.parse(await page.locator(OUT).inputValue());
    expect(data).toEqual([
      { name: 'Ana', age: 30, note: 'line1\r\nline2' },
      { name: 'Bo', age: 'x', note: '' },
    ]);
    await expect(page.locator('[data-stats]')).toHaveText('Detected delimiter: semicolon · 2 records');
    // The download is named after the opened file.
    expect((await download(page, 'Download .json')).name).toBe('excel-export.json');
  });

  test('csv to json: a dropped file is loaded', async ({ page }) => {
    await page.goto('/csv-to-json/');
    const dataTransfer = await page.evaluateHandle(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['a,b\n1,2\n'], 'dropped.csv', { type: 'text/csv' }));
      return dt;
    });
    await page.locator('[data-field="drop-target"]').dispatchEvent('drop', { dataTransfer });
    await expect(page.locator(IN)).toHaveValue('a,b\n1,2\n');
    await expect(page.locator(OUT)).not.toHaveValue('');
    expect(JSON.parse(await page.locator(OUT).inputValue())).toEqual([{ a: 1, b: 2 }]);
  });

  test('csv to json: unsupported file type is explained', async ({ page }) => {
    await page.goto('/csv-to-json/');
    await page.locator(FILE).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([137, 80]) });
    await expect(page.locator(ALERT)).toContainText('"photo.png" is not a supported file');
    await expect(page.locator(FILE)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(FILE)).toHaveAttribute('aria-describedby', 'csv-to-json-error');
    await expect(page.locator('#sr-live')).toContainText('"photo.png" is not a supported file');
  });

  test('csv to json: options change the output', async ({ page }) => {
    await page.goto('/csv-to-json/');
    await page.locator(IN).fill('a,b\n1,true');
    await expect(page.locator(OUT)).not.toHaveValue('');
    await page.getByLabel('Minified').check();
    await expect(page.locator(OUT)).toHaveValue('[{"a":1,"b":true}]');
    await page.getByLabel('Detect numbers and true/false').uncheck();
    await expect(page.locator(OUT)).toHaveValue('[{"a":"1","b":"true"}]');
    await page.getByLabel('First row is the header').uncheck();
    await expect(page.locator(OUT)).toHaveValue('[["a","b"],["1","true"]]');
  });

  test('yaml to json: the sample converts with no alert', async ({ page }) => {
    await page.goto('/yaml-to-json/');
    await page.getByRole('button', { name: 'Load sample' }).click();
    await expect(page.locator(OUT)).not.toHaveValue('');
    await expect(page.locator(ALERT)).toBeHidden();
    const data = JSON.parse(await page.locator(OUT).inputValue());
    expect(data).toHaveLength(2);
    await expect(page.locator('[data-stats]')).toHaveText('2 documents → JSON array');

    await page.getByLabel('4 spaces').check();
    await expect(page.locator(OUT)).toHaveValue(/^\[\n {4}\{/);
  });

  test('yaml to json: a syntax error names the line', async ({ page }) => {
    await page.goto('/yaml-to-json/');
    await page.locator(IN).fill('a: 1\nb: 2\n  c: 3');
    await expect(page.locator(ALERT)).toContainText('Line 3');
    await page.locator(IN).fill('a: 1');
    await expect(page.locator('[data-stats]')).toHaveText('1 document → JSON');
    await expect(page.locator(OUT)).toHaveValue('{\n  "a": 1\n}');
  });

  test('Open file is keyboard-reachable', async ({ page }) => {
    await page.goto('/yaml-to-json/');
    await page.getByRole('button', { name: 'Load sample' }).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator(FILE)).toBeFocused();
    await expect(page.locator('.dc-file')).toHaveCSS('outline-style', 'solid');
  });
});
