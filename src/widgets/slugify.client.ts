/**
 * Client controller for Slugify.astro. Imports engines and UI helpers only
 * (never src/data, which would bundle Zod).
 */
import { slugify, slugifyLines, type SlugifyOptions, type SlugSeparator } from '../engines/text/slugify';
import { announce, bindOutputActions } from '../lib/client/ui';

const DEBOUNCE_MS = 150;

export function mountSlugify(root: HTMLElement): void {
  const input = root.querySelector<HTMLTextAreaElement>('[data-field="input"]')!;
  const output = root.querySelector<HTMLTextAreaElement>('[data-field="output"]')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;

  const checked = (option: string) =>
    root.querySelector<HTMLInputElement>(`input[data-option="${option}"]:checked`)?.value;
  const batch = () => checked('mode') === 'batch';
  const options = (): SlugifyOptions => ({
    separator: (checked('separator') as SlugSeparator | undefined) ?? '-',
    lowercase: root.querySelector<HTMLInputElement>('input[data-option="lowercase"]')?.checked ?? true,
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
      // Blank lines stay blank to keep rows aligned; count the slugs only.
      const n = result.split('\n').filter((s) => s !== '').length;
      message = `${n} ${n === 1 ? 'slug' : 'slugs'}`;
    } else if (result === '') {
      message = 'No letters or digits to keep';
    } else {
      message = `Slug length: ${result.length} ${result.length === 1 ? 'character' : 'characters'}`;
    }
    stats.textContent = message;
    if (announceNext && text.trim() !== '') announce(result.trim() === '' ? message : `Slug updated. ${message}`);
    announceNext = false;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Run a pending debounced update now, so Copy/Download never see the previous output. */
  const flush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    update();
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      update();
    }, DEBOUNCE_MS);
  });
  input.addEventListener('paste', () => {
    announceNext = true;
  });
  root.querySelector('.slug-options')?.addEventListener('change', () => {
    announceNext = true;
    clearTimeout(timer);
    timer = undefined;
    update();
  });

  bindOutputActions(root, { getText: () => (flush(), output.value), filename: 'slugs.txt', output });
}
