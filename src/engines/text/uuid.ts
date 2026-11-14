/**
 * Random (version 4) UUIDs, RFC 9562 §5.4 (spec §7, uuid-v4-generator).
 * Uses the platform CSPRNG: crypto.randomUUID() where available (secure
 * contexts), otherwise crypto.getRandomValues() with the version and variant
 * bits set by hand. Never Math.random().
 */
export type UuidFormat = { uppercase: boolean; hyphens: boolean; braces: boolean };

export const UUID_MAX = 1000;

/** Canonical lowercase, hyphenated UUID from 16 random bytes (v4 bits forced). */
export function uuidFromBytes(bytes: Uint8Array): string {
  const b = Uint8Array.from(bytes.subarray(0, 16));
  b[6] = (b[6]! & 0x0f) | 0x40; // version 4
  b[8] = (b[8]! & 0x3f) | 0x80; // variant 10xx
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function randomUuid(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  return uuidFromBytes(c.getRandomValues(new Uint8Array(16)));
}

/** Re-format a canonical UUID; the value itself is unchanged. */
export function formatUuid(uuid: string, fmt: UuidFormat): string {
  let s = uuid.toLowerCase();
  if (!fmt.hyphens) s = s.replace(/-/g, '');
  if (fmt.uppercase) s = s.toUpperCase();
  return fmt.braces ? `{${s}}` : s;
}

/** Clamp a requested count to 1..UUID_MAX (non-numbers become 1). */
export function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 1;
  return Math.min(UUID_MAX, Math.max(1, Math.floor(count)));
}

export function generateUuids(count: number, fmt: UuidFormat): string[] {
  return Array.from({ length: clampCount(count) }, () => formatUuid(randomUuid(), fmt));
}
