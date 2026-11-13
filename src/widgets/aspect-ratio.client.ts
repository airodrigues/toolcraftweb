/**
 * Client controller for AspectRatio.astro. Imports the engines and UI helpers
 * only (never src/data, which would bundle Zod). The ratio and size are
 * shareable as `?w=&h=&ratio=`.
 */
import {
  describeRatio,
  describeSize,
  parseRatio,
  reduceRatio,
  solveDimensions,
  type Ratio,
} from '../engines/css/aspect-ratio';
import { formatNumber, parseValue } from '../engines/css/px-rem';
import { bindOutputActions } from '../lib/client/ui';

/** The preview frame is 3:1; wider ratios fill its width, the rest its height. */
const FRAME_RATIO = 3;

/** A number above 0 typed in a field (a px suffix is allowed), or null. */
function positive(input: HTMLInputElement): number | null {
  const v = parseValue(input.value, 'px');
  return v.ok && v.value > 0 ? v.value : null;
}

function mark(input: HTMLInputElement, valid: boolean): void {
  if (valid) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
}

const label = (r: Ratio) => `${r.w}:${r.h}`;

export function mountAspectRatio(root: HTMLElement): void {
  const field = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-field="${name}"]`)!;
  const ratioW = field<HTMLInputElement>('ratio-w');
  const ratioH = field<HTMLInputElement>('ratio-h');
  const width = field<HTMLInputElement>('width');
  const height = field<HTMLInputElement>('height');
  const preview = field<HTMLElement>('preview');
  const previewLabel = field<HTMLElement>('preview-label');
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const reduceW = field<HTMLInputElement>('reduce-w');
  const reduceH = field<HTMLInputElement>('reduce-h');
  const reduced = field<HTMLOutputElement>('reduced');
  const useRatio = root.querySelector<HTMLButtonElement>('[data-action="use-ratio"]')!;
  const idleReduced = reduced.textContent ?? '';

  /** The side the user set last; the other one is solved. */
  let driver: 'width' | 'height' = 'width';
  let css = '';
  let found: Ratio | null = null;

  const ratio = (): Ratio | null => {
    const w = positive(ratioW);
    const h = positive(ratioH);
    mark(ratioW, w !== null || ratioW.value.trim() === '');
    mark(ratioH, h !== null || ratioH.value.trim() === '');
    return w !== null && h !== null ? { w, h } : null;
  };

  const drawPreview = (r: Ratio) => {
    const wide = r.w / r.h >= FRAME_RATIO;
    preview.style.aspectRatio = `${r.w} / ${r.h}`;
    preview.style.width = wide ? '100%' : 'auto';
    preview.style.height = wide ? 'auto' : '100%';
    previewLabel.textContent = label(reduceRatio(r.w, r.h));
  };

  const syncUrl = (r: Ratio, w: number, h: number) => {
    const url = new URL(window.location.href);
    url.searchParams.set('w', formatNumber(w));
    url.searchParams.set('h', formatNumber(h));
    url.searchParams.set('ratio', `${formatNumber(r.w)}:${formatNumber(r.h)}`);
    if (url.href !== window.location.href) history.replaceState(history.state, '', url);
  };

  /** Solve the side the user did not set, then refresh the preview and status. */
  const solve = (updateUrl: boolean) => {
    const r = ratio();
    const known = driver === 'width' ? positive(width) : positive(height);
    const knownInput = driver === 'width' ? width : height;
    mark(knownInput, known !== null || knownInput.value.trim() === '');
    css = '';
    if (!r) {
      stats.textContent = 'Enter a ratio with two numbers above 0, e.g. 16 and 9';
      return;
    }
    drawPreview(r);
    const simple = reduceRatio(r.w, r.h);
    css = `aspect-ratio: ${simple.w} / ${simple.h};`;
    if (known === null) {
      stats.textContent = `Ratio ${label(simple)} · enter a width or a height`;
      return;
    }
    const size = solveDimensions(r, driver === 'width' ? { width: known } : { height: known });
    const solvedInput = driver === 'width' ? height : width;
    solvedInput.value = String(driver === 'width' ? size.height : size.width);
    mark(solvedInput, true);
    stats.textContent = describeSize(r, driver === 'width' ? { width: known } : { height: known });
    if (updateUrl) syncUrl(r, size.width, size.height);
  };

  const findRatio = () => {
    const w = positive(reduceW);
    const h = positive(reduceH);
    mark(reduceW, w !== null || reduceW.value.trim() === '');
    mark(reduceH, h !== null || reduceH.value.trim() === '');
    found = null;
    useRatio.hidden = true;
    if (w === null || h === null) {
      reduced.textContent = idleReduced;
      return;
    }
    found = reduceRatio(w, h);
    reduced.textContent = describeRatio(w, h);
    useRatio.hidden = false;
  };

  // Shared links: ?ratio=16:9&w=1280&h=720. The ratio wins; then w, else h, is the known side.
  const params = new URLSearchParams(window.location.search);
  const qRatio = parseRatio(params.get('ratio') ?? '');
  const qW = parseValue(params.get('w') ?? '', 'px');
  const qH = parseValue(params.get('h') ?? '', 'px');
  const w0 = qW.ok && qW.value > 0 ? qW.value : null;
  const h0 = qH.ok && qH.value > 0 ? qH.value : null;
  const startRatio = qRatio ?? (w0 !== null && h0 !== null ? reduceRatio(w0, h0) : null);
  if (startRatio) {
    ratioW.value = formatNumber(startRatio.w);
    ratioH.value = formatNumber(startRatio.h);
  }
  if (w0 !== null) {
    width.value = formatNumber(w0);
    driver = 'width';
  } else if (h0 !== null) {
    height.value = formatNumber(h0);
    driver = 'height';
  }

  ratioW.addEventListener('input', () => solve(true));
  ratioH.addEventListener('input', () => solve(true));
  width.addEventListener('input', () => {
    driver = 'width';
    solve(true);
  });
  height.addEventListener('input', () => {
    driver = 'height';
    solve(true);
  });
  reduceW.addEventListener('input', findRatio);
  reduceH.addEventListener('input', findRatio);
  useRatio.addEventListener('click', () => {
    if (!found) return;
    ratioW.value = String(found.w);
    ratioH.value = String(found.h);
    const w = positive(reduceW);
    if (w !== null) {
      width.value = formatNumber(w);
      driver = 'width';
    }
    solve(true);
    ratioW.focus();
  });

  bindOutputActions(root, { getText: () => css, filename: 'aspect-ratio.css' });

  solve(startRatio !== null || w0 !== null || h0 !== null);
  findRatio();
}
