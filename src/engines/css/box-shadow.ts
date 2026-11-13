/**
 * CSS box-shadow (spec §7): layers → a `box-shadow` declaration, presets, and
 * a compact, URL-safe encoding for the shareable `?s=` parameter. Pure
 * functions, no DOM.
 *
 * `?s=` is untrusted input, so `decodeLayers` accepts only the canonical form
 * that `encodeLayers` writes and returns layers that pass `isShadowLayer`:
 * whole numbers inside the slider ranges, `#rrggbb` colors, opacity in
 * hundredths from 0 to 1, a boolean inset and at most MAX_LAYERS layers.
 */

export type ShadowLayer = {
  x: number;
  y: number;
  blur: number;
  spread: number;
  /** `#rrggbb` */
  color: string;
  /** 0..1, in steps of 0.01 */
  opacity: number;
  inset: boolean;
};

/** Slider ranges in px. Every value is a whole number. */
export const LIMITS = {
  x: { min: -100, max: 100 },
  y: { min: -100, max: 100 },
  blur: { min: 0, max: 200 },
  spread: { min: -100, max: 100 },
} as const;

export type LengthField = keyof typeof LIMITS;

/** The most layers the generator holds, and the most a shared link may carry. */
export const MAX_LAYERS = 10;

/** What "Add layer" appends. */
export const DEFAULT_LAYER: ShadowLayer = {
  x: 0,
  y: 4,
  blur: 12,
  spread: 0,
  color: '#000000',
  opacity: 0.2,
  inset: false,
};

const HEX = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/;

/** `#e4572e` → [228, 87, 46]; null for anything but `#rrggbb`. */
export function hexToRgb(hex: string): [number, number, number] | null {
  const m = typeof hex === 'string' ? HEX.exec(hex) : null;
  if (!m) return null;
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

const isWhole = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Opacity in hundredths: 0, 0.01 … 1 (float noise such as 0.07 is fine). */
const isOpacity = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-9;

/** True when `v` is a layer the generator can show and encode. */
export function isShadowLayer(v: unknown): v is ShadowLayer {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  return (
    (Object.keys(LIMITS) as LengthField[]).every((k) => isWhole(l[k], LIMITS[k].min, LIMITS[k].max)) &&
    typeof l.color === 'string' &&
    HEX.test(l.color) &&
    isOpacity(l.opacity) &&
    typeof l.inset === 'boolean'
  );
}

/** Opacity as CSS writes it: 1, 0.5, 0.07. */
const formatOpacity = (o: number) => String(Math.round(o * 100) / 100);

/** The layer's color with its opacity: `rgba(228, 87, 46, 1)`. */
export function layerColor(l: ShadowLayer): string {
  const [r, g, b] = hexToRgb(l.color) ?? [0, 0, 0];
  return `rgba(${r}, ${g}, ${b}, ${formatOpacity(l.opacity)})`;
}

/** `4px 4px 0px 0px rgba(228, 87, 46, 1)`, prefixed with `inset ` for inner shadows. */
export function layerToCss(l: ShadowLayer): string {
  const css = `${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${layerColor(l)}`;
  return l.inset ? `inset ${css}` : css;
}

/** A short label for a layer in the layer list: `4px 4px 0px 0px · #E4572E at 100%`, plus ` · inset`. */
export function describeLayer(l: ShadowLayer): string {
  const pct = Math.round(l.opacity * 100);
  return `${l.x}px ${l.y}px ${l.blur}px ${l.spread}px · ${l.color} at ${pct}%${l.inset ? ' · inset' : ''}`;
}

/** The value of `box-shadow`: the layers joined with `, `, or `none`. */
export function toCssValue(layers: ShadowLayer[]): string {
  return layers.length === 0 ? 'none' : layers.map(layerToCss).join(', ');
}

/** `box-shadow: <l1>, <l2>;`, or `box-shadow: none;` without layers. The first layer is drawn on top. */
export function toCssDeclaration(layers: ShadowLayer[]): string {
  return `box-shadow: ${toCssValue(layers)};`;
}

/*
 * Encoding: layers joined by `_`; each layer is seven fields joined by `.`:
 *   x . y . blur . spread . rrggbb . opacity×100 . inset(0|1)
 * e.g. `4.4.0.0.E4572E.100.0`. Only unreserved URL characters, so it needs no
 * escaping. No layers is `none`.
 */
const NONE = 'none';
const INT = '(0|-?[1-9]\\d{0,2})';
const LAYER = new RegExp(`^${INT}\\.${INT}\\.${INT}\\.${INT}\\.([0-9a-fA-F]{6})\\.(0|[1-9]\\d{0,2})\\.([01])$`);
/** Longest possible layer is `-100.-100.200.-100.ffffff.100.1` (31 characters). */
const MAX_ENCODED = MAX_LAYERS * 32;

/** A compact, URL-safe form of the layers for `?s=`. */
export function encodeLayers(layers: ShadowLayer[]): string {
  if (layers.length === 0) return NONE;
  return layers
    .map((l) =>
      [
        Math.round(l.x) || 0,
        Math.round(l.y) || 0,
        Math.round(l.blur) || 0,
        Math.round(l.spread) || 0,
        l.color.slice(1),
        Math.round(l.opacity * 100) || 0,
        l.inset ? 1 : 0,
      ].join('.'),
    )
    .join('_');
}

/** The layers in an `encodeLayers` string, or null if anything in it is malformed or out of range. */
export function decodeLayers(s: string): ShadowLayer[] | null {
  if (typeof s !== 'string' || s.length === 0 || s.length > MAX_ENCODED) return null;
  if (s === NONE) return [];
  const parts = s.split('_');
  if (parts.length > MAX_LAYERS) return null;
  const layers: ShadowLayer[] = [];
  for (const part of parts) {
    const m = LAYER.exec(part);
    if (!m) return null;
    const layer: ShadowLayer = {
      x: Number(m[1]),
      y: Number(m[2]),
      blur: Number(m[3]),
      spread: Number(m[4]),
      color: `#${m[5]}`,
      opacity: Number(m[6]) / 100,
      inset: m[7] === '1',
    };
    if (!isShadowLayer(layer)) return null;
    layers.push(layer);
  }
  return layers;
}

/** The preset the generator starts with when the address has no `?s=`. */
export const DEFAULT_PRESET = 'Soft';

const layer = (x: number, y: number, blur: number, spread: number, color: string, opacity: number, inset = false) =>
  ({ x, y, blur, spread, color, opacity, inset }) satisfies ShadowLayer;

/**
 * Starting points. Colors here are content (the shadow itself), not site
 * chrome. "Workshop offset" is this site's own hard shadow (spec §8).
 */
export const PRESETS: { name: string; layers: ShadowLayer[] }[] = [
  { name: 'Workshop offset', layers: [layer(4, 4, 0, 0, '#E4572E', 1)] },
  { name: 'Soft', layers: [layer(0, 8, 24, -4, '#000000', 0.12)] },
  {
    name: 'Layered',
    layers: [
      layer(0, 1, 2, 0, '#000000', 0.06),
      layer(0, 2, 4, 0, '#000000', 0.06),
      layer(0, 4, 8, 0, '#000000', 0.06),
      layer(0, 8, 16, 0, '#000000', 0.06),
      layer(0, 16, 32, 0, '#000000', 0.06),
    ],
  },
  { name: 'Inner', layers: [layer(0, 2, 6, 0, '#000000', 0.25, true)] },
  {
    name: 'Neumorphic light',
    layers: [layer(-8, -8, 16, 0, '#FFFFFF', 0.9), layer(8, 8, 16, 0, '#1B1A17', 0.15)],
  },
  { name: 'Glow', layers: [layer(0, 0, 24, 4, '#E4572E', 0.6)] },
];
