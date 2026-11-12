import { describe, expect, it } from 'vitest';
import { slugify, slugifyLines } from '../../../../src/engines/text/slugify';

describe('slugify', () => {
  it('strips diacritics and transliterates special letters', () => {
    expect(slugify('Ação Über straße — 2026!')).toBe('acao-uber-strasse-2026');
    expect(slugify('Æble Øl Œuvre Đak Łódź')).toBe('aeble-ol-oeuvre-dak-lodz');
  });

  it('trims and collapses separators', () => {
    expect(slugify('  --Hello__World--  ')).toBe('hello-world');
  });

  it('supports the underscore separator', () => {
    expect(slugify('Hello World', { separator: '_' })).toBe('hello_world');
  });

  it('can keep the original case', () => {
    expect(slugify('ABC', { lowercase: false })).toBe('ABC');
    expect(slugify('Straße Æ', { lowercase: false })).toBe('Strasse-AE');
  });

  it('drops emoji and symbols', () => {
    expect(slugify('🔥 fire')).toBe('fire');
    expect(slugify('🔥')).toBe('');
  });

  it('expands compatibility characters such as ligatures', () => {
    expect(slugify('ﬁle')).toBe('file');
  });

  it('transliterates Latin letters that do not decompose', () => {
    expect(slugify('Kırmızı')).toBe('kirmizi');
    expect(slugify('Ðað Þór')).toBe('dad-thor');
    expect(slugify('Ħamrun')).toBe('hamrun');
    expect(slugify('Ŋaŋ')).toBe('nan');
    expect(slugify('ĸŧŦ', { lowercase: false })).toBe('ktT');
  });

  it('drops apostrophes instead of splitting words on them', () => {
    expect(slugify("Don't Panic")).toBe('dont-panic');
    expect(slugify('It’s the user’s choice')).toBe('its-the-users-choice');
    expect(slugify('Hawaiʻi ʼokina')).toBe('hawaii-okina');
    expect(slugify("'Quoted' title")).toBe('quoted-title');
  });
});

describe('slugifyLines', () => {
  it('slugifies each line and keeps blank lines, so rows stay aligned', () => {
    expect(slugifyLines('A B\n\nC D')).toBe('a-b\n\nc-d');
    expect(slugifyLines('A B\r\nC D', { separator: '_' })).toBe('a_b\nc_d');
  });

  it('gives an empty line for a line with nothing to keep', () => {
    expect(slugifyLines('🔥\nok')).toBe('\nok');
  });
});
