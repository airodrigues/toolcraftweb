/**
 * Shared result type for engines that can reject their input (spec §4:
 * engines return data or an error with an optional line and column).
 */
export type EngineError = { message: string; line?: number; column?: number };

export type EngineResult<T> = { ok: true; value: T } | { ok: false; error: EngineError };

export function ok<T>(value: T): EngineResult<T> {
  return { ok: true, value };
}

export function fail<T = never>(message: string, line?: number, column?: number): EngineResult<T> {
  const error: EngineError = { message };
  if (line !== undefined) error.line = line;
  if (column !== undefined) error.column = column;
  return { ok: false, error };
}
