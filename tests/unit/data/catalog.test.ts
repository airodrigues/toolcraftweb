import { describe, expect, it } from 'vitest';
import { validateCatalog } from '../../../src/data/schema';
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
