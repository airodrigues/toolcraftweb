import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatUuid, generateUuids, uuidFromBytes } from '../../../../src/engines/text/uuid';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PLAIN = { uppercase: false, hyphens: true, braces: false };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('generateUuids', () => {
  it('returns unique v4 UUIDs', () => {
    const ids = generateUuids(5, PLAIN);
    expect(ids).toHaveLength(5);
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(5);
  });

  it('is unique over a larger sample', () => {
    expect(new Set(generateUuids(1000, PLAIN)).size).toBe(1000);
  });

  it('clamps the count to 1..1000', () => {
    expect(generateUuids(5000, PLAIN)).toHaveLength(1000);
    expect(generateUuids(0, PLAIN)).toHaveLength(1);
    expect(generateUuids(-3, PLAIN)).toHaveLength(1);
    expect(generateUuids(Number.NaN, PLAIN)).toHaveLength(1);
    expect(generateUuids(2.9, PLAIN)).toHaveLength(2);
  });

  it('formats uppercase, without hyphens, in braces', () => {
    for (const id of generateUuids(3, { uppercase: true, hyphens: false, braces: true })) {
      expect(id).toMatch(/^\{[0-9A-F]{32}\}$/);
    }
  });

  it('falls back to getRandomValues when randomUUID is missing', () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    const ids = generateUuids(20, PLAIN);
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(20);
  });
});

describe('uuidFromBytes', () => {
  it('sets the version and variant bits', () => {
    expect(uuidFromBytes(new Uint8Array(16).fill(0xff))).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(uuidFromBytes(new Uint8Array(16))).toBe('00000000-0000-4000-8000-000000000000');
  });
});

describe('formatUuid', () => {
  it('applies each option independently', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(formatUuid(id, PLAIN)).toBe(id);
    expect(formatUuid(id, { ...PLAIN, uppercase: true })).toBe('0F8FAD5B-D9CB-469F-A165-70867728950E');
    expect(formatUuid(id, { ...PLAIN, hyphens: false })).toBe('0f8fad5bd9cb469fa16570867728950e');
    expect(formatUuid(id, { ...PLAIN, braces: true })).toBe('{0f8fad5b-d9cb-469f-a165-70867728950e}');
  });
});
