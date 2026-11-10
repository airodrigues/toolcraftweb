/**
 * Client controller for Slugify.astro. Imports engines and UI helpers only
 * (never src/data, which would bundle Zod).
 */
import { slugify, slugifyLines, type SlugifyOptions, type SlugSeparator } from '../engines/text/slugify';
import { announce, copyText, downloadBlob, toast } from '../lib/client/ui';

const DEBOUNCE_MS = 150;
const FILENAME = 'slugs.txt';

export function mountSlugify(root: HTMLElement): void {
  const input = root.querySelector<HTMLTextAreaElement>('#slug-input')!;
  const output = root.querySelector<HTMLTextAreaElement>('#slug-output')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;

  const checked = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  const batch = () => checked('slug-mode') === 'batch';
  const options = (): SlugifyOptions => ({
    separator: (checked('slug-sep') as SlugSeparator | undefined) ?? '-',
    lowercase: root.querySelector<HTMLInputElement>('input[name="slug-lower"]')?.checked ?? true,
  });

  let announceNext = false;

  const update = () => {
    const text = input.value;
    const result = batch() ? slugifyLines(text, options()) : slugify(text, options());
    output.value = result;

    let message: string;
    if (text.trim() === '') {
      message = 'Type or paste text to start';
    } else if (batch()) {
      const n = result === '' ? 0 : result.split('\n').length;
      message = `${n} ${n === 1 ? 'slug' : 'slugs'}`;
    } else if (result === '') {
      message = 'No letters or digits to keep';
    } else {
      message = `Slug length: ${result.length} ${result.length === 1 ? 'character' : 'characters'}`;
    }
    stats.textContent = message;
    if (announceNext && text.trim() !== '') announce(result === '' ? message : `Slug updated. ${message}`);
    announceNext = false;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(update, DEBOUNCE_MS);
  });
  input.addEventListener('paste', () => {
    announceNext = true;
  });
  root.querySelector('.slug-options')?.addEventListener('change', () => {
    announceNext = true;
    clearTimeout(timer);
    update();
  });

  root.querySelector('[data-action="copy"]')?.addEventListener('click', async () => {
    if (output.value === '') return toast('Nothing to copy yet');
    toast((await copyText(output.value)) ? 'Copied' : 'Copy failed: select the output and press Ctrl+C');
  });

  root.querySelector('[data-action="download"]')?.addEventListener('click', () => {
    if (output.value === '') return toast('Nothing to download yet');
    downloadBlob(new Blob([output.value + '\n'], { type: 'text/plain;charset=utf-8' }), FILENAME);
    announce(`Downloading ${FILENAME}`);
  });

  if (input.value !== '') update();
}
