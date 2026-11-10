import { describe, expect, it } from 'vitest';
import { fail, ok } from '../../../src/engines/result';

describe('engine result helpers', () => {
  it('ok wraps a value', () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
  });

  it('fail carries a message and an optional position', () => {
    expect(fail('bad')).toEqual({ ok: false, error: { message: 'bad' } });
    expect(fail('bad', 3, 7)).toEqual({ ok: false, error: { message: 'bad', line: 3, column: 7 } });
  });
});
