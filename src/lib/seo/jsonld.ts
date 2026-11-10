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
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@type': 'Organization', name: SITE.name, url: absoluteUrl('/') },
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
        isPartOf: { '@type': 'WebSite', name: SITE.name, url: absoluteUrl('/') },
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
        '@id': `${url}#website`,
        name: SITE.name,
        url,
        inLanguage: 'en',
        publisher: { '@id': `${url}#org` },
      },
      {
        '@type': 'Organization',
        '@id': `${url}#org`,
        name: SITE.name,
        url,
        email: SITE.email,
        logo: absoluteUrl('/apple-touch-icon.png'),
      },
    ],
  };
}
