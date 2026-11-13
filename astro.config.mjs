// @ts-check
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { SITE } from './src/config.ts';
import { lastmodByUrl } from './src/lib/sitemap.ts';

/**
 * Each tool's slug, cluster and `updated` date, read straight from
 * src/data/tools/*.ts (they only `import type`, so they load on their own).
 * The catalog itself is validated when the pages build.
 */
async function toolDates() {
  const dir = new URL('./src/data/tools/', import.meta.url);
  const files = readdirSync(fileURLToPath(dir)).filter((f) => f.endsWith('.ts'));
  return Promise.all(
    files.map(async (f) => {
      const { default: tool } = await import(pathToFileURL(fileURLToPath(new URL(f, dir))).href);
      return { slug: tool.slug, cluster: tool.cluster, updated: tool.updated };
    }),
  );
}

const lastmod = lastmodByUrl(await toolDates(), SITE.url);

// https://astro.build/config
export default defineConfig({
  site: SITE.url,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // Pages are unique HTML, so a shared CSS file gains little from caching;
    // inlining removes the render-blocking stylesheet requests.
    inlineStylesheets: 'always',
  },
  vite: {
    resolve: {
      // jsPDF's optional dependencies, used only by jsPDF features this site never calls.
      alias: Object.fromEntries(
        ['html2canvas', 'dompurify', 'canvg'].map((name) => [
          name,
          fileURLToPath(new URL('./src/lib/stubs/jspdf-optional.ts', import.meta.url)),
        ]),
      ),
    },
    optimizeDeps: {
      // jSquash finds its .wasm with `new URL('…wasm', import.meta.url)`.
      // Pre-bundling would move the JS away from the .wasm in dev; excluded,
      // Vite serves it as-is in dev and emits the .wasm as a hashed asset in builds.
      exclude: ['@jsquash/webp'],
    },
  },
  integrations: [
    sitemap({
      serialize(item) {
        const date = lastmod.get(item.url);
        if (date) item.lastmod = date;
        return item;
      },
    }),
  ],
});
