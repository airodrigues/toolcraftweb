/**
 * Sitemap `lastmod` dates (spec §5, §9): a tool page uses its `updated`
 * date; a cluster hub and the home page use the newest `updated` among the
 * tools they list. Pages without a date here (legal pages) get no lastmod.
 *
 * Used by the sitemap `serialize` hook in astro.config.mjs. Kept free of
 * imports so the config can load it before Vite has resolved anything else.
 */
export type DatedTool = { slug: string; cluster: string; updated: string };

/** Absolute page URL (with trailing slash) → ISO date. */
export function lastmodByUrl(tools: DatedTool[], site: string): Map<string, string> {
  const map = new Map<string, string>();
  const url = (path: string) => new URL(path, site).href;
  const newer = (key: string, date: string) => {
    const current = map.get(key);
    if (current === undefined || date > current) map.set(key, date);
  };

  for (const tool of tools) {
    map.set(url(`/${tool.slug}/`), tool.updated);
    newer(url(`/${tool.cluster}/`), tool.updated);
    newer(url('/'), tool.updated);
  }
  return map;
}
