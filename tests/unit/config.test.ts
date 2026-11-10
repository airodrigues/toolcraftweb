import { describe, expect, it } from 'vitest';
import { SITE } from '../../src/config';

describe('SITE config', () => {
  it('exposes the canonical site settings', () => {
    expect(SITE).toEqual({
      url: 'https://toolcraftweb.com',
      name: 'ToolCraftWeb',
      email: 'hello@toolcraftweb.com',
      adsEnabled: false,
    });
  });
});
