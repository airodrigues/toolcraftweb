/**
 * Aspect ratios (spec §7): reduce W×H to its simplest ratio, solve the missing
 * side for a ratio, and name the nearest common ratio. Pure functions, shared
 * by the three aspect-ratio pages.
 */
import { formatNumber } from './px-rem';

export type Ratio = { w: number; h: number };

/** Ratios `nearestCommonRatio` can name, in the order they are checked. */
export const COMMON_RATIOS = ['1:1', '4:3', '3:2', '16:10', '16:9', '21:9', '9:16', '4:5', '2:3', '3:4'] as const;
export type CommonRatio = (typeof COMMON_RATIOS)[number];

/** How far (relative) a ratio may be from a common one and still be named after it. */
const TOLERANCE = 0.01;
const MAX_DECIMALS = 6;

function checkPositive(...values: number[]): void {
  for (const v of values) {
    if (!Number.isFinite(v) || v <= 0) throw new RangeError('Width and height must be numbers above 0');
  }
}

function decimals(n: number): number {
  const s = String(n);
  if (s.includes('e')) return MAX_DECIMALS;
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : Math.min(s.length - dot - 1, MAX_DECIMALS);
}

function gcd(a: number, b: number): number {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

/** Simplest whole-number ratio: 1920×1080 → 16:9, 2.35×1 → 47:20. Throws RangeError unless both are > 0. */
export function reduceRatio(w: number, h: number): Ratio {
  checkPositive(w, h);
  const scale = 10 ** Math.max(decimals(w), decimals(h));
  const W = Math.round(w * scale);
  const H = Math.round(h * scale);
  const d = gcd(W, H);
  return { w: W / d, h: H / d };
}

/** The other side for a ratio and one known side, rounded to a whole pixel. */
export function solveDimensions(
  ratio: Ratio,
  known: { width: number } | { height: number },
): { width: number; height: number } {
  checkPositive(ratio.w, ratio.h);
  if ('width' in known) {
    checkPositive(known.width);
    return { width: known.width, height: Math.round((known.width * ratio.h) / ratio.w) };
  }
  checkPositive(known.height);
  return { width: Math.round((known.height * ratio.w) / ratio.h), height: known.height };
}

/** The common ratio closest to w:h, if it is within 1%; otherwise null. */
export function nearestCommonRatio(w: number, h: number): CommonRatio | null {
  checkPositive(w, h);
  const r = w / h;
  let best: CommonRatio | null = null;
  let bestDiff = Infinity;
  for (const name of COMMON_RATIOS) {
    const [cw, ch] = name.split(':').map(Number) as [number, number];
    const diff = Math.abs(r - cw / ch) / (cw / ch);
    if (diff <= TOLERANCE && diff < bestDiff) {
      best = name;
      bestDiff = diff;
    }
  }
  return best;
}

const RATIO = /^(\d+(?:\.\d+)?)\s*[:/xX×]\s*(\d+(?:\.\d+)?)$/;

/** `16:9`, `4/3`, `21x9`, `2.35:1` → { w, h }; null for anything else or a zero side. */
export function parseRatio(input: string): Ratio | null {
  const m = RATIO.exec(input.trim());
  if (!m) return null;
  const w = Number(m[1]);
  const h = Number(m[2]);
  return w > 0 && h > 0 ? { w, h } : null;
}

const ratioLabel = (r: Ratio) => `${r.w}:${r.h}`;

/**
 * The status line for a solved size: "1000 × 563 px · ratio 16:9", plus
 * "· height rounded from 562.5" when the solved side is not a whole pixel.
 */
export function describeSize(ratio: Ratio, known: { width: number } | { height: number }): string {
  const size = solveDimensions(ratio, known);
  const simple = reduceRatio(ratio.w, ratio.h);
  let text = `${formatNumber(size.width)} × ${formatNumber(size.height)} px · ratio ${ratioLabel(simple)}`;
  const [side, exact, solved] =
    'width' in known
      ? (['height', (known.width * ratio.h) / ratio.w, size.height] as const)
      : (['width', (known.height * ratio.w) / ratio.h, size.width] as const);
  if (exact !== solved) text += ` · ${side} rounded from ${formatNumber(exact)}`;
  return text;
}

/** "1366 × 768 = 683:384 (1.7786:1) ≈ 16:9": simplest ratio, decimal, and the nearest common ratio when it differs. */
export function describeRatio(w: number, h: number): string {
  const simple = ratioLabel(reduceRatio(w, h));
  const common = nearestCommonRatio(w, h);
  let text = `${formatNumber(w)} × ${formatNumber(h)} = ${simple} (${formatNumber(w / h)}:1)`;
  if (common && common !== simple) text += ` ≈ ${common}`;
  return text;
}
