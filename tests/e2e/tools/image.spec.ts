import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';

const PAGE = '/svg-to-png/';
const fixture = (name: string) => fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url));
const FILE_INPUT = '[data-widget="svg-to-png"] input[type="file"]';
const STATS = '[data-widget="svg-to-png"] [data-stats]';
const NOTICES = '[data-field="notices"]';
const ERROR = '[data-field="error"]';
const CODE = '[data-field="code"]';

/** Click Download PNG; return the suggested name and the file bytes. */
async function downloadPng(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

/** PNG signature and the IHDR width/height (big-endian, bytes 16–23). */
function pngInfo(bytes: Buffer) {
  return {
    signature: [...bytes.subarray(0, 4)].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' '),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

/** RGBA of one pixel of a PNG (or of `mime`), decoded by the page's own browser. */
async function pixel(
  page: Page,
  bytes: Buffer | Uint8Array,
  x: number,
  y: number,
  mime = 'image/png',
): Promise<number[]> {
  return page.evaluate(
    async ({ b64, x, y, mime }) => {
      const blob = await (await fetch(`data:${mime};base64,${b64}`)).blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      return Array.from(ctx.getImageData(x, y, 1, 1).data);
    },
    { b64: Buffer.from(bytes).toString('base64'), x, y, mime },
  );
}

async function useCode(page: Page, text: string) {
  await page.getByRole('radio', { name: 'SVG code' }).check();
  await page.locator(CODE).fill(text);
}

test.describe('SVG to PNG', () => {
  test('uploads logo-viewbox.svg and downloads a 2× PNG named after it', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(STATS)).toHaveText(/^PNG 240 × 120 px · /);
    await page.getByRole('radio', { name: '2×' }).check();
    await expect(page.locator(STATS)).toHaveText(/^PNG 480 × 240 px · /);
    await expect(page.locator('[data-field="preview-img"]')).toBeVisible();

    const { name, bytes } = await downloadPng(page);
    expect(name).toBe('logo-viewbox.png');
    expect(pngInfo(bytes)).toEqual({ signature: '89 50 4E 47', width: 480, height: 240 });
    // The SVG is actually drawn: the dark rounded rect fills the centre, the corner stays transparent.
    expect(await pixel(page, bytes, 240, 230)).toEqual([0x1b, 0x1a, 0x17, 255]);
    expect((await pixel(page, bytes, 0, 0))[3]).toBe(0);
  });

  test('pasting code for no-size.svg shows the 512 × 512 notice; pasted code downloads as image.png', async ({
    page,
  }) => {
    await page.goto(PAGE);
    await useCode(page, readFileSync(fixture('no-size.svg'), 'utf8'));
    await expect(page.locator(NOTICES)).toContainText('512 × 512');
    await expect(page.locator(STATS)).toHaveText(/^PNG 512 × 512 px · /);
    const { name, bytes } = await downloadPng(page);
    expect(name).toBe('image.png');
    expect(pngInfo(bytes)).toMatchObject({ width: 512, height: 512 });
  });

  test('warns that external fonts will not load, without fetching them', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) {
        external.push(r.url());
      }
    });
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('external-font.svg'));
    await expect(page.locator(NOTICES)).toContainText('Browsers do not load those');
    await expect(page.locator(STATS)).toHaveText(/^PNG 200 × 60 px · /);
    expect(external).toEqual([]);
  });

  test('custom size keeps the ratio, and a solid background fills the PNG', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await page.getByRole('radio', { name: 'Custom' }).check();
    await expect(page.getByLabel('Width (px)')).toHaveValue('240');
    await page.getByLabel('Width (px)').fill('100');
    await expect(page.getByLabel('Height (px)')).toHaveValue('50');
    await page.getByRole('radio', { name: 'Color' }).check();
    await page.getByLabel('Background color').fill('#00ff00');
    await expect(page.locator(STATS)).toHaveText(/^PNG 100 × 50 px · /);
    const { bytes } = await downloadPng(page);
    expect(pngInfo(bytes)).toMatchObject({ width: 100, height: 50 });
    expect(await pixel(page, bytes, 0, 0)).toEqual([0, 255, 0, 255]);
  });

  test('a size beyond the browser limit shows an error instead of a blank PNG', async ({ page }) => {
    await page.goto(PAGE);
    await useCode(page, '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="4000"></svg>');
    await expect(page.locator(STATS)).toHaveText(/^PNG 4,000 × 4,000 px/);
    await page.getByRole('radio', { name: '8×' }).check();
    await expect(page.locator(ERROR)).toContainText('16,384 px');
    await expect(page.locator('[data-field="preview-img"]')).toBeHidden();
    await page.getByRole('button', { name: 'Download PNG' }).click();
    await expect(page.locator('#toast')).toContainText('Could not create the file');
  });

  test('invalid SVG code shows an error linked to the input', async ({ page }) => {
    await page.goto(PAGE);
    await useCode(page, '<html><body>nope</body></html>');
    await expect(page.locator(ERROR)).toContainText('not a valid SVG');
    await expect(page.locator(CODE)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(CODE)).toHaveAttribute('aria-describedby', 'svg-to-png-error');
  });

  test('a non-SVG file gets a clear message', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([1]) });
    await expect(page.locator(ERROR)).toHaveText('"photo.png" is not an SVG file. Choose a file that ends in .svg.');
  });

  test('the PNG result is announced', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('logo-sized.svg'));
    await expect(page.locator('#sr-live')).toHaveText(/^PNG 64 × 32 px · .*Ready to download\.$/);
  });
});

test.describe('SVG to PNG: state and accessibility', () => {
  test('a bad file after a good one clears the preview and the download', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(STATS)).toHaveText(/^PNG 240 × 120 px · /);
    await page.locator(FILE_INPUT).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([1]) });
    await expect(page.locator(ERROR)).toContainText('"photo.png" is not an SVG file');
    await expect(page.locator('[data-field="preview-img"]')).toBeHidden();
    await expect(page.locator('[data-field="file-name"]')).toBeHidden();
    await expect(page.locator(STATS)).toHaveText('Open or drop an SVG file, or paste SVG code');
    await page.getByRole('button', { name: 'Download PNG' }).click();
    await expect(page.locator('#toast')).toHaveText('Nothing to download yet');
  });

  test('code pasted or edited after a file was loaded downloads as image.png', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(STATS)).toHaveText(/^PNG 240 × 120 px · /);
    expect((await downloadPng(page)).name).toBe('logo-viewbox.png');
    await useCode(page, readFileSync(fixture('logo-sized.svg'), 'utf8'));
    await expect(page.locator(STATS)).toHaveText(/^PNG 64 × 32 px · /);
    expect((await downloadPng(page)).name).toBe('image.png');
  });

  test('the fallback notice names the real reason', async ({ page }) => {
    await page.goto(PAGE);
    await useCode(page, '<svg xmlns="http://www.w3.org/2000/svg" width="100"></svg>');
    await expect(page.locator(NOTICES)).toContainText('gives only its width in pixels and has no viewBox');
    await expect(page.locator(NOTICES)).not.toContainText('no width, height or viewBox');
  });

  test('notices are announced with the result', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles(fixture('external-font.svg'));
    await expect(page.locator('#sr-live')).toHaveText(/Ready to download\. 1 notice above the preview: This SVG refers to files/);
  });

  test('a file error is linked to the file input, not to the code box', async ({ page }) => {
    await page.goto(PAGE);
    await page.locator(FILE_INPUT).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([1]) });
    const input = page.locator(FILE_INPUT);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription(/is not an SVG file/);
    await page.getByRole('radio', { name: 'SVG code' }).check();
    await expect(page.locator(CODE)).not.toHaveAttribute('aria-invalid', 'true');
    // Loading a good file clears the error from the file input.
    await page.getByRole('radio', { name: 'SVG file' }).check();
    await input.setInputFiles(fixture('logo-sized.svg'));
    await expect(page.locator(STATS)).toHaveText(/^PNG 64 × 32 px · /);
    await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAccessibleDescription('One .svg file. To paste markup instead, choose SVG code above.');
  });

  test('the preview surface starts light in both themes and can be switched', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tcw-theme', 'dark'));
    await page.goto(PAGE);
    const preview = page.locator('[data-field="preview"]');
    await expect(preview).toHaveAttribute('data-surface', 'light');
    const light = await preview.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(light).toBe('rgb(255, 253, 248)');
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect(preview).toHaveAttribute('data-surface', 'dark');
  });
});

test.describe('Dropzone', () => {
  test('the file input is named by the label and described by the hint', async ({ page }) => {
    await page.goto(PAGE);
    const input = page.locator(FILE_INPUT);
    await expect(input).toHaveAccessibleName('Drop an SVG file here or click to choose one');
    await expect(input).toHaveAccessibleDescription('One .svg file. To paste markup instead, choose SVG code above.');
  });

  for (const key of ['Enter', ' '] as const) {
    test(`keyboard: ${key === ' ' ? 'Space' : key} on the focused dropzone opens the file chooser`, async ({ page }) => {
      // Listen before navigating: Playwright turns on file-chooser interception
      // asynchronously when the first listener is added, and a press made
      // before that lands would open no interceptable chooser.
      const opened = page.waitForEvent('filechooser');
      await page.goto(PAGE);
      await page.locator(FILE_INPUT).focus();
      await expect(page.locator(FILE_INPUT)).toBeFocused();
      await page.keyboard.press(key);
      const chooser = await opened;
      await chooser.setFiles(fixture('logo-sized.svg'));
      await expect(page.locator(STATS)).toHaveText(/^PNG 64 × 32 px · /);
    });
  }

  test('keyboard: Tab reaches the dropzone and shows a focus ring', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('radio', { name: 'SVG file' }).focus();
    await page.keyboard.press('Tab');
    await expect(page.locator(FILE_INPUT)).toBeFocused();
    const outline = await page
      .locator('[data-dropzone]')
      .evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).toBe('solid');
  });

  test('pasting a file anywhere on the page loads it', async ({ page }) => {
    await page.goto(PAGE);
    const svg = readFileSync(fixture('logo-sized.svg'), 'utf8');
    await page.evaluate((text) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], 'pasted.svg', { type: 'image/svg+xml' }));
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      document.body.dispatchEvent(event);
    }, svg);
    await expect(page.locator(STATS)).toHaveText(/^PNG 64 × 32 px · /);
    const { name } = await downloadPng(page);
    expect(name).toBe('pasted.png');
  });

  test('pasting SVG markup outside a text field switches to the code input', async ({ page }) => {
    await page.goto(PAGE);
    const svg = readFileSync(fixture('logo-viewbox.svg'), 'utf8');
    await page.evaluate((text) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      document.body.dispatchEvent(event);
    }, svg);
    await expect(page.getByRole('radio', { name: 'SVG code' })).toBeChecked();
    await expect(page.locator(CODE)).toHaveValue(svg);
    await expect(page.locator(STATS)).toHaveText(/^PNG 240 × 120 px · /);
  });

  for (const [where, focus] of [
    ['the dropzone', (page: Page) => page.locator(FILE_INPUT).focus()],
    ['a size radio', (page: Page) => page.getByRole('radio', { name: '2×' }).focus()],
  ] as const) {
    test(`pasting SVG markup with focus on ${where} switches to the code input`, async ({ page }) => {
      await page.goto(PAGE);
      await focus(page);
      const svg = readFileSync(fixture('logo-viewbox.svg'), 'utf8');
      // A real paste fires on the focused element and bubbles up.
      await page.evaluate((text) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const event = new Event('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', { value: dt });
        (document.activeElement ?? document.body).dispatchEvent(event);
      }, svg);
      await expect(page.getByRole('radio', { name: 'SVG code' })).toBeChecked();
      await expect(page.locator(STATS)).toHaveText(/^PNG 240 × 120 px · /);
    });
  }

  test('pasting a file with focus on a radio loads it', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('radio', { name: '2×' }).focus();
    const svg = readFileSync(fixture('logo-sized.svg'), 'utf8');
    await page.evaluate((text) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], 'pasted.svg', { type: 'image/svg+xml' }));
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      (document.activeElement ?? document.body).dispatchEvent(event);
    }, svg);
    await expect(page.locator(STATS)).toHaveText(/^PNG 64 × 32 px · /);
  });

  test('a paste in a text field elsewhere on the page is left alone', async ({ page }) => {
    await page.goto(PAGE);
    await page.evaluate(() => {
      const field = document.createElement('input');
      field.type = 'text';
      document.body.append(field);
      field.focus();
      const dt = new DataTransfer();
      dt.setData('text/plain', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"></svg>');
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      field.dispatchEvent(event);
    });
    await expect(page.getByRole('radio', { name: 'SVG file' })).toBeChecked();
    await expect(page.locator(STATS)).toHaveText('Open or drop an SVG file, or paste SVG code');
  });

  test('dropping a file loads it', async ({ page }) => {
    await page.goto(PAGE);
    const svg = readFileSync(fixture('logo-sized.svg'), 'utf8');
    const dt = await page.evaluateHandle((text) => {
      const d = new DataTransfer();
      d.items.add(new File([text], 'dropped.svg', { type: 'image/svg+xml' }));
      return d;
    }, svg);
    await page.locator('[data-dropzone]').dispatchEvent('drop', { dataTransfer: dt });
    await expect(page.locator(STATS)).toHaveText(/^PNG 64 × 32 px · /);
  });
});

/** Click Download ICO; return the suggested name and the file bytes. */
async function downloadIco(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download ICO' }).click(),
  ]);
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

/** Each ICONDIRENTRY: width/height bytes, planes, bitCount and the PNG payload it points at. */
function icoEntries(bytes: Buffer) {
  const count = bytes.readUInt16LE(4);
  return Array.from({ length: count }, (_, i) => {
    const at = 6 + 16 * i;
    const size = bytes.readUInt32LE(at + 8);
    const offset = bytes.readUInt32LE(at + 12);
    return {
      width: bytes[at]!,
      height: bytes[at + 1]!,
      planes: bytes.readUInt16LE(at + 4),
      bitCount: bytes.readUInt16LE(at + 6),
      png: Buffer.from(bytes.subarray(offset, offset + size)),
    };
  });
}

const ICO_FILE = '[data-widget="ico"] input[type="file"]';
const ICO_STATS = '[data-widget="ico"] [data-stats]';
const STRIP = '[data-field="strip"]';
const sizeBox = (page: Page, size: number) => page.getByRole('checkbox', { name: `${size} px`, exact: true });

test.describe('PNG to ICO', () => {
  test('photo-64.png at 16/32/64/128 warns about upscaling and downloads a 4-image ICO', async ({ page }) => {
    await page.goto('/png-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('photo-64.png'));
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 48 px · /);
    await sizeBox(page, 48).uncheck();
    await sizeBox(page, 64).check();
    await sizeBox(page, 128).check();
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 64, 128 px · /);
    await expect(page.locator(NOTICES)).toBeVisible();
    await expect(page.locator(NOTICES)).toContainText('Your image is 64×64 — sizes above that will be upscaled.');
    await expect(page.locator(`${STRIP} img`)).toHaveCount(4);

    const { name, bytes } = await downloadIco(page);
    expect(name).toBe('photo-64.ico');
    expect([...bytes.subarray(0, 4)]).toEqual([0x00, 0x00, 0x01, 0x00]);
    expect(bytes.readUInt16LE(4)).toBe(4);
    const entries = icoEntries(bytes);
    expect(entries.map((e) => e.width)).toEqual([16, 32, 64, 128]);
    for (const e of entries) {
      expect(e).toMatchObject({ height: e.width, planes: 1, bitCount: 32 });
      expect(pngInfo(e.png)).toEqual({ signature: '89 50 4E 47', width: e.width, height: e.width });
    }
    // The photo is really drawn: the sky's top-left corner is opaque blue.
    const corner = await pixel(page, entries[2]!.png, 0, 0);
    expect(corner[2]).toBeGreaterThan(150);
    expect(corner[3]).toBe(255);
  });

  test('no warning when every size fits inside the image', async ({ page }) => {
    await page.goto('/png-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('photo-64.png'));
    await sizeBox(page, 64).check();
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 48, 64 px · /);
    await expect(page.locator(NOTICES)).toBeHidden();
  });

  test('an SVG file is refused with a pointer to SVG to ICO, linked to the file input', async ({ page }) => {
    await page.goto('/png-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(ERROR)).toHaveText(
      '"logo-viewbox.svg" is not a PNG, JPG or WebP image. For an SVG, use the SVG to ICO converter.',
    );
    await expect(page.locator(ICO_FILE)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(ICO_FILE)).toHaveAccessibleDescription(/is not a PNG, JPG or WebP image/);
  });

  test('a bad file after a good one clears the preview and the download', async ({ page }) => {
    await page.goto('/png-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('photo-64.png'));
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · /);
    await page
      .locator(ICO_FILE)
      .setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from([1, 2, 3]) });
    await expect(page.locator(ERROR)).toHaveText('"broken.png" could not be read as an image.');
    await expect(page.locator(STRIP)).toBeHidden();
    await expect(page.locator('[data-field="file-name"]')).toBeHidden();
    await expect(page.locator(ICO_STATS)).toHaveText('Open or drop a PNG, JPG or WebP image');
    await page.getByRole('button', { name: 'Download ICO' }).click();
    await expect(page.locator('#toast')).toHaveText('Nothing to download yet');
  });

  test('the dropzone accepts exactly the formats the page names', async ({ page }) => {
    await page.goto('/png-to-ico/');
    const input = page.locator(ICO_FILE);
    await expect(input).toHaveAttribute('accept', '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp');
    await expect(input).toHaveAccessibleName('Drop a PNG, JPG or WebP image here or click to choose one');
  });
});

test.describe('SVG to ICO', () => {
  test('logo-viewbox.svg with the default sizes downloads a 3-image ICO', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await expect(sizeBox(page, 16)).toBeChecked();
    await expect(sizeBox(page, 32)).toBeChecked();
    await expect(sizeBox(page, 48)).toBeChecked();
    await expect(sizeBox(page, 64)).not.toBeChecked();
    await page.locator(ICO_FILE).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 48 px · /);
    await expect(page.locator(NOTICES)).toContainText('not square, so it is centred');

    const { name, bytes } = await downloadIco(page);
    expect(name).toBe('logo-viewbox.ico');
    expect([...bytes.subarray(0, 4)]).toEqual([0x00, 0x00, 0x01, 0x00]);
    expect(bytes.readUInt16LE(4)).toBe(3);
    const entries = icoEntries(bytes);
    expect(entries.map((e) => e.width)).toEqual([16, 32, 48]);
    // 240 × 120 centred in 48 × 48: rows 12–35 hold the logo, the top rows stay transparent.
    expect(await pixel(page, entries[2]!.png, 2, 24)).toEqual([0x1b, 0x1a, 0x17, 255]);
    expect((await pixel(page, entries[2]!.png, 24, 2))[3]).toBe(0);
  });

  test('256 px is stored with a width byte of 0', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('logo-sized.svg'));
    await sizeBox(page, 256).check();
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 48, 256 px · /);
    const entries = icoEntries((await downloadIco(page)).bytes);
    expect(entries.at(-1)!.width).toBe(0);
    expect(pngInfo(entries.at(-1)!.png)).toMatchObject({ width: 256, height: 256 });
  });

  test('pasted SVG markup is converted and downloads as image.ico', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    const svg = readFileSync(fixture('logo-viewbox.svg'), 'utf8');
    await page.evaluate((text) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      document.body.dispatchEvent(event);
    }, svg);
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 48 px · /);
    expect((await downloadIco(page)).name).toBe('image.ico');
  });

  for (const [where, focus] of [
    ['the dropzone', (page: Page) => page.locator(ICO_FILE).focus()],
    ['a size checkbox', (page: Page) => sizeBox(page, 64).focus()],
  ] as const) {
    test(`pasting SVG markup with focus on ${where} converts it`, async ({ page }) => {
      await page.goto('/svg-to-ico/');
      await focus(page);
      const svg = readFileSync(fixture('logo-viewbox.svg'), 'utf8');
      // A real paste fires on the focused element and bubbles up.
      await page.evaluate((text) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        const event = new Event('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', { value: dt });
        (document.activeElement ?? document.body).dispatchEvent(event);
      }, svg);
      await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 16, 32, 48 px · /);
      await expect(sizeBox(page, 64)).not.toBeChecked();
    });
  }

  test('invalid pasted markup shows an error without marking the file input invalid', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.setData('text/plain', '<svg><g></svg>');
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      document.body.dispatchEvent(event);
    });
    await expect(page.locator(ERROR)).toContainText('The pasted text is not a valid SVG');
    await expect(page.locator(ICO_FILE)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(ICO_FILE)).toHaveAccessibleDescription(
      'One .svg file. You can also paste SVG markup anywhere on this page.',
    );
  });

  test('the not-square notice names viewBox units for a viewBox-only SVG', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(NOTICES)).toHaveText(
      "This SVG's viewBox is 240 × 120 units, not square, so it is centred in each icon with transparent space above and below.",
    );
  });

  test('a paste in a text field elsewhere on the page is left alone', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page.evaluate(() => {
      const field = document.createElement('input');
      field.type = 'text';
      field.id = 'probe';
      document.body.append(field);
      field.focus();
      const dt = new DataTransfer();
      dt.setData('text/plain', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"></svg>');
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      field.dispatchEvent(event);
    });
    await expect(page.locator(ICO_STATS)).toHaveText('Open or drop an SVG file, or paste SVG markup');
  });

  test('unticking every size shows an error linked to the sizes', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('logo-sized.svg'));
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · /);
    for (const s of [16, 32, 48]) await sizeBox(page, s).uncheck();
    await expect(page.locator(ERROR)).toHaveText('Choose at least one size for the ICO.');
    await expect(page.locator('[data-field="sizes"]')).toHaveAttribute('aria-describedby', 'svg-to-ico-error');
    await expect(page.locator(STRIP)).toBeHidden();
    await page.getByRole('button', { name: 'Download ICO' }).click();
    await expect(page.locator('#toast')).toContainText('Could not create the file');
    await sizeBox(page, 32).check();
    await expect(page.locator(ICO_STATS)).toHaveText(/^ICO · 32 px · /);
    await expect(page.locator(ERROR)).toBeHidden();
  });

  test('an invalid SVG file gets a clear message and no ICO', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page
      .locator(ICO_FILE)
      .setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg><g></svg>') });
    await expect(page.locator(ERROR)).toContainText('"bad.svg" is not a valid SVG');
    await expect(page.locator(ICO_FILE)).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Download ICO' }).click();
    await expect(page.locator('#toast')).toHaveText('Nothing to download yet');
  });

  test('the result and its notices are announced', async ({ page }) => {
    await page.goto('/svg-to-ico/');
    await page.locator(ICO_FILE).setInputFiles(fixture('logo-sized.svg'));
    await expect(page.locator('#sr-live')).toHaveText(
      /^ICO · 16, 32, 48 px · .*Ready to download\. 1 notice above the preview: This SVG's size is 64 × 32 px, not square/,
    );
  });

  test('the preview surface starts light in the dark theme and can be switched', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tcw-theme', 'dark'));
    await page.goto('/svg-to-ico/');
    const preview = page.locator('[data-field="preview"]');
    await expect(preview).toHaveAttribute('data-surface', 'light');
    expect(await preview.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 253, 248)');
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect(preview).toHaveAttribute('data-surface', 'dark');
  });
});

/** Click a download button; return the suggested name and the file bytes. */
async function save(page: Page, button: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync((await file.path())!) };
}

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** The RIFF chunk ids of a WebP after the 12-byte header (VP8X, ICCP, ALPH, VP8 , VP8L…). */
function webpChunks(bytes: Uint8Array): string[] {
  const ids: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 12; at + 8 <= bytes.length; ) {
    ids.push(ascii(bytes, at, at + 4));
    const len = view.getUint32(at + 4, true);
    at += 8 + len + (len & 1);
  }
  return ids;
}

function expectWebp(bytes: Uint8Array) {
  expect(ascii(bytes, 0, 4)).toBe('RIFF');
  expect(ascii(bytes, 8, 12)).toBe('WEBP');
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Make this page's canvas refuse WebP the way Safari does (toBlob gives a PNG instead). */
async function actLikeSafari(page: Page) {
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, quality?: number) {
      return toBlob.call(this, cb, type === 'image/webp' ? 'image/png' : type, quality);
    };
  });
}

/** A real JPEG, made by the page's own browser. */
async function jpegBuffer(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 20;
    c.height = 10;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#336699';
    ctx.fillRect(0, 0, 20, 10);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(String.fromCharCode(...bytes));
  });
  return Buffer.from(b64, 'base64');
}

const rcFile = (engine: string) => `[data-widget="${engine}"] input[type="file"]`;
const rcStats = (engine: string) => `[data-widget="${engine}"] [data-stats]`;
const ROWS = '[data-field="rows"] > li';
const zipButton = (page: Page) => page.getByRole('button', { name: 'Download all (.zip)' });

test.describe('PNG to WebP', () => {
  const W = 'png-to-webp';

  test('sample.png converts to a WebP that starts with RIFF…WEBP and keeps transparency', async ({ page }) => {
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · 152 B → .+$/);
    const row = page.locator(ROWS);
    await expect(row).toHaveCount(1);
    await expect(row.locator('.raster-name')).toHaveText('sample.png → sample.webp');
    await expect(row.locator('.raster-detail')).toHaveText(/^152 B → [\d,.]+ (?:B|KB) \((?:[+−]\d+|0)%\) · lossy$/);
    await expect(zipButton(page)).toBeHidden();

    const { name, bytes } = await save(page, page.getByRole('button', { name: 'Download sample.webp' }));
    expect(name).toBe('sample.webp');
    expectWebp(bytes);
    expect(webpChunks(bytes)).toContain('VP8 ');
    // The orange half is drawn; the right half stays transparent.
    const orange = await pixel(page, bytes, 8, 16, 'image/webp');
    expect(orange[3]).toBe(255);
    expect(orange[0]).toBeGreaterThan(200);
    expect((await pixel(page, bytes, 30, 20, 'image/webp'))[3]).toBe(0);
  });

  test('two files: a row each, and Download all gives a PK zip with de-duplicated names', async ({ page }) => {
    await page.goto('/png-to-webp/');
    const png = readFileSync(fixture('sample.png'));
    await page.locator(rcFile(W)).setInputFiles([
      { name: 'sample.png', mimeType: 'image/png', buffer: png },
      { name: 'sample.png', mimeType: 'image/png', buffer: png },
    ]);
    await expect(page.locator(rcStats(W))).toHaveText(/^2 files converted · 304 B → /);
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText([
      'sample.png → sample.webp',
      'sample.png → sample (2).webp',
    ]);
    await expect(zipButton(page)).toBeVisible();
    const { name, bytes } = await save(page, zipButton(page));
    expect(name).toBe('toolcraftweb-converted.zip');
    expect(ascii(bytes, 0, 2)).toBe('PK');
    const files = unzipSync(new Uint8Array(bytes));
    expect(Object.keys(files)).toEqual(['sample.webp', 'sample (2).webp']);
    for (const data of Object.values(files)) expectWebp(data);
  });

  test('quality 100 gives a lossless WebP; the slider re-converts the list', async ({ page }) => {
    await page.goto('/png-to-webp/');
    const slider = page.getByRole('slider', { name: 'WebP quality' });
    await expect(slider).toHaveValue('80');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/ · lossy$/);
    await slider.fill('100');
    await expect(page.locator('[data-field="quality-value"]')).toHaveText('100');
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/ · lossless$/);
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download sample.webp' }));
    expect(webpChunks(bytes)).toContain('VP8L');
    expect(await pixel(page, bytes, 37, 5, 'image/webp')).toEqual([0x1b, 0x1a, 0x17, 255]);
    expect(await pixel(page, bytes, 8, 16, 'image/webp')).toEqual([0xe4, 0x57, 0x2e, 255]);
  });

  test('where the browser cannot save WebP, the built-in encoder does it from this site', async ({ page }) => {
    await actLikeSafari(page);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · /, { timeout: 20_000 });
    await expect(page.locator(NOTICES)).toContainText('The WebP encoder built into this tool (libwebp) encoded these files');
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/ · lossy$/);
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download sample.webp' }));
    expectWebp(bytes);
    expect(webpChunks(bytes)).toContain('VP8 ');
    expect((await pixel(page, bytes, 30, 20, 'image/webp'))[3]).toBe(0);
    // The encoder's WebAssembly came from this site; nothing else was contacted.
    expect(requests.some((u) => /\/_astro\/webp_enc(?:_simd)?\.[\w-]+\.wasm$/.test(u))).toBe(true);
    expect(requests.filter((u) => !u.startsWith('http://localhost:4321/') && !/^(?:data|blob):/.test(u))).toEqual([]);

    // Quality 100 asks the built-in encoder for lossless too.
    await page.getByRole('slider', { name: 'WebP quality' }).fill('100');
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/ · lossless$/, { timeout: 20_000 });
    const lossless = await save(page, page.getByRole('button', { name: 'Download sample.webp' }));
    expect(webpChunks(lossless.bytes)).toContain('VP8L');
    expect(await pixel(page, lossless.bytes, 8, 16, 'image/webp')).toEqual([0xe4, 0x57, 0x2e, 255]);
  });

  test('with the native encoder: no fallback notice, no WebAssembly and no zip code loaded', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · /);
    await expect(page.locator(NOTICES)).toBeHidden();
    expect(requests.filter((u) => /\.wasm$|webp_enc|\/encode\.|\/zip\./.test(u))).toEqual([]);
  });

  test('a JPG is converted too', async ({ page }) => {
    await page.goto('/png-to-webp/');
    const jpg = await jpegBuffer(page);
    await page.locator(rcFile(W)).setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpg });
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText('photo.jpg → photo.webp');
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download photo.webp' }));
    expectWebp(bytes);
  });

  test('an animated PNG gives its first frame', async ({ page }) => {
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('animated.png'));
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download animated.webp' }));
    const [r, g, b] = await pixel(page, bytes, 8, 8, 'image/webp');
    expect(r).toBeGreaterThan(200);
    expect(g! + b!).toBeLessThan(60);
  });

  test('a WebP is refused with a pointer to WebP to PNG; the error is linked to the file input', async ({ page }) => {
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.webp'));
    await expect(page.locator(`${ROWS} .raster-row-error`)).toHaveText(
      '"sample.webp" is not a PNG or JPG image. To turn a WebP into a PNG, use the WebP to PNG converter.',
    );
    await expect(page.locator(ERROR)).toHaveText("None of the files could be converted. Each file's problem is shown below.");
    await expect(page.locator(rcFile(W))).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(rcFile(W))).toHaveAccessibleDescription(/None of the files could be converted/);
    await expect(page.locator(rcStats(W))).toHaveText('1 file could not be converted');
    await expect(page.getByRole('button', { name: /^Download / })).toHaveCount(0);
  });

  test('one bad file does not stop the rest, and gets its own error', async ({ page }) => {
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles([
      { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from([1, 2, 3]) },
      { name: 'sample.png', mimeType: 'image/png', buffer: readFileSync(fixture('sample.png')) },
    ]);
    await expect(page.locator(rcStats(W))).toHaveText(/^1 of 2 files converted · .* · 1 failed$/);
    await expect(page.locator(`${ROWS}[data-state="error"] .raster-row-error`)).toHaveText(
      '"broken.png" could not be read as an image.',
    );
    await expect(page.locator(`${ROWS}[data-state="done"]`)).toHaveCount(1);
    await expect(page.locator(rcFile(W))).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(ERROR)).toBeHidden();
    await expect(zipButton(page)).toBeHidden();
    await expect(page.locator('#sr-live')).toHaveText(
      /^1 of 2 files converted · .* · 1 failed\. Ready to download\. "broken\.png" could not be read as an image\.$/,
    );
  });

  test('new files replace the list and free the old thumbnails', async ({ page }) => {
    await page.addInitScript(() => {
      const revoked: string[] = [];
      (window as unknown as { revoked: string[] }).revoked = revoked;
      const revoke = URL.revokeObjectURL.bind(URL);
      URL.revokeObjectURL = (u: string) => {
        revoked.push(u);
        revoke(u);
      };
    });
    await page.goto('/png-to-webp/');
    const png = readFileSync(fixture('sample.png'));
    await page.locator(rcFile(W)).setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: png },
      { name: 'two.png', mimeType: 'image/png', buffer: png },
    ]);
    await expect(page.locator(rcStats(W))).toHaveText(/^2 files converted/);
    const thumbs = await page
      .locator(`${ROWS} img`)
      .evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).src));
    expect(thumbs).toHaveLength(2);
    await page.locator(rcFile(W)).setInputFiles({ name: 'three.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted/);
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText(['three.png → three.webp']);
    const revoked = await page.evaluate(() => (window as unknown as { revoked: string[] }).revoked);
    for (const url of thumbs) expect(revoked).toContain(url);
  });

  test('new files replace the list', async ({ page }) => {
    await page.goto('/png-to-webp/');
    const png = readFileSync(fixture('sample.png'));
    const many = Array.from({ length: 6 }, (_, i) => ({ name: `old-${i}.png`, mimeType: 'image/png', buffer: png }));
    await page.locator(rcFile(W)).setInputFiles(many);
    await page.locator(rcFile(W)).setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted/);
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText(['new.png → new.webp']);
  });

  test('a batch held mid-run shows its progress, and new files cancel it cleanly', async ({ page }) => {
    // Hold the fallback encoder's WebAssembly so the first batch stops inside file 1.
    await actLikeSafari(page);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/*.wasm', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/png-to-webp/');
    const png = readFileSync(fixture('sample.png'));
    const old = ['a.png', 'b.png', 'c.png'].map((name) => ({ name, mimeType: 'image/png', buffer: png }));
    await page.locator(rcFile(W)).setInputFiles(old);
    await expect(page.locator(rcStats(W))).toHaveText('Converting 1 of 3…');
    await expect(page.locator(`${ROWS}`).first()).toHaveAttribute('data-state', 'converting');
    await expect(page.locator(`${ROWS}[data-state="waiting"]`)).toHaveCount(2);

    await page.locator(rcFile(W)).setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: png });
    release();
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · /, { timeout: 20_000 });
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText(['new.png → new.webp']);
    // The cancelled batch never paints over the new list.
    await page.waitForTimeout(300);
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText(['new.png → new.webp']);
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · /);
  });

  test('holding an arrow key on the slider never decodes two batches at once', async ({ page }) => {
    // Count image decodes: loadImageFile is the only code that makes a Blob URL
    // of a File (thumbnails and downloads use plain Blobs).
    await page.addInitScript(() => {
      const w = window as unknown as { decodes: number };
      w.decodes = 0;
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (obj: Blob | MediaSource) => {
        if (obj instanceof File) w.decodes++;
        return create(obj);
      };
    });
    await actLikeSafari(page);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/*.wasm', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/png-to-webp/');
    const decodes = () => page.evaluate(() => (window as unknown as { decodes: number }).decodes);
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(rcStats(W))).toHaveText('Converting 1 of 1…');
    expect(await decodes()).toBe(1);

    const slider = page.getByRole('slider', { name: 'WebP quality' });
    await slider.focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-field="quality-value"]')).toHaveText('70');
    // Past the debounce the new batch is queued, but the held one is still running:
    // no second decode may start until it stops.
    await page.waitForTimeout(800);
    await expect(page.locator(`${ROWS}`)).toHaveAttribute('data-state', 'waiting');
    expect(await decodes()).toBe(1);

    release();
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · /, { timeout: 20_000 });
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/ · lossy$/);
    // One debounced batch after the held one: ten key presses, one more decode.
    expect(await decodes()).toBe(2);
  });

  test('a file the browser will not encode as WebP uses the built-in encoder and shows the notice', async ({
    page,
  }) => {
    // The 1×1 probe gets WebP, but real images come back as PNG.
    await page.addInitScript(() => {
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, quality?: number) {
        const refuse = type === 'image/webp' && this.width > 1;
        return toBlob.call(this, cb, refuse ? 'image/png' : type, quality);
      };
    });
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(rcStats(W))).toHaveText(/^1 file converted · /, { timeout: 20_000 });
    await expect(page.locator(NOTICES)).toContainText('The WebP encoder built into this tool (libwebp) encoded these files');
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download sample.webp' }));
    expectWebp(bytes);
  });

  test('quality 100 is lossless even where the browser writes lossy WebP at 1.0', async ({ page }) => {
    // A browser that treats 1.0 as "best lossy".
    await page.addInitScript(() => {
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, quality?: number) {
        return toBlob.call(this, cb, type, type === 'image/webp' && quality === 1 ? 0.99 : quality);
      };
    });
    await page.goto('/png-to-webp/');
    await page.getByRole('slider', { name: 'WebP quality' }).fill('100');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/ · lossless$/, { timeout: 20_000 });
    await expect(page.locator(NOTICES)).toContainText('The WebP encoder built into this tool');
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download sample.webp' }));
    expect(webpChunks(bytes)).toContain('VP8L');
    expect(await pixel(page, bytes, 8, 16, 'image/webp')).toEqual([0xe4, 0x57, 0x2e, 255]);
  });

  test('pasting a file with focus on the quality slider converts it', async ({ page }) => {
    await page.goto('/png-to-webp/');
    await page.getByRole('slider', { name: 'WebP quality' }).focus();
    const b64 = readFileSync(fixture('sample.png')).toString('base64');
    await page.evaluate(async (data) => {
      const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'pasted.png', { type: 'image/png' }));
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      (document.activeElement ?? document.body).dispatchEvent(event);
    }, b64);
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText('pasted.png → pasted.webp');
  });

  test('the dropzone accepts exactly PNG and JPG, several at once', async ({ page }) => {
    await page.goto('/png-to-webp/');
    const input = page.locator(rcFile(W));
    await expect(input).toHaveAttribute('accept', '.png,.jpg,.jpeg,image/png,image/jpeg');
    await expect(input).toHaveJSProperty('multiple', true);
    await expect(input).toHaveAccessibleName('Drop PNG or JPG images here or click to choose them');
  });

  test('the result is announced', async ({ page }) => {
    await page.goto('/png-to-webp/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator('#sr-live')).toHaveText(
      /^1 file converted · 152 B → .*\. Ready to download sample\.webp\.$/,
    );
  });
});

test.describe('WebP to PNG', () => {
  const W = 'webp-to-png';

  test('sample.webp converts to a PNG with the PNG signature and the same pixels', async ({ page }) => {
    await page.goto('/webp-to-png/');
    await expect(page.getByRole('slider')).toHaveCount(0);
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.webp'));
    await expect(page.locator(`${ROWS} .raster-name`)).toHaveText('sample.webp → sample.png');
    await expect(page.locator(`${ROWS} .raster-detail`)).toHaveText(/^48 B → [\d,.]+ (?:B|KB) \(\+\d+%\)$/);
    const { name, bytes } = await save(page, page.getByRole('button', { name: 'Download sample.png' }));
    expect(name).toBe('sample.png');
    expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    expect(pngInfo(bytes)).toMatchObject({ width: 40, height: 24 });
    expect(await pixel(page, bytes, 5, 5)).toEqual([0x2e, 0x8b, 0x8b, 255]);
    expect((await pixel(page, bytes, 5, 20))[3]).toBe(0);
  });

  test('an animated WebP gives a PNG of its first frame', async ({ page }) => {
    await page.goto('/webp-to-png/');
    await page.locator(rcFile(W)).setInputFiles(fixture('animated.webp'));
    const { bytes } = await save(page, page.getByRole('button', { name: 'Download animated.png' }));
    expect(await pixel(page, bytes, 8, 8)).toEqual([255, 0, 0, 255]);
  });

  test('two files download as a PK zip of PNGs', async ({ page }) => {
    await page.goto('/webp-to-png/');
    await page.locator(rcFile(W)).setInputFiles([fixture('sample.webp'), fixture('animated.webp')]);
    await expect(page.locator(rcStats(W))).toHaveText(/^2 files converted · /);
    const { name, bytes } = await save(page, zipButton(page));
    expect(name).toBe('toolcraftweb-converted.zip');
    expect(ascii(bytes, 0, 2)).toBe('PK');
    const files = unzipSync(new Uint8Array(bytes));
    expect(Object.keys(files)).toEqual(['sample.png', 'animated.png']);
    for (const data of Object.values(files)) expect([...data.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  });

  test('a PNG is refused with a pointer to PNG to WebP', async ({ page }) => {
    await page.goto('/webp-to-png/');
    await page.locator(rcFile(W)).setInputFiles(fixture('sample.png'));
    await expect(page.locator(`${ROWS} .raster-row-error`)).toHaveText(
      '"sample.png" is not a WebP image. To turn a PNG or JPG into a WebP, use the PNG to WebP converter.',
    );
    await expect(page.locator(rcFile(W))).toHaveAttribute('aria-invalid', 'true');
  });

  test('the dropzone accepts exactly WebP, several at once', async ({ page }) => {
    await page.goto('/webp-to-png/');
    const input = page.locator(rcFile(W));
    await expect(input).toHaveAttribute('accept', '.webp,image/webp');
    await expect(input).toHaveJSProperty('multiple', true);
    await expect(input).toHaveAccessibleName('Drop WebP images here or click to choose them');
  });
});

test.describe('SVG to PDF', () => {
  const PDF_PAGE = '/svg-to-pdf/';
  const PDF_STATS = '[data-widget="svg-to-pdf"] [data-stats]';
  const PDF_FILE_INPUT = '[data-widget="svg-to-pdf"] input[type="file"]';
  const PDF_LIBS = /\/_astro\/(?:jspdf|svg2pdf)[.\w-]*\.js$/;

  async function downloadPdf(page: Page) {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PDF' }).click(),
    ]);
    const bytes = readFileSync((await file.path())!);
    return { name: file.suggestedFilename(), text: bytes.toString('latin1'), bytes };
  }

  /** The decompressed content of every FlateDecode stream in the PDF. */
  function streams(bytes: Buffer): string {
    const out: string[] = [];
    const text = bytes.toString('latin1');
    for (const m of text.matchAll(/stream\r?\n/g)) {
      const start = m.index! + m[0].length;
      const end = text.indexOf('endstream', start);
      try {
        out.push(inflateSync(bytes.subarray(start, end)).toString('latin1'));
      } catch {
        // not compressed, or not a stream we need
      }
    }
    return out.join('\n');
  }

  /** The first page's MediaBox as numbers. */
  const mediaBox = (pdf: string) =>
    /\/MediaBox\s*\[([^\]]+)\]/.exec(pdf)![1]!.trim().split(/\s+/).map(Number);

  /** Every request that is not for this site, a data: URL or a blob: URL. */
  function offOrigin(page: Page) {
    const urls: string[] = [];
    page.on('request', (r) => {
      const url = r.url();
      if (!url.startsWith('http://localhost:4321/') && !/^(?:data|blob):/.test(url)) urls.push(url);
    });
    return urls;
  }

  test('logo-viewbox.svg downloads as a vector PDF named after it', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(PDF_PAGE);
    // The PDF libraries load on the first conversion, not with the page.
    expect(requests.filter((u) => PDF_LIBS.test(u))).toEqual([]);

    await page.locator(PDF_FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · 180 × 90 pt · /);
    const { name, text, bytes } = await downloadPdf(page);
    expect(name).toBe('logo-viewbox.pdf');
    // The drawing is there as vector operators: the #e4572e square is filled with its own colour.
    const ops = streams(bytes);
    expect(ops).toMatch(/^0\.89 0\.34 0\.18 rg$/m);
    expect(ops).toMatch(/ (?:re|c|l)\b/);
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).not.toContain('/Subtype /Image'); // vector, not a bitmap in a PDF
    expect(mediaBox(text)).toEqual([0, 0, 180, 90]);
    // jsPDF's optional html2canvas, DOMPurify and canvg are never fetched.
    expect(requests.filter((u) => /html2canvas|purify|canvg|jspdf-optional/i.test(u))).toEqual([]);
    expect(requests.filter((u) => PDF_LIBS.test(u)).length).toBeGreaterThan(0);
  });

  test('A4 landscape: the page is 841.89 × 595.28 pt; Fit disables orientation', async ({ page }) => {
    await page.goto(PDF_PAGE);
    await page.locator(PDF_FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.getByRole('radio', { name: 'Landscape' })).toBeDisabled();
    await page.getByRole('radio', { name: 'A4' }).check();
    await page.getByRole('radio', { name: 'Landscape' }).check();
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · A4 landscape · 841\.89 × 595\.28 pt · /);
    const { text } = await downloadPdf(page);
    expect(mediaBox(text)).toEqual([0, 0, 841.89, 595.28]);
  });

  test('an external image is left out and never requested, and the PDF still downloads', async ({ page }) => {
    const external = offOrigin(page);
    const local: string[] = [];
    page.on('request', (r) => {
      if (/x\.png|photo\.png/.test(r.url())) local.push(r.url());
    });
    await page.goto(PDF_PAGE);
    await useCode(
      page,
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><image href="https://example.com/x.png" width="50" height="50"/><image href="photo.png" x="50" width="50" height="50"/><rect width="20" height="20" fill="#e4572e"/></svg>',
    );
    await expect(page.locator(NOTICES)).toContainText('linked images are left out, and those addresses are never fetched');
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · 75 × 37.5 pt · /);
    const { name, text } = await downloadPdf(page);
    expect(name).toBe('image.pdf');
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(external).toEqual([]);
    expect(local).toEqual([]);
  });

  test('filters are named in a notice', async ({ page }) => {
    await page.goto(PDF_PAGE);
    await useCode(
      page,
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><filter id="f"><feGaussianBlur stdDeviation="1"/></filter><rect width="10" height="10" filter="url(#f)"/></svg>',
    );
    await expect(page.locator(NOTICES)).toContainText('This SVG uses filters, which this converter cannot draw');
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · /);
  });

  test('scripts in the SVG never run, and javascript: links are dropped', async ({ page }) => {
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await page.goto(PDF_PAGE);
    await useCode(
      page,
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><rect width="10" height="10"/></a></svg>',
    );
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · /);
    const { text } = await downloadPdf(page);
    expect(text).not.toContain('javascript:');
    expect(dialogs).toEqual([]);
  });

  test('a page too large for PDF readers asks for A4 or Letter', async ({ page }) => {
    await page.goto(PDF_PAGE);
    await useCode(page, '<svg xmlns="http://www.w3.org/2000/svg" width="20000" height="100"></svg>');
    await expect(page.locator(ERROR)).toContainText('14,400 pt');
    await page.getByRole('radio', { name: 'Letter' }).check();
    await expect(page.locator(ERROR)).toBeHidden();
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · Letter portrait · 612 × 792 pt · /);
  });

  test('invalid code shows an error linked to the code box; a bad file clears the PDF', async ({ page }) => {
    await page.goto(PDF_PAGE);
    await useCode(page, '<html><body>nope</body></html>');
    await expect(page.locator(ERROR)).toContainText('not a valid SVG');
    await expect(page.locator(CODE)).toHaveAttribute('aria-describedby', 'svg-to-pdf-error');

    await page.getByRole('radio', { name: 'SVG file' }).check();
    await page.locator(PDF_FILE_INPUT).setInputFiles(fixture('logo-viewbox.svg'));
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · /);
    await page.locator(PDF_FILE_INPUT).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([1]) });
    await expect(page.locator(ERROR)).toHaveText('"photo.png" is not an SVG file. Choose a file that ends in .svg.');
    await expect(page.locator(PDF_FILE_INPUT)).toHaveAttribute('aria-invalid', 'true');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    await expect(page.locator('#toast')).toContainText('Nothing to download yet');
  });

  test('a PDF engine that cannot load (e.g. after a redeploy) asks for a reload', async ({ page }) => {
    await page.route(PDF_LIBS, (route) => route.abort());
    await page.goto(PDF_PAGE);
    await useCode(page, '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="48"></svg>');
    await expect(page.locator(ERROR)).toHaveText('The PDF converter could not be loaded. Reload the page and try again.');
  });

  test('pasting SVG markup with focus on a radio converts it', async ({ page }) => {
    await page.goto(PDF_PAGE);
    await page.getByRole('radio', { name: 'A4' }).focus();
    // A real paste fires on the focused element and bubbles up.
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.setData('text/plain', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="48"></svg>');
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      (document.activeElement ?? document.body).dispatchEvent(event);
    });
    await expect(page.locator(CODE)).toBeVisible();
    await expect(page.locator(PDF_STATS)).toHaveText(/^PDF · 72 × 36 pt · /);
  });
});
