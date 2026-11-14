import { describe, expect, it } from 'vitest';
import { lastmodByUrl } from '../../src/lib/sitemap';

const SITE = 'https://toolcraftweb.com';

describe('lastmodByUrl', () => {
  const tools = [
    { slug: 'svg-to-png', cluster: 'image-converters', updated: '2026-11-09' },
    { slug: 'svg-to-ico', cluster: 'image-converters', updated: '2026-11-11' },
    { slug: 'slugify-text-online', cluster: 'text-data-tools', updated: '2026-11-10' },
  ];
  const map = lastmodByUrl(tools, SITE);

  it('gives every tool page its own `updated` date', () => {
    expect(map.get(`${SITE}/svg-to-png/`)).toBe('2026-11-09');
    expect(map.get(`${SITE}/svg-to-ico/`)).toBe('2026-11-11');
    expect(map.get(`${SITE}/slugify-text-online/`)).toBe('2026-11-10');
  });

  it('dates each hub by its newest tool, and the home page by the newest tool overall', () => {
    expect(map.get(`${SITE}/image-converters/`)).toBe('2026-11-11');
    expect(map.get(`${SITE}/text-data-tools/`)).toBe('2026-11-10');
    expect(map.get(`${SITE}/`)).toBe('2026-11-11');
  });

  it('leaves out hubs with no tools and pages it knows nothing about', () => {
    expect(map.has(`${SITE}/css-design-tools/`)).toBe(false);
    expect(map.has(`${SITE}/about/`)).toBe(false);
    expect(map.size).toBe(6);
  });

  it('is empty for an empty catalog', () => {
    expect(lastmodByUrl([], SITE).size).toBe(0);
  });
});
