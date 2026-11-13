import { describe, expect, it } from 'vitest';
import { homeJsonLd, hubJsonLd, pageJsonLd, toolJsonLd } from '../../../src/lib/seo/jsonld';
import { clusters } from '../../../src/data/clusters';
import { makeTool } from '../data/fixtures';

const cluster = clusters.find((c) => c.id === 'image-converters')!;

type Node = Record<string, any>;
const byType = (graph: object[], type: string) => graph.find((n) => (n as Node)['@type'] === type) as Node;

describe('toolJsonLd', () => {
  const tool = makeTool();
  const ld = toolJsonLd(tool, cluster);

  it('is a schema.org @graph with WebApplication, FAQPage, BreadcrumbList and Organization', () => {
    expect(ld['@context']).toBe('https://schema.org');
    expect(ld['@graph'].map((n) => (n as Node)['@type'])).toEqual([
      'WebApplication',
      'FAQPage',
      'BreadcrumbList',
      'Organization',
    ]);
  });

  it('points the publisher at the site-wide #org node, which the graph carries', () => {
    const app = byType(ld['@graph'], 'WebApplication');
    const org = byType(ld['@graph'], 'Organization');
    expect(app.publisher).toEqual({ '@id': 'https://toolcraftweb.com/#org' });
    expect(org).toMatchObject({
      '@id': 'https://toolcraftweb.com/#org',
      name: 'ToolCraftWeb',
      url: 'https://toolcraftweb.com/',
    });
  });

  it('gives the language, OG image and last-modified date', () => {
    const app = byType(ld['@graph'], 'WebApplication');
    expect(app.inLanguage).toBe('en');
    expect(app.image).toBe('https://toolcraftweb.com/og/svg-to-png.png');
    expect(app.dateModified).toBe(tool.updated);
  });

  it('describes the tool as a free web application at its absolute URL', () => {
    const app = byType(ld['@graph'], 'WebApplication');
    expect(app.url).toBe('https://toolcraftweb.com/svg-to-png/');
    expect(app.name).toBe(tool.seo.h1);
    expect(app.applicationCategory).toBe('UtilitiesApplication');
    expect(app.operatingSystem).toBe('All');
    expect(app.browserRequirements).toBe('Requires JavaScript');
    expect(app.offers).toMatchObject({ '@type': 'Offer', price: '0', priceCurrency: 'USD' });
  });

  it('lists every FAQ', () => {
    const faq = byType(ld['@graph'], 'FAQPage');
    expect(faq.mainEntity).toHaveLength(tool.content.faqs.length);
    expect(faq.mainEntity[0]).toEqual({
      '@type': 'Question',
      name: tool.content.faqs[0]!.q,
      acceptedAnswer: { '@type': 'Answer', text: tool.content.faqs[0]!.a },
    });
  });

  it('breadcrumbs go Home > cluster hub > tool with absolute trailing-slash URLs', () => {
    const items = byType(ld['@graph'], 'BreadcrumbList').itemListElement;
    expect(items.map((i: Node) => i.position)).toEqual([1, 2, 3]);
    expect(items.map((i: Node) => i.item)).toEqual([
      'https://toolcraftweb.com/',
      'https://toolcraftweb.com/image-converters/',
      'https://toolcraftweb.com/svg-to-png/',
    ]);
    expect(items[1].name).toBe('Image Converters');
    expect(items[2].name).toBe('SVG to PNG');
  });
});

describe('hubJsonLd', () => {
  const tools = [makeTool(), makeTool({ slug: 'svg-to-ico', catalogNo: '002' })];
  const ld = hubJsonLd(cluster, tools);

  it('has CollectionPage, ItemList, BreadcrumbList and Organization', () => {
    expect(ld['@graph'].map((n) => (n as Node)['@type'])).toEqual([
      'CollectionPage',
      'ItemList',
      'BreadcrumbList',
      'Organization',
    ]);
    expect(byType(ld['@graph'], 'CollectionPage').url).toBe('https://toolcraftweb.com/image-converters/');
  });

  it('links the page to its item list, the site and the #org publisher', () => {
    const page = byType(ld['@graph'], 'CollectionPage');
    expect(page.mainEntity).toEqual({ '@id': 'https://toolcraftweb.com/image-converters/#tools' });
    expect(byType(ld['@graph'], 'ItemList')['@id']).toBe('https://toolcraftweb.com/image-converters/#tools');
    expect(page.isPartOf).toMatchObject({ '@type': 'WebSite', '@id': 'https://toolcraftweb.com/#website' });
    expect(page.publisher).toEqual({ '@id': 'https://toolcraftweb.com/#org' });
    expect(page.inLanguage).toBe('en');
  });

  it('numbers the item list 1..n with tool URLs', () => {
    const list = byType(ld['@graph'], 'ItemList');
    expect(list.numberOfItems).toBe(2);
    expect(list.itemListElement.map((i: Node) => [i.position, i.url])).toEqual([
      [1, 'https://toolcraftweb.com/svg-to-png/'],
      [2, 'https://toolcraftweb.com/svg-to-ico/'],
    ]);
  });

  it('handles an empty cluster', () => {
    const list = byType(hubJsonLd(cluster, [])['@graph'], 'ItemList');
    expect(list.itemListElement).toEqual([]);
  });
});

describe('homeJsonLd', () => {
  it('has WebSite and Organization with logo and email', () => {
    const ld = homeJsonLd();
    const site = byType(ld['@graph'], 'WebSite');
    const org = byType(ld['@graph'], 'Organization');
    expect(site.url).toBe('https://toolcraftweb.com/');
    expect(site.name).toBe('ToolCraftWeb');
    expect(org).toMatchObject({
      name: 'ToolCraftWeb',
      url: 'https://toolcraftweb.com/',
      email: 'hello@toolcraftweb.com',
      logo: 'https://toolcraftweb.com/apple-touch-icon.png',
    });
  });
});

describe('pageJsonLd', () => {
  const ld = pageJsonLd({ type: 'ContactPage', name: 'Contact', path: '/contact/', description: 'Get in touch.' });

  it('describes a site page with its breadcrumb and the site Organization', () => {
    expect(ld['@graph'].map((n) => (n as Node)['@type'])).toEqual(['ContactPage', 'BreadcrumbList', 'Organization']);
    expect(byType(ld['@graph'], 'ContactPage')).toMatchObject({
      '@id': 'https://toolcraftweb.com/contact/#page',
      name: 'Contact',
      url: 'https://toolcraftweb.com/contact/',
      description: 'Get in touch.',
      inLanguage: 'en',
      isPartOf: { '@id': 'https://toolcraftweb.com/#website' },
      publisher: { '@id': 'https://toolcraftweb.com/#org' },
    });
    expect(byType(ld['@graph'], 'BreadcrumbList').itemListElement.map((i: Node) => i.item)).toEqual([
      'https://toolcraftweb.com/',
      'https://toolcraftweb.com/contact/',
    ]);
  });
});
