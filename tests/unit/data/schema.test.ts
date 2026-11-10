import { describe, expect, it } from 'vitest';
import { clusterSchema, toolSchema } from '../../../src/data/schema';
import { clusters } from '../../../src/data/clusters';
import { HUBS } from '../../../src/components/nav';
import { makeTool } from './fixtures';

const base = makeTool();

describe('toolSchema', () => {
  it('parses a valid tool', () => {
    expect(toolSchema.safeParse(base).success).toBe(true);
  });

  it('rejects a 61-char title', () => {
    const tool = makeTool({ seo: { ...base.seo, title: 'x'.repeat(61) } });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });

  it('accepts a 60-char title', () => {
    const tool = makeTool({ seo: { ...base.seo, title: 'x'.repeat(60) } });
    expect(toolSchema.safeParse(tool).success).toBe(true);
  });

  it('rejects a 119-char meta description', () => {
    const tool = makeTool({ seo: { ...base.seo, metaDescription: 'x'.repeat(119) } });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });

  it('rejects a 161-char meta description', () => {
    const tool = makeTool({ seo: { ...base.seo, metaDescription: 'x'.repeat(161) } });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });

  it('rejects 3 FAQs', () => {
    const tool = makeTool({ content: { ...base.content, faqs: base.content.faqs.slice(0, 3) } });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });

  it('rejects 2 use cases', () => {
    const tool = makeTool({
      content: { ...base.content, useCases: base.content.useCases.slice(0, 2) },
    });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });

  it('rejects 2 howTo steps and 2 related slugs', () => {
    expect(
      toolSchema.safeParse(makeTool({ content: { ...base.content, howTo: ['a', 'b'] } })).success,
    ).toBe(false);
    expect(toolSchema.safeParse(makeTool({ related: ['b', 'c'] })).success).toBe(false);
  });

  it('rejects an unknown engine id, a bad catalogNo and a non-kebab slug', () => {
    expect(toolSchema.safeParse({ ...base, engine: 'nope' }).success).toBe(false);
    expect(toolSchema.safeParse(makeTool({ catalogNo: '1' })).success).toBe(false);
    expect(toolSchema.safeParse(makeTool({ slug: 'SVG_to_PNG' })).success).toBe(false);
  });

  it('rejects a table row whose width differs from the headers', () => {
    const tool = makeTool({
      content: { ...base.content, table: { caption: 'c', headers: ['a', 'b'], rows: [['1']] } },
    });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });
});

describe('clusters', () => {
  it('are all schema-valid (SEO lengths, 150-300 word intro)', () => {
    for (const cluster of clusters) {
      const result = clusterSchema.safeParse(cluster);
      expect(result.success, `${cluster.id}: ${result.error?.message}`).toBe(true);
    }
  });

  it('come in the agreed id order and match the header nav', () => {
    expect(clusters.map((c) => [c.id, c.order])).toEqual([
      ['image-converters', 1],
      ['text-data-tools', 2],
      ['css-design-tools', 3],
    ]);
    expect(clusters.map((c) => c.navLabel)).toEqual(HUBS.map((h) => h.navLabel));
    expect(clusters.map((c) => `/${c.id}/`)).toEqual(HUBS.map((h) => h.path));
  });

  it('rejects a cluster with a short intro or long SEO title', () => {
    const c = clusters[0]!;
    expect(clusterSchema.safeParse({ ...c, intro: 'Too short.' }).success).toBe(false);
    expect(clusterSchema.safeParse({ ...c, seoTitle: 'x'.repeat(61) }).success).toBe(false);
    expect(clusterSchema.safeParse({ ...c, metaDescription: 'x'.repeat(119) }).success).toBe(false);
  });
});
