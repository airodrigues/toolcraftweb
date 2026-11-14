/**
 * CSV → JSON (spec §7, csv-to-json) on Papa Parse. The widget loads this
 * module with a dynamic import(), so Papa Parse is never in the initial bundle.
 */
import Papa from 'papaparse';
import { fail, ok, type EngineResult } from '../result';

export type CsvInputDelimiter = ',' | ';' | '\t' | '|';

export type CsvToJsonOptions = {
  /** First row holds the column names: rows become objects. Otherwise rows are arrays. */
  header: boolean;
  /** Numbers, true/false and empty cells (null) instead of strings. */
  inferTypes: boolean;
  /** Omit to detect it from the input. */
  delimiter?: CsvInputDelimiter;
};

export type CsvToJsonResult = { data: unknown[]; detectedDelimiter: string };

/**
 * 1-based line of the quote that opens a field and is never closed, or
 * undefined. Papa Parse reports the row, not the line, and a row can span
 * several lines.
 */
function unclosedQuoteLine(text: string, delimiter: string): number | undefined {
  let line = 1;
  let atFieldStart = true;
  let openedAt: number | undefined;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (openedAt !== undefined) {
      if (ch === '"') {
        if (text[i + 1] === '"') i++;
        else openedAt = undefined;
      } else if (ch === '\n') {
        line++;
      }
      continue;
    }
    if (ch === '"' && atFieldStart) {
      openedAt = line;
      atFieldStart = false;
    } else if (ch === '\n') {
      line++;
      atFieldStart = true;
    } else if (ch === '\r') {
      atFieldStart = true;
    } else {
      atFieldStart = text.startsWith(delimiter, i);
      if (atFieldStart) i += delimiter.length - 1;
    }
  }
  return openedAt;
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * Type inference for one cell. Deliberately narrower than Papa Parse's
 * `dynamicTyping`, which turns empty cells into null, strips leading zeros
 * (`02134` → 2134) and turns ISO timestamps into Date objects:
 * - `true` / `false` in any letter case → boolean;
 * - a plain decimal number (no leading zeros, no spaces, no thousands
 *   separators) → number, unless it is an integer too large to keep exactly;
 * - everything else, including empty cells, stays a string.
 */
export function inferCell(cell: string): string | number | boolean {
  const lower = cell.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (NUMBER.test(cell)) {
    const n = Number(cell);
    if (!Number.isFinite(n)) return cell;
    if (/^-?\d+$/.test(cell) && !Number.isSafeInteger(n)) return cell;
    return n;
  }
  return cell;
}

function inferRow(row: unknown): unknown {
  if (Array.isArray(row)) return row.map((c) => (typeof c === 'string' ? inferCell(c) : c));
  if (row && typeof row === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) out[k] = typeof v === 'string' ? inferCell(v) : v;
    return out;
  }
  return row;
}

export function csvToJson(text: string, opts: CsvToJsonOptions): EngineResult<CsvToJsonResult> {
  const input = text.replace(/^\uFEFF/, ''); // Excel's UTF-8 BOM would end up in the first header
  if (input.trim() === '') return fail('Input is empty');

  const result = Papa.parse<unknown>(input, {
    header: opts.header,
    dynamicTyping: false, // see inferCell
    skipEmptyLines: 'greedy',
    delimiter: opts.delimiter ?? '', // '' = auto-detect, among the four the widget offers
    delimitersToGuess: [',', ';', '\t', '|'],
    // Papa Parse builds each row with `row[header] = value`; for `__proto__`
    // that sets the row's prototype and the column is lost. Rename it the
    // way a duplicate is renamed (`name` → `name_1`) so no value is dropped.
    transformHeader: (h: string) => (h === '__proto__' ? '__proto___1' : h),
  });
  const delimiter = result.meta.delimiter;

  const missing = result.errors.find((e) => e.code === 'MissingQuotes');
  if (missing) {
    const line = unclosedQuoteLine(input, delimiter);
    if (line !== undefined) return fail('A quoted field is never closed: add the missing closing quote (")', line);
    // Papa Parse also reports a field such as `"x"y`, whose closing quote is
    // followed by more text, as unterminated.
    const at = typeof missing.index === 'number' ? missing.index : undefined;
    return fail(
      'Malformed quoted field: a closing quote must be followed by the delimiter or a line break (write a quote inside a field as "")',
      at === undefined ? undefined : input.slice(0, at).split('\n').length,
    );
  }

  const data = opts.inferTypes ? result.data.map(inferRow) : result.data;
  return ok({ data, detectedDelimiter: delimiter });
}
