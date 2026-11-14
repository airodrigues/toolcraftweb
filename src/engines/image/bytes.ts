/**
 * File sizes as the image converters show them. Pure: no DOM.
 */

/** `1,023 B`, `1.5 KB`, `5.3 MB` (binary units, one decimal above 1 KB). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString('en-US')} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * The change from `before` to `after` bytes as a whole percentage: `−60%`
 * (smaller, with a minus sign), `+20%` (larger) or `0%`. Empty when there is
 * no original size to compare with.
 */
export function sizeChange(before: number, after: number): string {
  if (!(before > 0)) return '';
  const pct = Math.round(((after - before) / before) * 100);
  if (pct === 0) return '0%';
  return pct < 0 ? `−${-pct}%` : `+${pct}%`;
}
