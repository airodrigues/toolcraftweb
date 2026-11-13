import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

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

/** RGBA of one pixel of a PNG, decoded by the page's own browser. */
async function pixel(page: Page, bytes: Buffer, x: number, y: number): Promise<number[]> {
  return page.evaluate(
    async ({ b64, x, y }) => {
      const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      return Array.from(ctx.getImageData(x, y, 1, 1).data);
    },
    { b64: bytes.toString('base64'), x, y },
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
