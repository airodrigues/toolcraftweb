import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYER,
  DEFAULT_PRESET,
  LIMITS,
  MAX_LAYERS,
  PRESETS,
  decodeLayers,
  describeLayer,
  encodeLayers,
  hexToRgb,
  isShadowLayer,
  layerToCss,
  toCssDeclaration,
  type ShadowLayer,
} from '../../../../src/engines/css/box-shadow';

const offset: ShadowLayer = { x: 4, y: 4, blur: 0, spread: 0, color: '#E4572E', opacity: 1, inset: false };
const soft: ShadowLayer = { x: 0, y: 8, blur: 24, spread: -4, color: '#000000', opacity: 0.12, inset: false };
const inner: ShadowLayer = { x: -3, y: 2, blur: 6, spread: 1, color: '#1b1a17', opacity: 0.25, inset: true };

describe('layerToCss', () => {
  it('writes x y blur spread and an rgba color', () => {
    expect(layerToCss(offset)).toBe('4px 4px 0px 0px rgba(228, 87, 46, 1)');
  });

  it('prefixes inset shadows', () => {
    expect(layerToCss(inner)).toBe('inset -3px 2px 6px 1px rgba(27, 26, 23, 0.25)');
  });

  it('keeps opacity to two decimals', () => {
    expect(layerToCss({ ...soft, opacity: 0.07 })).toBe('0px 8px 24px -4px rgba(0, 0, 0, 0.07)');
    expect(layerToCss({ ...soft, opacity: 0 })).toBe('0px 8px 24px -4px rgba(0, 0, 0, 0)');
    expect(layerToCss({ ...soft, opacity: 0.5 })).toBe('0px 8px 24px -4px rgba(0, 0, 0, 0.5)');
  });
});

describe('describeLayer', () => {
  it('labels a layer for the layer list', () => {
    expect(describeLayer(offset)).toBe('4px 4px 0px 0px · #E4572E at 100%');
    expect(describeLayer(inner)).toBe('-3px 2px 6px 1px · #1b1a17 at 25% · inset');
    expect(describeLayer({ ...soft, opacity: 0.07 })).toBe('0px 8px 24px -4px · #000000 at 7%');
  });
});

describe('hexToRgb', () => {
  it('reads #rrggbb in either case', () => {
    expect(hexToRgb('#E4572E')).toEqual([228, 87, 46]);
    expect(hexToRgb('#e4572e')).toEqual([228, 87, 46]);
    expect(hexToRgb('#ffffff')).toEqual([255, 255, 255]);
  });

  it('rejects anything else', () => {
    for (const s of ['E4572E', '#fff', '#e4572e0', '#gggggg', 'red', '', '#e4572e;']) expect(hexToRgb(s), s).toBeNull();
  });
});

describe('toCssDeclaration', () => {
  it('is none for no layers', () => {
    expect(toCssDeclaration([])).toBe('box-shadow: none;');
  });

  it('joins layers with a comma and a space, first layer first', () => {
    expect(toCssDeclaration([offset, inner])).toBe(
      'box-shadow: 4px 4px 0px 0px rgba(228, 87, 46, 1), inset -3px 2px 6px 1px rgba(27, 26, 23, 0.25);',
    );
  });
});

describe('encodeLayers / decodeLayers', () => {
  it('round-trips layers exactly', () => {
    const L = [offset, soft, inner];
    expect(decodeLayers(encodeLayers(L))).toEqual(L);
  });

  it('round-trips every preset', () => {
    for (const p of PRESETS) expect(decodeLayers(encodeLayers(p.layers)), p.name).toEqual(p.layers);
  });

  it('round-trips the range limits', () => {
    const L: ShadowLayer[] = [
      { x: -100, y: 100, blur: 200, spread: -100, color: '#000000', opacity: 0, inset: true },
      { x: 100, y: -100, blur: 0, spread: 100, color: '#FFFFFF', opacity: 1, inset: false },
    ];
    expect(decodeLayers(encodeLayers(L))).toEqual(L);
  });

  it('is compact and URL-safe', () => {
    const s = encodeLayers([offset, inner]);
    expect(s).toBe('4.4.0.0.E4572E.100.0_-3.2.6.1.1b1a17.25.1');
    expect(encodeURIComponent(s)).toBe(s);
    expect(new URLSearchParams({ s }).toString()).toBe(`s=${s}`);
  });

  it('encodes no layers as "none", and back', () => {
    expect(encodeLayers([])).toBe('none');
    expect(decodeLayers('none')).toEqual([]);
  });

  it('returns null on garbage', () => {
    for (const s of [
      '%%%',
      '',
      ' ',
      'none_none',
      '4.4.0.0.E4572E.100',
      '4.4.0.0.E4572E.100.0.0',
      '4.4.0.0.E4572E.100.2',
      '4.4.0.0.#E4572E.100.0',
      '4.4.0.0.E4572.100.0',
      '4.4.0.0.red.100.0',
      '4.4.0.0.E4572E.100.0_',
      '_4.4.0.0.E4572E.100.0',
      '4.4.0.0.E4572E.100.0__4.4.0.0.E4572E.100.0',
      '4.4.0.0.E4572E.100.0 ',
      '4.5.4.0.0.E4572E.100.0',
      '4.4.0.0.E4572E.1e2.0',
      '4.4.0.0.E4572E.0x10.0',
      'NaN.4.0.0.E4572E.100.0',
      'Infinity.4.0.0.E4572E.100.0',
      '4.4.-0.0.E4572E.100.0',
      '-0.4.0.0.E4572E.100.0',
      '04.4.0.0.E4572E.100.0',
      '4.4.0.0.E4572E.050.0',
      '+4.4.0.0.E4572E.100.0',
      '4.4.0.0.E4572E;color:red.100.0',
      '<script>.4.0.0.E4572E.100.0',
    ]) {
      expect(decodeLayers(s), JSON.stringify(s)).toBeNull();
    }
  });

  it('rejects values outside the slider ranges', () => {
    const at = (field: string) => {
      const parts = ['4', '4', '0', '0', 'E4572E', '100', '0'];
      const i = ['x', 'y', 'blur', 'spread', 'color', 'opacity', 'inset'].indexOf(field);
      return (v: string) => {
        parts[i] = v;
        return parts.join('.');
      };
    };
    expect(decodeLayers(at('x')('101'))).toBeNull();
    expect(decodeLayers(at('x')('-101'))).toBeNull();
    expect(decodeLayers(at('y')('101'))).toBeNull();
    expect(decodeLayers(at('y')('-101'))).toBeNull();
    expect(decodeLayers(at('blur')('201'))).toBeNull();
    expect(decodeLayers(at('blur')('-1'))).toBeNull();
    expect(decodeLayers(at('spread')('101'))).toBeNull();
    expect(decodeLayers(at('spread')('-101'))).toBeNull();
    expect(decodeLayers(at('opacity')('101'))).toBeNull();
    expect(decodeLayers(at('opacity')('-1'))).toBeNull();
    expect(decodeLayers(at('x')('99999999999999999999'))).toBeNull();
    // In range is fine.
    expect(decodeLayers(at('blur')('200'))).not.toBeNull();
    expect(decodeLayers(at('x')('-100'))).not.toBeNull();
  });

  it('caps the number of layers', () => {
    const one = '1.1.1.1.000000.10.0';
    expect(decodeLayers(Array(MAX_LAYERS).fill(one).join('_'))).toHaveLength(MAX_LAYERS);
    expect(decodeLayers(Array(MAX_LAYERS + 1).fill(one).join('_'))).toBeNull();
    expect(decodeLayers(Array(10_000).fill(one).join('_'))).toBeNull();
  });

  it('rejects non-strings', () => {
    expect(decodeLayers(null as unknown as string)).toBeNull();
    expect(decodeLayers(42 as unknown as string)).toBeNull();
  });

  it('decoded layers are always valid layers', () => {
    const L = decodeLayers('-100.100.200.-100.aBcDeF.0.1')!;
    expect(L).toEqual([{ x: -100, y: 100, blur: 200, spread: -100, color: '#aBcDeF', opacity: 0, inset: true }]);
    expect(L.every(isShadowLayer)).toBe(true);
  });
});

describe('isShadowLayer', () => {
  it('accepts layers inside the limits', () => {
    expect(isShadowLayer(offset)).toBe(true);
    expect(isShadowLayer(DEFAULT_LAYER)).toBe(true);
  });

  it('rejects out-of-range, non-integer or malformed fields', () => {
    for (const bad of [
      { ...offset, x: 101 },
      { ...offset, y: -101 },
      { ...offset, blur: -1 },
      { ...offset, blur: 201 },
      { ...offset, spread: 100.5 },
      { ...offset, x: Number.NaN },
      { ...offset, x: Infinity },
      { ...offset, x: '4' },
      { ...offset, opacity: 1.01 },
      { ...offset, opacity: -0.01 },
      { ...offset, opacity: 0.123 },
      { ...offset, color: 'red' },
      { ...offset, color: '#fff' },
      { ...offset, color: '#e4572e;background:url(x)' },
      { ...offset, inset: 'true' },
      null,
      'layer',
    ]) {
      expect(isShadowLayer(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('LIMITS match the slider ranges in the brief', () => {
    expect(LIMITS).toEqual({
      x: { min: -100, max: 100 },
      y: { min: -100, max: 100 },
      blur: { min: 0, max: 200 },
      spread: { min: -100, max: 100 },
    });
  });
});

describe('PRESETS', () => {
  it('has the six named presets, each with valid layers', () => {
    expect(PRESETS.map((p) => p.name)).toEqual([
      'Workshop offset',
      'Soft',
      'Layered',
      'Inner',
      'Neumorphic light',
      'Glow',
    ]);
    for (const p of PRESETS) {
      expect(p.layers.length, p.name).toBeGreaterThan(0);
      expect(p.layers.length, p.name).toBeLessThanOrEqual(MAX_LAYERS);
      expect(p.layers.every(isShadowLayer), p.name).toBe(true);
    }
  });

  it('the default preset is one of them', () => {
    expect(PRESETS.some((p) => p.name === DEFAULT_PRESET)).toBe(true);
  });

  it('Workshop offset is the site’s own 4px 4px accent shadow', () => {
    expect(toCssDeclaration(PRESETS[0]!.layers)).toBe('box-shadow: 4px 4px 0px 0px rgba(228, 87, 46, 1);');
  });

  it('Inner is inset; the others are not', () => {
    for (const p of PRESETS) {
      expect(p.layers.some((l) => l.inset), p.name).toBe(p.name === 'Inner');
    }
  });
});
