/**
 * JSON-LD builders (spec §6, §9). Pure functions over catalog data so they
 * stay unit-testable; pages pass the result to Base.astro's `jsonLd` prop.
 */
import { SITE } from '../../config';
import type { Cluster, ToolDefinition } from '../../data/schema';

export type JsonLdGraph = { '@context': 'https://schema.org'; '@graph': object[] };

/** Absolute URL for a site path; tool and hub paths always end with a slash. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE.url).href;
}

export const toolPath = (slug: string) => `/${slug}/`;
export const hubPath = (id: string) => `/${id}/`;
/** OG image of a tool page or a hub (`slug` = tool slug or cluster id); see src/pages/og/[slug].png.ts. */
export const ogPath = (slug: string) => `/og/${slug}.png`;

const ORG_ID = `${absoluteUrl('/')}#org`;
const WEBSITE_ID = `${absoluteUrl('/')}#website`;

/**
 * The site's Organization, in compact form. Every graph carries it, because
 * `@id` references are not resolved across pages: a publisher of
 * `{ '@id': '…#org' }` needs the node in the same graph.
 */
function organization(): object {
  return { '@type': 'Organization', '@id': ORG_ID, name: SITE.name, url: absoluteUrl('/') };
}

type Crumb = { name: string; path: string };

/** Home › Cluster › Tool, shared by the visible breadcrumbs and BreadcrumbList. */
export function toolCrumbs(tool: ToolDefinition, cluster: Cluster): Crumb[] {
  return [
    { name: 'Home', path: '/' },
    { name: cluster.name, path: hubPath(cluster.id) },
    { name: tool.seo.shortName, path: toolPath(tool.slug) },
  ];
}

export function hubCrumbs(cluster: Cluster): Crumb[] {
  return [
    { name: 'Home', path: '/' },
    { name: cluster.name, path: hubPath(cluster.id) },
  ];
}

function breadcrumbList(crumbs: Crumb[]): object {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

export function toolJsonLd(tool: ToolDefinition, cluster: Cluster): JsonLdGraph {
  const url = absoluteUrl(toolPath(tool.slug));
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${url}#app`,
        name: tool.seo.h1,
        url,
        description: tool.seo.metaDescription,
        inLanguage: 'en',
        image: absoluteUrl(ogPath(tool.slug)),
        dateModified: tool.updated,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@id': ORG_ID },
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: tool.content.faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
      breadcrumbList(toolCrumbs(tool, cluster)),
      organization(),
    ],
  };
}

export function hubJsonLd(cluster: Cluster, tools: ToolDefinition[]): JsonLdGraph {
  const url = absoluteUrl(hubPath(cluster.id));
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#page`,
        name: cluster.name,
        url,
        description: cluster.metaDescription,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE.name, url: absoluteUrl('/') },
        publisher: { '@id': ORG_ID },
        mainEntity: { '@id': `${url}#tools` },
      },
      {
        '@type': 'ItemList',
        '@id': `${url}#tools`,
        numberOfItems: tools.length,
        itemListElement: tools.map((t, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: t.seo.shortName,
          url: absoluteUrl(toolPath(t.slug)),
        })),
      },
      breadcrumbList(hubCrumbs(cluster)),
      organization(),
    ],
  };
}

export function homeJsonLd(): JsonLdGraph {
  const url = absoluteUrl('/');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: SITE.name,
        url,
        inLanguage: 'en',
        publisher: { '@id': ORG_ID },
      },
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: SITE.name,
        url,
        email: SITE.email,
        logo: absoluteUrl('/apple-touch-icon.png'),
      },
    ],
  };
}

/** About, Contact, Privacy and Terms: a typed WebPage inside the WebSite, with Home › Page crumbs. */
export function pageJsonLd(p: {
  type: 'AboutPage' | 'ContactPage' | 'WebPage';
  name: string;
  path: string;
  description: string;
}): JsonLdGraph {
  const url = absoluteUrl(p.path);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': p.type,
        '@id': `${url}#page`,
        name: p.name,
        url,
        description: p.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE.name, url: absoluteUrl('/') },
        publisher: { '@id': ORG_ID },
      },
      breadcrumbList([
        { name: 'Home', path: '/' },
        { name: p.name, path: p.path },
      ]),
      organization(),
    ],
  };
}
