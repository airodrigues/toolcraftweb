/**
 * JSON → CSV (spec §7, json-to-csv). Custom engine, no library:
 * - input is an array of objects, or a single object (one row);
 * - nested objects are flattened to dot-notation keys, arrays are written as
 *   JSON text, null is an empty cell;
 * - the header is the union of keys in first-seen order;
 * - cells are quoted by RFC 4180 rules and rows end with CRLF.
 */
import { fail, ok, type EngineResult } from '../result';

export type CsvDelimiter = ',' | ';' | '\t';

export type JsonToCsvOptions = { delimiter: CsvDelimiter };

export type JsonToCsvResult = { csv: string; headers: string[]; rows: string[][] };

type Position = { line: number; column: number };

/** 1-based line and column of a character offset. */
function positionAt(text: string, offset: number): Position {
  const before = text.slice(0, offset);
  const lastBreak = before.lastIndexOf('\n');
  return { line: before.split('\n').length, column: offset - lastBreak };
}

/**
 * Line and column from a native JSON.parse error message: V8's
 * "at position N" (and, in newer versions, "(line L column C)") or the
 * "line L column C" form. Undefined when the message carries no position.
 */
export function jsonErrorPosition(text: string, message: string): Position | undefined {
  const lc = /line (\d+) column (\d+)/.exec(message);
  if (lc) return { line: Number(lc[1]), column: Number(lc[2]) };
  const pos = /position (\d+)/.exec(message);
  if (pos) return positionAt(text, Number(pos[1]));
  return undefined;
}

class JsonSyntaxError extends Error {
  constructor(
    message: string,
    readonly offset: number,
  ) {
    super(message);
  }
}

/**
 * Find the first syntax error in invalid JSON. Browsers word (and place)
 * JSON.parse errors differently, and Safari gives no position at all, so the
 * error shown is computed here: the same message and position everywhere.
 * Only runs after JSON.parse has already failed.
 */
function locateJsonError(text: string): { message: string; offset: number } | undefined {
  let i = 0;
  const describe = (at: number) => {
    if (at >= text.length) return 'Unexpected end of input';
    const ch = text[at]!;
    return `Unexpected character ${JSON.stringify(ch)}`;
  };
  const error = (message: string, at = i) => new JsonSyntaxError(message, at);
  const ws = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i]!)) i++;
  };

  const string = () => {
    i++; // opening quote
    while (i < text.length) {
      const ch = text[i]!;
      if (ch === '"') {
        i++;
        return;
      }
      if (ch === '\\') {
        const next = text[i + 1];
        if (next !== undefined && '"\\/bfnrt'.includes(next)) i += 2;
        else if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) i += 6;
        else throw error('Invalid escape sequence in string');
      } else if (ch < ' ') {
        throw error(ch === '\n' || ch === '\r' ? 'Unterminated string' : 'Unescaped control character in string');
      } else {
        i++;
      }
    }
    throw error('Unterminated string');
  };

  const number = () => {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m || m[0] === '-') throw error('Invalid number');
    i += m[0].length;
  };

  const literal = (word: string) => {
    if (text.startsWith(word, i)) i += word.length;
    else throw error(describe(i));
  };

  const value = (): void => {
    ws();
    const ch = text[i];
    if (ch === '{') return object();
    if (ch === '[') return array();
    if (ch === '"') return string();
    if (ch === '-' || (ch !== undefined && ch >= '0' && ch <= '9')) return number();
    if (ch === 't') return literal('true');
    if (ch === 'f') return literal('false');
    if (ch === 'n') return literal('null');
    throw error(describe(i));
  };

  const object = () => {
    i++;
    ws();
    if (text[i] === '}') {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (text[i] !== '"') {
        throw error(i >= text.length ? 'Unexpected end of input' : 'Expected a property name in double quotes');
      }
      string();
      ws();
      if (text[i] !== ':') throw error(i >= text.length ? 'Unexpected end of input' : 'Expected ":" after a property name');
      i++;
      value();
      ws();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === '}') {
        i++;
        return;
      }
      throw error(i >= text.length ? 'Unexpected end of input' : 'Expected "," or "}"');
    }
  };

  const array = () => {
    i++;
    ws();
    if (text[i] === ']') {
      i++;
      return;
    }
    for (;;) {
      value();
      ws();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === ']') {
        i++;
        return;
      }
      throw error(i >= text.length ? 'Unexpected end of input' : 'Expected "," or "]"');
    }
  };

  try {
    value();
    ws();
    if (i < text.length) throw error('Unexpected text after the JSON value');
    return undefined;
  } catch (e) {
    if (e instanceof JsonSyntaxError) return { message: e.message, offset: e.offset };
    return undefined; // e.g. RangeError on absurdly deep nesting
  }
}

/** Parse JSON, or fail with a message and a 1-based line and column. */
export function parseJson(text: string): EngineResult<unknown> {
  try {
    return ok(JSON.parse(text) as unknown);
  } catch (e) {
    const found = locateJsonError(text);
    if (found) {
      const { line, column } = positionAt(text, found.offset);
      return fail(found.message, line, column);
    }
    const message = e instanceof Error ? e.message : String(e);
    const pos = jsonErrorPosition(text, message);
    return fail(message.split('\n')[0]!, pos?.line, pos?.column);
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return JSON.stringify(v);
  return String(v);
}

/** Flatten one record into dot-notation keys (Map keeps insertion order and allows any key). */
function flatten(obj: Record<string, unknown>, prefix: string, out: Map<string, string>): void {
  for (const key of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const v = obj[key];
    if (isPlainObject(v) && Object.keys(v).length > 0) flatten(v, path, out);
    else out.set(path, isPlainObject(v) ? '' : cellText(v));
  }
}

function quote(cell: string, delimiter: CsvDelimiter): string {
  return cell.includes(delimiter) || /["\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function jsonToCsv(text: string, opts: JsonToCsvOptions): EngineResult<JsonToCsvResult> {
  if (text.trim() === '') return fail('Input is empty');
  const parsed = parseJson(text.replace(/^\uFEFF/, ''));
  if (!parsed.ok) return parsed;

  const value = parsed.value;
  let records: Record<string, unknown>[];
  if (isPlainObject(value)) {
    records = [value];
  } else if (Array.isArray(value)) {
    const bad = value.findIndex((item) => !isPlainObject(item));
    if (bad !== -1) {
      return fail(`Expected an array of objects, but item ${bad + 1} is ${describeType(value[bad])}`);
    }
    if (value.length === 0) return fail('The array is empty: there are no rows to convert');
    records = value as Record<string, unknown>[];
  } else {
    return fail(`Expected an object or an array of objects, but the input is ${describeType(value)}`);
  }

  const flat = records.map((r) => {
    const out = new Map<string, string>();
    flatten(r, '', out);
    return out;
  });
  const headerSet = new Set<string>();
  for (const row of flat) for (const key of row.keys()) headerSet.add(key);
  const headers = [...headerSet];
  const rows = flat.map((row) => headers.map((h) => row.get(h) ?? ''));

  // With a single column, an empty cell would be a blank line, which CSV
  // readers skip (and a trailing one is collapsed by the download's
  // final-newline rule), so it is written as "" to keep the row.
  const line = (cells: string[]) =>
    cells.length === 1 && cells[0] === '' ? '""' : cells.map((c) => quote(c, opts.delimiter)).join(opts.delimiter);
  const csv = [headers, ...rows].map(line).join('\r\n');
  return ok({ csv, headers, rows });
}

function describeType(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'an array';
  if (typeof v === 'string') return 'a string';
  if (typeof v === 'number') return 'a number';
  if (typeof v === 'boolean') return 'a boolean';
  return typeof v;
}
