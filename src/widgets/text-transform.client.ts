/**
 * Client controller for TextTransform.astro. Imports engines and UI helpers
 * only (never src/data, which would bundle Zod).
 */
import { removeExtraSpaces, type ExtraSpacesOptions } from '../engines/text/extra-spaces';
import { removeLineBreaks, type LineBreakMode } from '../engines/text/line-breaks';
import { textStats, type TextStats } from '../engines/text/stats';
import { announce, bindOutputActions } from '../lib/client/ui';

type Kind = 'line-breaks' | 'extra-spaces';

const DEBOUNCE_MS = 150;
const FILENAMES: Record<Kind, string> = {
  'line-breaks': 'text-without-line-breaks.txt',
  'extra-spaces': 'text-without-extra-spaces.txt',
};

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
const describe = (s: TextStats) => `${plural(s.chars, 'char')} · ${plural(s.words, 'word')} · ${plural(s.lines, 'line')}`;

export function mountTextTransform(root: HTMLElement): void {
  // The server renders data-widget from the tool's validated engine id.
  const kind: Kind = root.dataset.widget === 'extra-spaces' ? 'extra-spaces' : 'line-breaks';
  const input = root.querySelector<HTMLTextAreaElement>('[data-field="input"]')!;
  const output = root.querySelector<HTMLTextAreaElement>('[data-field="output"]')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;

  const mode = (): LineBreakMode =>
    (root.querySelector<HTMLInputElement>('input[data-option="mode"]:checked')?.value as LineBreakMode) ?? 'space';
  const spaceOptions = (): ExtraSpacesOptions => {
    const on = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.checked ?? true;
    return {
      normalizeSpaces: on('normalizeSpaces'),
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
      stats.textContent = `In ${describe(textStats(text))} → Out ${describe(textStats(result))}`;
    }
    if (announceNext && text !== '') {
      const after = textStats(result);
      announce(`Output updated: ${plural(after.lines, 'line')}, ${plural(after.chars, 'character')}`);
    }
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
  root.querySelector('.tt-options')?.addEventListener('change', () => {
    announceNext = true;
    clearTimeout(timer);
    timer = undefined;
    update();
  });

  bindOutputActions(root, { getText: () => (flush(), output.value), filename: FILENAMES[kind], output });
}
