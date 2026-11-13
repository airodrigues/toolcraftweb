/**
 * Cloudflare Web Analytics, installed by hand (not by Pages' automatic
 * injection) so its settings live in code: `spa: false` stops the beacon from
 * treating `history.replaceState` (the calculators that keep their settings
 * in the address) as new page views, so only the address a page was opened
 * with is reported. The /privacy/ page relies on that.
 *
 * The token comes from the build-time env var PUBLIC_CF_BEACON_TOKEN. With no
 * token (local builds, CI, tests) no beacon is rendered at all.
 */

/** External script, so the CSP allows it by origin and write-headers does not hash it. */
export const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';

/** Site tokens are short opaque ids; anything else is a misconfigured env var. */
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/** The `data-cf-beacon` attribute value for `token`, or null when no beacon should render. */
export function beaconConfig(token: string | undefined): string | null {
  const t = token?.trim() ?? '';
  if (t === '') return null;
  if (!TOKEN.test(t)) {
    throw new Error('PUBLIC_CF_BEACON_TOKEN does not look like a Cloudflare Web Analytics token (letters and digits only)');
  }
  return JSON.stringify({ token: t, spa: false });
}
