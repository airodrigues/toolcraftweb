import { describe, expect, it } from 'vitest';
import { clusterSchema, ENGINE_IDS, engineConfigSchemas, toolSchema } from '../../../src/data/schema';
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

  it('accepts an optional how-to heading only when it starts with "How to "', () => {
    const ok = makeTool({ content: { ...base.content, howToTitle: 'How to convert SVG to PNG' } });
    expect(toolSchema.safeParse(ok).success).toBe(true);
    const bad = makeTool({ content: { ...base.content, howToTitle: 'Converting SVG to PNG' } });
    expect(toolSchema.safeParse(bad).success).toBe(false);
  });

  it('accepts an example that opts out of wrapping', () => {
    const example = { inputLabel: 'In', input: 'a,b', outputLabel: 'Out', output: '[]', wrap: false };
    expect(toolSchema.safeParse(makeTool({ content: { ...base.content, example } })).success).toBe(true);
  });

  it('rejects a table row whose width differs from the headers', () => {
    const tool = makeTool({
      content: { ...base.content, table: { caption: 'c', headers: ['a', 'b'], rows: [['1']] } },
    });
    expect(toolSchema.safeParse(tool).success).toBe(false);
  });
});

describe('engineConfig', () => {
  const withEngine = (engine: string, engineConfig: unknown) => ({ ...base, engine, engineConfig });

  it('has a schema for every engine id', () => {
    expect(Object.keys(engineConfigSchemas).sort()).toEqual([...ENGINE_IDS].sort());
  });

  it('accepts {} for engines without settings', () => {
    for (const engine of ['line-breaks', 'extra-spaces', 'slugify', 'uuid', 'svg-to-png']) {
      expect(toolSchema.safeParse(withEngine(engine, {})).success, engine).toBe(true);
    }
  });

  it('rejects an unknown key, including a copy of the engine id', () => {
    expect(toolSchema.safeParse(withEngine('extra-spaces', { engine: 'extra-spaces' })).success).toBe(false);
    expect(toolSchema.safeParse(withEngine('slugify', { separator: '-' })).success).toBe(false);
  });

  it("checks the shape against the tool's own engine", () => {
    expect(toolSchema.safeParse(withEngine('px-rem', { direction: 'px-to-rem' })).success).toBe(true);
    expect(toolSchema.safeParse(withEngine('px-rem', { direction: 'px-to-em' })).success).toBe(false);
    expect(toolSchema.safeParse(withEngine('px-rem', {})).success).toBe(false);
    expect(toolSchema.safeParse(withEngine('ico', { input: 'raster' })).success).toBe(true);
    expect(toolSchema.safeParse(withEngine('ico', { input: 'png' })).success).toBe(false);
    expect(toolSchema.safeParse(withEngine('aspect-ratio', {})).success).toBe(true);
    expect(toolSchema.safeParse(withEngine('aspect-ratio', { preset: '16:9' })).success).toBe(true);
    expect(toolSchema.safeParse(withEngine('aspect-ratio', { preset: '16/9' })).success).toBe(false);
    // A config valid for another engine is still rejected.
    expect(toolSchema.safeParse(withEngine('slugify', { direction: 'px-to-rem' })).success).toBe(false);
  });

  it('names engineConfig in the error', () => {
    const result = toolSchema.safeParse(withEngine('px-rem', { direction: 'nope' }));
    expect(result.success).toBe(false);
    expect(result.error!.issues.some((i) => i.path[0] === 'engineConfig')).toBe(true);
  });
});

describe('clusters', () => {
  it('are all schema-valid (SEO lengths, 150-300 word intro)', () => {
    for (const cluster of clusters) {
      const result = clusterSchema.safeParse(cluster);
      expect(result.success, `${cluster.id}: ${result.error?.message}`).toBe(true);
    }
  });

  it('come in the agreed id order, and the header nav is derived from them', () => {
    expect(clusters.map((c) => [c.id, c.order])).toEqual([
      ['image-converters', 1],
      ['text-data-tools', 2],
      ['css-design-tools', 3],
    ]);
    expect(HUBS).toEqual([
      { id: 'image-converters', path: '/image-converters/', navLabel: 'Image', name: 'Image Converters' },
      { id: 'text-data-tools', path: '/text-data-tools/', navLabel: 'Text & Data', name: 'Text & Data Tools' },
      { id: 'css-design-tools', path: '/css-design-tools/', navLabel: 'CSS & Design', name: 'CSS & Design Tools' },
    ]);
  });

  it('rejects a cluster with a short intro or long SEO title', () => {
    const c = clusters[0]!;
    expect(clusterSchema.safeParse({ ...c, intro: 'Too short.' }).success).toBe(false);
    expect(clusterSchema.safeParse({ ...c, seoTitle: 'x'.repeat(61) }).success).toBe(false);
    expect(clusterSchema.safeParse({ ...c, metaDescription: 'x'.repeat(119) }).success).toBe(false);
  });
});
