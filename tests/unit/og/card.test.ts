import { describe, expect, it } from 'vitest';
import { OG_HEIGHT, OG_WIDTH, ogCardTree, ogCards } from '../../../src/lib/og/card';
import { clusters } from '../../../src/data/clusters';
import { makeTool } from '../data/fixtures';

type Node = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };

/** Every string in the tree, depth first. */
function texts(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === 'object' && 'props' in node) return texts((node as Node).props.children);
  return [];
}

/** Every element node in the tree, depth first. */
function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (node && typeof node === 'object' && 'props' in node) {
    return [node as Node, ...nodes((node as Node).props.children)];
  }
  return [];
}

describe('ogCardTree', () => {
  const tree = ogCardTree({ kicker: 'Image Converters / 001', title: 'SVG to PNG', theme: 'light' }) as Node;

  it('is a 1200×630 root', () => {
    expect(OG_WIDTH).toBe(1200);
    expect(OG_HEIGHT).toBe(630);
    expect(tree.props.style?.width).toBe(1200);
    expect(tree.props.style?.height).toBe(630);
  });

  it('carries the kicker, the title and the domain', () => {
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain('Image Converters / 001');
    expect(serialized).toContain('SVG to PNG');
    expect(texts(tree)).toContain('toolcraftweb.com');
  });

  it('uses the Workshop light paper and accent colours', () => {
    const serialized = JSON.stringify(tree).toLowerCase();
    expect(tree.props.style?.backgroundColor).toBe('#f4efe6');
    expect(serialized).toContain('#e4572e');
  });

  it('gives every element with more than one child an explicit flex display (satori requires it)', () => {
    for (const n of nodes(tree)) {
      const kids = n.props.children;
      if (Array.isArray(kids) && kids.length > 1) expect(n.props.style?.display, JSON.stringify(n).slice(0, 80)).toBe('flex');
    }
  });

  it('shrinks long titles so they still fit', () => {
    const LONG = 'A much longer title for a tool page';
    // The innermost element holding exactly the title text sets its font size.
    const size = (t: unknown, title: string) =>
      Number(nodes(t).findLast((n) => texts(n).join('') === title)?.props.style?.fontSize);
    const long = ogCardTree({ kicker: 'x', title: LONG, theme: 'light' });
    expect(size(tree, 'SVG to PNG')).toBeGreaterThan(0);
    expect(size(long, LONG)).toBeLessThan(size(tree, 'SVG to PNG'));
  });
});

describe('ogCards', () => {
  const tools = [
    makeTool(),
    makeTool({ slug: 'json-to-csv', cluster: 'text-data-tools', catalogNo: '011' }),
  ];
  const cards = ogCards(tools, clusters);

  it('has one card per tool, per cluster and for home, with unique slugs', () => {
    const slugs = cards.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual(expect.arrayContaining(['home', 'svg-to-png', 'json-to-csv', ...clusters.map((c) => c.id)]));
    expect(slugs).toHaveLength(1 + tools.length + clusters.length);
  });

  it('labels a tool card with its cluster name and catalog number, titled by its short name', () => {
    expect(cards.find((c) => c.slug === 'svg-to-png')).toMatchObject({
      kicker: 'Image Converters / 001',
      title: 'SVG to PNG',
    });
  });

  it('titles a cluster card with the cluster name', () => {
    const hub = cards.find((c) => c.slug === 'text-data-tools')!;
    expect(hub.title).toBe('Text & Data Tools');
    expect(hub.kicker).toContain('1 tool');
  });
});
