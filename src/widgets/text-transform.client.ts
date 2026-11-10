/**
 * Client controller for TextTransform.astro. Imports engines and UI helpers
 * only (never src/data, which would bundle Zod).
 */
import { removeExtraSpaces, type ExtraSpacesOptions } from '../engines/text/extra-spaces';
import { removeLineBreaks, type LineBreakMode } from '../engines/text/line-breaks';
import { textStats, type TextStats } from '../engines/text/stats';
import { announce, copyText, downloadBlob, toast } from '../lib/client/ui';

type Kind = 'line-breaks' | 'extra-spaces';

const DEBOUNCE_MS = 150;
const FILENAMES: Record<Kind, string> = {
  'line-breaks': 'text-without-line-breaks.txt',
  'extra-spaces': 'text-without-extra-spaces.txt',
};

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
const describe = (s: TextStats) => `${plural(s.chars, 'char')} · ${plural(s.words, 'word')} · ${plural(s.lines, 'line')}`;

export function mountTextTransform(root: HTMLElement): void {
  const kind: Kind = root.dataset.widget === 'extra-spaces' ? 'extra-spaces' : 'line-breaks';
  const input = root.querySelector<HTMLTextAreaElement>('#tt-input')!;
  const output = root.querySelector<HTMLTextAreaElement>('#tt-output')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;

  const mode = (): LineBreakMode =>
    (root.querySelector<HTMLInputElement>('input[name="tt-mode"]:checked')?.value as LineBreakMode) ?? 'space';
  const spaceOptions = (): ExtraSpacesOptions => {
    const on = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.checked ?? true;
    return {
      collapseSpaces: on('collapseSpaces'),
      tabsToSpace: on('tabsToSpace'),
      trimLines: on('trimLines'),
      removeEmptyLines: on('removeEmptyLines'),
    };
  };

  // Typing is already voiced by screen readers; announce only results the
  // user did not type themselves (a paste or an option change).
  let announceNext = false;

  const update = () => {
    const text = input.value;
    const result = kind === 'line-breaks' ? removeLineBreaks(text, mode()) : removeExtraSpaces(text, spaceOptions());
    output.value = result;
    if (text === '') {
      stats.textContent = 'Paste or type text to start';
    } else {
      const before = textStats(text);
      const after = textStats(result);
      stats.textContent = `In ${describe(before)} → Out ${describe(after)}`;
    }
    if (announceNext && text !== '') {
      const after = textStats(result);
      announce(`Output updated: ${plural(after.lines, 'line')}, ${plural(after.chars, 'character')}`);
    }
    announceNext = false;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(update, DEBOUNCE_MS);
  };

  input.addEventListener('input', schedule);
  input.addEventListener('paste', () => {
    announceNext = true;
  });
  root.querySelector('.tt-options')?.addEventListener('change', () => {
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
    downloadBlob(new Blob([output.value], { type: 'text/plain;charset=utf-8' }), FILENAMES[kind]);
    announce(`Downloading ${FILENAMES[kind]}`);
  });

  // Restored form state (back/forward cache, autofill) gets processed too.
  if (input.value !== '') update();
}
