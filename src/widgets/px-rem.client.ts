/**
 * Client controller for PxRem.astro. Imports the engine and UI helpers only
 * (never src/data, which would bundle Zod). The root font size is shareable
 * as `?base=`; the typed values never go in the URL.
 */
import {
  convertBatch,
  formatBatch,
  formatNumber,
  parseValue,
  pxToRem,
  remToPx,
  type Direction,
} from '../engines/css/px-rem';
import { announce, bindOutputActions } from '../lib/client/ui';

const DEFAULT_BASE = 16;
const DEBOUNCE_MS = 150;
/** Results are announced once typing pauses, not on every keystroke. */
const ANNOUNCE_MS = 600;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function mountPxRem(root: HTMLElement): void {
  const direction: Direction = root.dataset.direction === 'rem-to-px' ? 'rem-to-px' : 'px-to-rem';
  const [from, to] = direction === 'px-to-rem' ? (['px', 'rem'] as const) : (['rem', 'px'] as const);
  const convert = direction === 'px-to-rem' ? pxToRem : remToPx;

  const field = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-field="${name}"]`)!;
  const valueInput = field<HTMLInputElement>('value');
  const baseInput = field<HTMLInputElement>('base');
  const result = field<HTMLOutputElement>('result');
  const formula = field<HTMLElement>('formula');
  const swap = field<HTMLAnchorElement>('swap');
  const single = field<HTMLElement>('single');
  const batch = field<HTMLElement>('batch');
  const batchInput = field<HTMLTextAreaElement>('batch-input');
  const batchOutput = field<HTMLTextAreaElement>('batch-output');
  const stats = batch.querySelector<HTMLElement>('[data-stats]')!;
  const idleStats = stats.textContent ?? '';
  const idleFormula = formula.textContent ?? '';

  /** The root font size, or null when the field does not hold a number above 0. */
  const base = (): number | null => {
    const b = parseValue(baseInput.value, 'px');
    return b.ok && b.value > 0 ? b.value : null;
  };

  let answer = '';

  const updateSingle = (b: number | null) => {
    const text = valueInput.value;
    answer = '';
    valueInput.removeAttribute('aria-invalid');
    if (b === null) {
      result.textContent = '—';
      formula.textContent = 'Set a root font size above 0';
      return;
    }
    if (text.trim() === '') {
      result.textContent = '—';
      formula.textContent = idleFormula;
      return;
    }
    const v = parseValue(text, from);
    if (!v.ok) {
      result.textContent = '—';
      formula.textContent = v.error.message;
      valueInput.setAttribute('aria-invalid', 'true');
      return;
    }
    answer = `${formatNumber(convert(v.value, b))}${to}`;
    result.textContent = answer;
    const op = direction === 'px-to-rem' ? '÷' : '×';
    formula.textContent = `${formatNumber(v.value)}${from} ${op} ${formatNumber(b)}px = ${answer}`;
  };

  const updateBatch = (b: number | null) => {
    const text = batchInput.value;
    if (text.trim() === '') {
      batchOutput.value = '';
      stats.textContent = idleStats;
      return;
    }
    if (b === null) {
      batchOutput.value = '';
      stats.textContent = 'Set a root font size above 0';
      return;
    }
    const rows = convertBatch(text, direction, b);
    batchOutput.value = formatBatch(rows);
    const bad = rows.filter((r) => r.output === null).length;
    const good = rows.length - bad;
    stats.textContent = bad
      ? `${plural(good, 'value')} converted · ${bad} not converted`
      : `${plural(good, 'value')} converted`;
  };

  /** Keep `?base=` in the address bar and on the swap link (omitted at 16). */
  const syncUrl = (b: number | null) => {
    if (b === null) return;
    const url = new URL(window.location.href);
    const target = new URL(swap.href, window.location.href);
    for (const u of [url, target]) {
      if (b === DEFAULT_BASE) u.searchParams.delete('base');
      else u.searchParams.set('base', formatNumber(b));
    }
    if (url.href !== window.location.href) history.replaceState(history.state, '', url);
    swap.href = target.pathname + target.search;
  };

  const updateAll = () => {
    const b = base();
    if (b === null) baseInput.setAttribute('aria-invalid', 'true');
    else baseInput.removeAttribute('aria-invalid');
    updateSingle(b);
    updateBatch(b);
    syncUrl(b);
  };

  // A shared link may carry the root font size: /px-to-rem-converter/?base=10
  const fromUrl = new URLSearchParams(window.location.search).get('base');
  if (fromUrl !== null) {
    const b = parseValue(fromUrl, 'px');
    if (b.ok && b.value > 0) baseInput.value = formatNumber(b.value);
  }

  /*
   * Screen readers voice what the user types but not the results it produces,
   * so results go through the shared announce() (as in the other widgets),
   * once typing pauses. The result <output> has aria-live="off" so it is not
   * read twice. Nothing is announced on page load.
   */
  const singleMessage = () =>
    valueInput.value.trim() === '' && answer === '' ? '' : answer ? `Result: ${answer}` : formula.textContent ?? '';
  const batchMessage = () => (batchInput.value.trim() === '' ? '' : `Batch: ${stats.textContent ?? ''}`);
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  const announceSoon = (message: () => string) => {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const text = message();
      if (text !== '') announce(text);
    }, ANNOUNCE_MS);
  };

  valueInput.addEventListener('input', () => {
    updateSingle(base());
    announceSoon(singleMessage);
  });
  baseInput.addEventListener('input', () => {
    updateAll();
    announceSoon(() => [singleMessage(), batchMessage()].filter((m) => m !== '').join('. '));
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  batchInput.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => updateBatch(base()), DEBOUNCE_MS);
    announceSoon(batchMessage);
  });

  bindOutputActions(single, { getText: () => answer, filename: `${to}-value.txt` });
  bindOutputActions(batch, {
    getText: () => batchOutput.value,
    filename: direction === 'px-to-rem' ? 'rem-values.txt' : 'px-values.txt',
    output: batchOutput,
  });

  updateAll();
}
