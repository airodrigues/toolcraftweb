import { describe, expect, it } from 'vitest';
import { loadCatalog, validateCatalog } from '../../../src/data/schema';
import { clusters } from '../../../src/data/clusters';
import { makeTool } from './fixtures';

/** Four tools, each related to the other three: valid and fully linked. */
function catalog() {
  const slugs = ['a', 'b', 'c', 'd'];
  return slugs.map((slug, i) =>
    makeTool({
      slug,
      catalogNo: String(i + 1).padStart(3, '0'),
      related: slugs.filter((s) => s !== slug),
    }),
  );
}

describe('validateCatalog', () => {
  it('returns [] for a valid catalog with mutual relations', () => {
    expect(validateCatalog(catalog(), clusters)).toEqual([]);
  });

  it('returns [] for an empty catalog', () => {
    expect(validateCatalog([], clusters)).toEqual([]);
  });

  it('reports duplicate slugs', () => {
    const tools = catalog();
    tools.push(makeTool({ slug: 'a', catalogNo: '005', related: ['b', 'c', 'd'] }));
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('duplicate slug "a"'),
    );
  });

  it('reports a related slug that does not exist', () => {
    const tools = catalog();
    tools[0] = { ...tools[0]!, related: ['b', 'c', 'zzz'] };
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('"a" relates to unknown slug "zzz"'),
    );
  });

  it('reports a tool with no inbound related links', () => {
    const tools = catalog().map((t) =>
      t.slug === 'b' ? t : { ...t, related: t.related.filter((s) => s !== 'b') },
    );
    // a, c, d now relate to only two others; schema would reject that, but
    // validateCatalog checks cross-tool rules only.
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('"b" is orphaned (no inbound related links)'),
    );
  });

  it('reports duplicate catalog numbers', () => {
    const tools = catalog();
    tools[1] = { ...tools[1]!, catalogNo: '001' };
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('duplicate catalogNo "001"'),
    );
  });

  it('reports a tool that relates to itself', () => {
    const tools = catalog();
    tools[0] = { ...tools[0]!, related: ['a', 'b', 'c'] };
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('"a" relates to itself'),
    );
  });

  it('reports a tool whose cluster is missing from the cluster list', () => {
    expect(validateCatalog(catalog(), clusters.slice(1))).toContainEqual(
      expect.stringContaining('unknown cluster "image-converters"'),
    );
  });

  it('reports a related slug listed twice', () => {
    const tools = catalog();
    tools[0] = { ...tools[0]!, related: ['b', 'b', 'c'] };
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('"a" lists related slug "b" twice'),
    );
  });

  it('reports a cluster missing from the list and duplicate cluster orders', () => {
    expect(validateCatalog([], clusters.slice(1))).toContainEqual(
      expect.stringContaining('cluster "image-converters" is missing'),
    );
    const dupOrder = clusters.map((c) => (c.id === 'css-design-tools' ? { ...c, order: 1 } : c));
    expect(validateCatalog([], dupOrder)).toContainEqual(expect.stringContaining('duplicate cluster order 1'));
  });

  it('reports a slug that clashes with a cluster hub or a site page', () => {
    for (const slug of ['text-data-tools', 'about', 'privacy', 'og']) {
      const tools = catalog();
      tools[0] = { ...tools[0]!, slug };
      expect(validateCatalog(tools, clusters), slug).toContainEqual(
        expect.stringContaining(`slug "${slug}" is reserved`),
      );
    }
  });

  it('does not count a self-reference as an inbound link', () => {
    const tools = catalog().map((t) =>
      t.slug === 'b'
        ? { ...t, related: ['b', 'c', 'd'] }
        : { ...t, related: t.related.filter((s) => s !== 'b') },
    );
    expect(validateCatalog(tools, clusters)).toContainEqual(
      expect.stringContaining('"b" is orphaned'),
    );
  });
});

describe('loadCatalog', () => {
  const modules = (): Record<string, { default: unknown }> =>
    Object.fromEntries(catalog().map((t) => [`./tools/${t.slug}.ts`, { default: t as unknown }]));

  it('returns the tools sorted by catalog number', () => {
    const reversed = Object.fromEntries(Object.entries(modules()).reverse());
    expect(loadCatalog(reversed, clusters).map((t) => t.slug)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('throws when a slug does not match its file name', () => {
    const mods = modules();
    mods['./tools/x.ts'] = mods['./tools/a.ts']!;
    delete mods['./tools/a.ts'];
    expect(() => loadCatalog(mods, clusters)).toThrow('slug "a" must match its file name "x"');
  });

  it('reports a schema error without misleading cross-record errors', () => {
    const mods = modules();
    mods['./tools/a.ts'] = { default: { ...(mods['./tools/a.ts']!.default as object), catalogNo: '1' } };
    let message = '';
    try {
      loadCatalog(mods, clusters);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('./tools/a.ts');
    expect(message).toContain('catalogNo');
    // "a" was skipped, but that must not surface as unknown-slug or orphan errors.
    expect(message).not.toContain('unknown slug');
    expect(message).not.toContain('orphaned');
  });

  it('throws on a bad engineConfig and names the file', () => {
    const mods = modules();
    mods['./tools/b.ts'] = { default: { ...(mods['./tools/b.ts']!.default as object), engineConfig: { x: 1 } } };
    expect(() => loadCatalog(mods, clusters)).toThrow(/\.\/tools\/b\.ts[\s\S]*engineConfig/);
  });
});

describe('src/data/index', () => {
  it('loads the catalog as present on disk and exposes lookups', async () => {
    const data = await import('../../../src/data/index');
    expect(Array.isArray(data.tools)).toBe(true);
    const nos = data.tools.map((t) => t.catalogNo);
    expect(nos).toEqual([...nos].sort());
    expect(data.clusters).toHaveLength(3);
    expect(data.getCluster('text-data-tools')?.navLabel).toBe('Text & Data');
    expect(data.getTool('definitely-not-a-tool')).toBeUndefined();
    for (const c of data.clusters) {
      expect(data.toolsByCluster(c.id).every((t) => t.cluster === c.id)).toBe(true);
    }
  });
});
