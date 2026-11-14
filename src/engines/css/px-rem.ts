/**
 * px ↔ rem (spec §7): rem = px ÷ root font size, px = rem × root font size.
 * Pure functions, shared by px-to-rem-converter and rem-to-px-converter.
 */
import { fail, ok, type EngineResult } from '../result';

export type Unit = 'px' | 'rem';
export type Direction = 'px-to-rem' | 'rem-to-px';

/** A number with an optional px or rem suffix, any case, spaces allowed before the unit. */
const NUMBER = /^(-?(?:\d+(?:\.\d*)?|\.\d+))\s*(px|rem)?$/i;

function parse(input: string): { value: number; unit?: Unit } | null {
  let s = input.trim();
  // A decimal comma (12,5) counts as a dot, but only when there is one comma and no dot.
  if (!s.includes('.') && s.split(',').length === 2) s = s.replace(',', '.');
  const m = NUMBER.exec(s);
  if (!m) return null;
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return null;
  const unit = m[2]?.toLowerCase() as Unit | undefined;
  return unit ? { value, unit } : { value };
}

/** `12`, ` 1.5 `, `12,5`, `12px`, `1.5rem`, `-2` → the number; anything else → null. */
export function parseNumber(input: string): number | null {
  return parse(input)?.value ?? null;
}

/**
 * Parse a value typed into a converter whose input unit is `unit`. A bare
 * number or one with that unit is accepted; the other unit is rejected, so
 * "1.5rem" on the px → rem converter is not silently read as 1.5px.
 */
export function parseValue(input: string, unit: Unit): EngineResult<number> {
  const p = parse(input);
  if (!p) return fail('Not a number');
  if (p.unit && p.unit !== unit) return fail(`Already in ${p.unit}`);
  return ok(p.value);
}

/** At most 4 decimals, trailing zeros trimmed, never `-0`. */
export function formatNumber(n: number): string {
  const s = String(Number(n.toFixed(4)));
  return s === '-0' ? '0' : s;
}

function checkBase(base: number): void {
  if (!Number.isFinite(base) || base <= 0) throw new RangeError('The root font size must be a number above 0');
}

export function pxToRem(px: number, base: number): number {
  checkBase(base);
  return px / base;
}

export function remToPx(rem: number, base: number): number {
  checkBase(base);
  return rem * base;
}

export type BatchRow = { input: string; output: string | null; error?: string };

/** Convert one value per line. Blank lines are skipped; inputs are trimmed. */
export function convertBatch(text: string, direction: Direction, base: number): BatchRow[] {
  const [from, to]: [Unit, Unit] = direction === 'px-to-rem' ? ['px', 'rem'] : ['rem', 'px'];
  const convert = direction === 'px-to-rem' ? pxToRem : remToPx;
  const rows: BatchRow[] = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const input = line.trim();
    if (input === '') continue;
    const r = parseValue(input, from);
    rows.push(
      r.ok
        ? { input, output: `${formatNumber(convert(r.value, base))}${to}` }
        : { input, output: null, error: r.error.message },
    );
  }
  return rows;
}

/** Batch output text: one result per line; a line that failed becomes a CSS comment, so the text stays pasteable. */
export function formatBatch(rows: BatchRow[]): string {
  return rows.map((r) => r.output ?? `/* ${r.input}: ${r.error} */`).join('\n');
}
