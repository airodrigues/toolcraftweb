import { describe, expect, it } from 'vitest';
import { BEACON_SRC, beaconConfig } from '../../src/lib/analytics';

describe('beaconConfig', () => {
  it('renders no beacon when the token is unset or blank', () => {
    expect(beaconConfig(undefined)).toBeNull();
    expect(beaconConfig('')).toBeNull();
    expect(beaconConfig('   ')).toBeNull();
  });

  it('turns a token into the data-cf-beacon value, with SPA tracking off', () => {
    const value = beaconConfig('0123456789abcdef0123456789abcdef');
    expect(value).toBe('{"token":"0123456789abcdef0123456789abcdef","spa":false}');
    expect(JSON.parse(value!)).toEqual({ token: '0123456789abcdef0123456789abcdef', spa: false });
  });

  it('trims the token (a pasted env var often ends in a newline)', () => {
    expect(beaconConfig(' abcdef0123456789abcdef0123456789\n')).toBe('{"token":"abcdef0123456789abcdef0123456789","spa":false}');
  });

  it('fails the build on a value that is not a token', () => {
    expect(() => beaconConfig('"><script>alert(1)</script>')).toThrow(/PUBLIC_CF_BEACON_TOKEN/);
    expect(() => beaconConfig('abc')).toThrow(/PUBLIC_CF_BEACON_TOKEN/);
  });

  it('loads the beacon from Cloudflare, the one origin the CSP allows for scripts', () => {
    expect(BEACON_SRC).toBe('https://static.cloudflareinsights.com/beacon.min.js');
  });
});
