# ToolCraftWeb v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and ship `toolcraftweb.com`: 20 client-side tool pages, 3 cluster hubs, a home page and the legal pages. The site is a static Astro build deployed to Cloudflare Pages from GitHub, styled in the "Workshop" and "Night Shift" design system.

**Architecture:** Validated TypeScript data files, one per tool, feed Astro `getStaticPaths`, which emits one static page per tool and per cluster. Tool logic lives in pure engines (`src/engines/**`) that are unit-tested with Vitest. Astro widget components (`src/widgets/*.astro`) bind the DOM to an engine through a small client script that loads only on pages that use it. Heavy libraries are loaded with dynamic `import()` from the same origin.

**Tech Stack:** Astro (latest stable, static output), TypeScript strict, Zod, Vitest (+ jsdom), Playwright, @astrojs/sitemap, satori + @resvg/resvg-js (OG images), Fontsource (self-hosted fonts), papaparse, js-yaml, jspdf + svg2pdf.js, @jsquash/webp, fflate, @lhci/cli, GitHub Actions, Cloudflare Pages.

**Spec:** `docs/superpowers/specs/2026-11-09-toolcraftweb-design.md` (read it before starting any task; section references below are `§n`).

## Global Constraints

- English-only site copy. All page copy is written by the implementer and reviewed by the user before merge to `main`.
- Site URL `https://toolcraftweb.com`; brand name `ToolCraftWeb`; contact `hello@toolcraftweb.com`.
- Astro config: `output: 'static'`, `trailingSlash: 'always'`, `build.format: 'directory'`, `site: 'https://toolcraftweb.com'`.
- Tool URLs live at the root with a trailing slash (`/svg-to-png/`). Canonical URLs are absolute.
- No user data in any network request. No third-party origins except the Cloudflare Web Analytics beacon (`static.cloudflareinsights.com`, `cloudflareinsights.com`).
- Lazy libraries are bundled by Vite and served from the same origin. Never load from a CDN. Fonts are self-hosted via Fontsource (no Google Fonts).
- Title ≤ 60 chars; meta description 120–160 chars; 4–6 FAQs; 3–4 use cases; 3–5 howTo steps; 3–5 related slugs; the build fails otherwise.
- Design tokens are exactly §8's table (light/dark hex values, `--accent-text` ≈ `#B83D18` light / `#FF8A63` dark). Every text pair meets WCAG 2.1 AA.
- Theme: `data-theme` on `<html>`, set before first paint from `localStorage['tcw-theme']`, falling back to `prefers-color-scheme`.
- File size warning threshold is 50 MB. An SVG with no width/height/viewBox falls back to 512×512 with a notice.
- `src/config.ts` exports `SITE = { url, name, email, adsEnabled: false }`. `AdSlot` renders nothing while `adsEnabled` is false.
- Lighthouse ≥ 95 for Performance, SEO and Accessibility (mobile) on tool pages.
- Node 22 (`.nvmrc` = `22`) for Cloudflare Pages builds.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **CSV exported from Excel** (UTF-8 BOM, `;` delimiter, quoted fields containing newlines) must parse into correct rows with a clean first header. Pinned in Task 6.
2. **JSON that is a single object or an array with heterogeneous keys** must become CSV with the union of keys (first-seen order) and empty cells for missing ones. A primitive or an array of primitives gets a clear error. Pinned in Task 6.
3. **An SVG with only a `viewBox`** (no width/height, as exported by Figma/Illustrator) must use the viewBox dimensions, not the 512 fallback. Pinned in Task 10.
4. **Batch px/rem input with mixed formats** (`12px`, ` 1.5 `, `12,5`, `abc`, blank lines): valid lines convert (comma decimal accepted), invalid lines show a per-line error, blank lines are skipped, and nothing crashes. Pinned in Task 7.
5. **Unicode in slugify** (`"Ação Über straße — 2026!"`) must give `acao-uber-strasse-2026`: diacritics stripped, `ß`→`ss`, punctuation dropped, no leading, trailing or double separators. Pinned in Task 5.

---

## File Structure

```
.nvmrc  .gitignore  package.json  astro.config.mjs  tsconfig.json
vitest.config.ts  playwright.config.ts  lighthouserc.json
.github/workflows/ci.yml
scripts/write-headers.mjs              # post-build: _headers with CSP hashes
public/robots.txt  public/favicon.svg  public/favicon.ico  public/apple-touch-icon.png
src/config.ts
src/styles/tokens.css  src/styles/global.css
src/layouts/Base.astro
src/components/{Header,Footer,Logo,ThemeToggle,Breadcrumbs,Faq,RelatedTools,ToolCard,AdSlot,Dropzone,CodeArea,ToolIcon}.astro
src/lib/seo/jsonld.ts                  # pure JSON-LD builders
src/lib/seo/meta.ts                    # canonical/og helpers
src/lib/client/ui.ts                   # copy, download, toast, announce
src/lib/markdown.ts                    # tiny md → html for content.details
src/data/schema.ts  src/data/clusters.ts  src/data/index.ts  src/data/tools/<slug>.ts (×20)
src/engines/result.ts
src/engines/text/{line-breaks,extra-spaces,stats,slugify,uuid}.ts
src/engines/data/{json-to-csv,csv-to-json,yaml-to-json,format-json}.ts
src/engines/css/{px-rem,aspect-ratio,video-bitrate,box-shadow}.ts
src/engines/image/{svg-meta,ico,zip,filename}.ts          # pure
src/engines/image/{rasterize,webp,pdf}.ts                 # browser-only
src/widgets/registry.ts
src/widgets/<Widget>.astro + src/widgets/<widget>.client.ts (one pair per EngineId)
src/pages/index.astro  src/pages/[cluster]/index.astro  src/pages/[tool]/index.astro
src/pages/{about,contact,privacy,terms}/index.astro  src/pages/404.astro
src/pages/og/[slug].png.ts
tests/unit/**  tests/e2e/**  tests/fixtures/**
docs/launch-checklist.md
```

---

### Task 1: Project scaffold, tooling, CI and GitHub repo

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `.nvmrc`, `vitest.config.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `src/config.ts`, `src/pages/index.astro` (temporary), `tests/unit/config.test.ts`, `tests/e2e/smoke.spec.ts`
- Modify: `.gitignore` (add `test-results/`, `playwright-report/`, `.lighthouseci/`)

**Interfaces:**
- Produces: npm scripts `dev`, `build` (= `astro check && astro build && node scripts/write-headers.mjs`, and the headers script is added in Task 15; until then `astro check && astro build`), `preview`, `test` (vitest run), `test:e2e` (playwright test), `typecheck`. `SITE` from `src/config.ts`.

- [ ] **Step 1:** Scaffold Astro in place, minimal template, TypeScript strict: `npm create astro@latest . -- --template minimal --typescript strict --no-git --install --skip-houston`. Add dev deps `vitest jsdom @playwright/test zod @astrojs/check typescript`. Run `npx playwright install chromium webkit`.
- [ ] **Step 2:** Set the Astro config values listed in Global Constraints. Add `@astrojs/sitemap` integration. Write `.nvmrc` = `22`.
- [ ] **Step 3: Write the failing tests.** `tests/unit/config.test.ts`: `expect(SITE).toEqual({ url:'https://toolcraftweb.com', name:'ToolCraftWeb', email:'hello@toolcraftweb.com', adsEnabled:false })`. `tests/e2e/smoke.spec.ts`: `GET /` returns 200 and `page.locator('h1')` has count 1.
- [ ] **Step 4:** Run `npx vitest run tests/unit/config.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 5:** Create `src/config.ts` with `export const SITE = {...} as const`. Create a placeholder home with one `<h1>ToolCraftWeb</h1>`. `playwright.config.ts`: `webServer: { command: 'npm run build && npm run preview -- --port 4321', port: 4321, reuseExistingServer: !process.env.CI }`, projects `chromium` and `webkit`.
- [ ] **Step 6:** Run `npm test && npm run test:e2e`. Expected: PASS.
- [ ] **Step 7:** `ci.yml`: on push/PR, Node 22, `npm ci`, `npm run typecheck`, `npm test`, `npx playwright install --with-deps chromium webkit`, `npm run test:e2e`.
- [ ] **Step 8:** Commit, then create the GitHub repository and push: `gh repo create toolcraftweb --private --source . --remote origin --push`. Expected: the repo URL is printed and CI starts. Check with `gh run list --limit 1`.

---

### Task 2: Design system, base layout, theme, header/footer, logo

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/global.css`, `src/layouts/Base.astro`, `src/components/{Header,Footer,Logo,ThemeToggle,AdSlot}.astro`, `public/favicon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`, `tests/e2e/theme.spec.ts`
- Modify: `src/pages/index.astro` (use Base)

**Interfaces:**
- Consumes: `SITE`.
- Produces: `Base.astro` props `{ title: string; description: string; canonicalPath: string; ogImage?: string; jsonLd?: object; breadcrumbs?: {name:string; path:string}[] }`. CSS custom properties `--paper --ink --muted --card --accent --accent-text --grid`, plus utility classes `.label-mono` (uppercase mono label), `.btn` (ink bg, offset accent shadow), `.btn-ghost`, `.card`, `.dropzone`, `.container` (max-width 1120px, 16px gutter on mobile). `AdSlot` props `{ placement: 'after-howto' | 'hub-sidebar' }`.

- [ ] **Step 1: Logo choice (user-gated).** Using the brainstorming visual companion (restart with `--project-dir` pointing at the repo if it stopped), show 3 logo variants built on the approved cut-corner accent square plus a Fraunces wordmark ("ToolCraft" vs "ToolCraftWeb"; mark left vs stacked; with and without italic "Craft"). Each variant appears in light and dark. Wait for the user's pick. Record it in the commit message.
- [ ] **Step 2: Write the failing e2e tests** in `tests/e2e/theme.spec.ts`:
  - with `colorScheme: 'dark'` and empty storage, `html[data-theme="dark"]` exists on load;
  - clicking `button[aria-label="Toggle color theme"]` flips to `light`, and after a reload it is still `light` (`localStorage['tcw-theme'] === 'light'`);
  - computed `background-color` of `body` is `rgb(244, 239, 230)` in light and `rgb(22, 20, 15)` in dark;
  - no console errors on load.
- [ ] **Step 3:** Run `npx playwright test tests/e2e/theme.spec.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement the tokens (§8 table, under `:root[data-theme="light"]` and `:root[data-theme="dark"]`) and `global.css` (ruler-grid background 24px, type scale, focus-visible ring in `--accent`, `prefers-reduced-motion` respected). Install `@fontsource-variable/fraunces @fontsource/ibm-plex-sans @fontsource/jetbrains-mono` and import the latin subsets of weights 400/500 (Plex) and 400/600 (Mono). Base.astro emits: an `is:inline` theme bootstrap script as the first `<head>` child, title, description, canonical (`new URL(canonicalPath, SITE.url)`), OG and Twitter tags, `<script type="application/ld+json">` when `jsonLd` is given, and preloads for the Fraunces woff2. Header: Logo, nav links to the three hubs (labels "Image", "Text & Data", "CSS & Design"), ThemeToggle. Footer: the cluster links, About, Contact, Privacy, Terms, `/sitemap-index.xml`, © year.
- [ ] **Step 5:** Generate the favicons from the chosen logo mark (SVG source; the ICO comes from the Task 11 encoder later, so for now export a 32px PNG-in-ICO with any tool and replace it in Task 11).
- [ ] **Step 6:** Run `npx playwright test tests/e2e/theme.spec.ts`. Expected: PASS on chromium and webkit.
- [ ] **Step 7:** Commit `feat: design system, base layout, theme toggle, logo`.

---

### Task 3: Data model, validation, clusters

**Files:**
- Create: `src/data/schema.ts`, `src/data/clusters.ts`, `src/data/index.ts`, `src/data/tools/.gitkeep`, `tests/unit/data/schema.test.ts`, `tests/unit/data/catalog.test.ts`

**Interfaces:**
- Produces:
  - `type ClusterId = 'image-converters' | 'text-data-tools' | 'css-design-tools'`
  - `type EngineId = 'line-breaks' | 'extra-spaces' | 'slugify' | 'uuid' | 'json-to-csv' | 'csv-to-json' | 'yaml-to-json' | 'px-rem' | 'aspect-ratio' | 'video-bitrate' | 'box-shadow' | 'svg-to-png' | 'ico' | 'svg-to-pdf' | 'png-to-webp' | 'webp-to-png'`
  - `toolSchema` (Zod) and `type ToolDefinition = z.infer<typeof toolSchema>`, exactly the §5 shape (plus `catalogNo: /^\d{3}$/`).
  - `type Cluster = { id: ClusterId; name: string; navLabel: string; tagline: string; intro: string /* markdown, 150–300 words */; order: number; seoTitle: string; metaDescription: string }`
  - `validateCatalog(tools: ToolDefinition[], clusters: Cluster[]): string[]` returns human-readable error strings and is empty when the catalog is valid.
  - `src/data/index.ts` exports `tools: ToolDefinition[]` (loaded with `import.meta.glob('./tools/*.ts', { eager: true })`, sorted by `catalogNo`), `clusters`, `getTool(slug)`, `getCluster(id)`, `toolsByCluster(id)`. It throws `new Error('Catalog invalid:\n' + errors.join('\n'))` when validation fails.

- [ ] **Step 1: Write the failing tests.** In `schema.test.ts`: a valid fixture tool parses; a 61-char title fails; a 119-char description fails; 3 FAQs fail; 2 use cases fail. In `catalog.test.ts`, `validateCatalog` returns errors containing, respectively, `duplicate slug "a"`, `"a" relates to unknown slug "zzz"`, `"b" is orphaned (no inbound related links)`, `duplicate catalogNo "001"`, `"a" relates to itself`. A valid two-tool catalog with mutual relations returns `[]`. Note that the 3–5 related minimum is enforced in the schema, so test catalogs use fixtures with ≥ 3 valid relations.
- [ ] **Step 2:** Run `npx vitest run tests/unit/data`. Expected: FAIL.
- [ ] **Step 3:** Implement `schema.ts`, `clusters.ts` (write the copy for all three clusters: name, navLabel, tagline, intro, SEO fields) and `index.ts`.
- [ ] **Step 4:** Run `npx vitest run tests/unit/data`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: tool catalog schema and validation`.

---

### Task 4: SEO builders, tool and hub page templates, shared page components, client UI utils

**Files:**
- Create: `src/lib/seo/jsonld.ts`, `src/lib/markdown.ts`, `src/lib/client/ui.ts`, `src/components/{Breadcrumbs,Faq,RelatedTools,ToolCard,ToolIcon,Dropzone,CodeArea}.astro`, `src/widgets/registry.ts`, `src/pages/[tool]/index.astro`, `src/pages/[cluster]/index.astro`, `tests/unit/seo/jsonld.test.ts`, `tests/unit/markdown.test.ts`, `tests/e2e/page-structure.spec.ts`, `tests/fixtures/` (dir)

**Interfaces:**
- Consumes: `tools`, `clusters`, `getTool`, `getCluster`, `toolsByCluster`, `Base.astro`, `AdSlot`.
- Produces:
  - `toolJsonLd(tool: ToolDefinition, cluster: Cluster): { '@context': 'https://schema.org'; '@graph': object[] }` with nodes `WebApplication` (`name: seo.h1`, `url`, `applicationCategory: 'UtilitiesApplication'`, `operatingSystem: 'All'`, `browserRequirements: 'Requires JavaScript'`, `offers {price:'0', priceCurrency:'USD'}`), `FAQPage` (all FAQs) and `BreadcrumbList` (Home, cluster, tool; absolute URLs with trailing slash).
  - `hubJsonLd(cluster, tools)`: `CollectionPage` + `ItemList` (positions 1..n) + `BreadcrumbList`.
  - `homeJsonLd()`: `WebSite` + `Organization` (`name`, `url`, `email`, `logo` = `/apple-touch-icon.png`).
  - `renderMarkdown(md: string): string` supports paragraphs, `**bold**`, `` `code` ``, `[text](/path/)`, and `- ` lists, and escapes everything else. Internal content only, so no dependency.
  - `copyText(text: string): Promise<boolean>`, `downloadBlob(blob: Blob, filename: string): void`, `toast(message: string): void` (one `#toast` region, auto-hides after 2.5 s), `announce(message: string): void` (writes to `#sr-live`, `aria-live="polite"`).
  - `Dropzone.astro` props `{ id: string; accept: string; multiple?: boolean; label: string; hint: string }`. It renders a `<label>` wrapping a visually hidden `<input type=file>` with the dashed `.dropzone` style and the "01 — INPUT" label, and dispatches `CustomEvent('tcw:files', { detail: File[] })` on drop or change. It supports keyboard (Enter/Space) and paste of files.
  - `CodeArea.astro` props `{ id: string; label: string; placeholder?: string; readonly?: boolean; rows?: number }`.
  - `widgetFor(engine: EngineId)` in `registry.ts` returns the Astro component. Until each widget exists, map it to a `PendingWidget` that renders "Coming soon". Every later task replaces its entry.
  - Tool page layout follows §6 exactly. The widget receives `engineConfig` as the prop `config`. OG image path is `/og/<slug>.png` (the endpoint arrives in Task 14; the reference is safe before then).
- [ ] **Step 1: Write the failing unit tests.** `jsonld.test.ts`: for a fixture tool, `@graph` has types `['WebApplication','FAQPage','BreadcrumbList']`; the WebApplication `url === 'https://toolcraftweb.com/svg-to-png/'`; the FAQ count equals the tool's FAQs; breadcrumb item 2 is the cluster hub URL. `markdown.test.ts`: `renderMarkdown('a **b** <script>')` returns `'<p>a <strong>b</strong> &lt;script&gt;</p>'`; a list renders `<ul><li>`; a link renders `<a href="/x/">`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/seo tests/unit/markdown.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the builders, markdown helper, UI utils, components and the two page templates. Hubs render: H1 = cluster name, tagline, intro (markdown), a grid of `ToolCard`s (catalog no., `ToolIcon`, shortName, tagline), and `AdSlot placement="hub-sidebar"`. `ToolIcon` props `{ slug }` select an inline SVG line icon (1.5px stroke, `currentColor`) from a map. Draw one per tool as each tool task lands; default is a generic wrench.
- [ ] **Step 4:** Run the unit tests. Expected: PASS.
- [ ] **Step 5:** Write `tests/e2e/page-structure.spec.ts`. For every tool slug in the catalog (import `tools`) and every hub, check: status 200; exactly one `h1`; `link[rel=canonical]` equals the absolute URL with a trailing slash; meta description present; a JSON-LD script parses as JSON; on tool pages the widget root `[data-widget]` is visible inside the initial viewport at 390×844 **and** at 1366×768 (above the fold); headings h2 include `How to`, `Why use`, `Good to know`, `Frequently asked questions`, `Related tools`; and every internal `<a href^="/">` returns 200 (dedupe across pages). The test runs green on whatever tools exist, and later tasks extend coverage automatically.
- [ ] **Step 6:** Run `npx playwright test tests/e2e/page-structure.spec.ts`. Expected: PASS (zero tools so far; the hubs pass).
- [ ] **Step 7:** Commit `feat: page templates, SEO builders, shared components`.

---

### Task 5: Text tools: line breaks, extra spaces, slugify, UUID (4 pages)

**Files:**
- Create: `src/engines/result.ts`, `src/engines/text/{line-breaks,extra-spaces,stats,slugify,uuid}.ts`, `src/widgets/{TextTransform.astro,text-transform.client.ts,Slugify.astro,slugify.client.ts,Uuid.astro,uuid.client.ts}`, `src/data/tools/{remove-line-breaks-online,remove-extra-spaces-from-text,slugify-text-online,uuid-v4-generator}.ts`, `tests/unit/engines/text/*.test.ts`, `tests/e2e/tools/text.spec.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`

**Interfaces:**
- Produces:
  - `src/engines/result.ts`: `type EngineError = { message: string; line?: number; column?: number }`; `type EngineResult<T> = { ok: true; value: T } | { ok: false; error: EngineError }`; helpers `ok(value)`, `fail(message, line?, column?)`.
  - `removeLineBreaks(text: string, mode: 'remove' | 'space' | 'keep-paragraphs'): string`
  - `removeExtraSpaces(text: string, opts: { collapseSpaces: boolean; tabsToSpace: boolean; trimLines: boolean; removeEmptyLines: boolean }): string`
  - `textStats(text: string): { chars: number; words: number; lines: number }`
  - `slugify(text: string, opts?: { separator?: '-' | '_'; lowercase?: boolean }): string` (defaults `'-'`, `true`); `slugifyLines(text: string, opts?): string` (per non-empty line, joined `\n`)
  - `generateUuids(count: number, fmt: { uppercase: boolean; hyphens: boolean; braces: boolean }): string[]` (count clamped to 1..1000)
  - `TextTransform` widget config: `{ engine: 'line-breaks' } | { engine: 'extra-spaces' }`. Layout: input CodeArea | output CodeArea (readonly), options row, live update (debounced 150 ms), stats line, Copy and Download `.txt` buttons.

- [ ] **Step 1: Write the failing tests.**
  - `removeLineBreaks('a\r\nb\nc','remove') === 'abc'`; `'space'` → `'a b c'` (no double spaces: `'a \nb'` → `'a b'`); `'keep-paragraphs'` on `'a\nb\n\nc\nd'` → `'a b\n\nc d'`.
  - `removeExtraSpaces('  a   b\t\tc  \n\n\n d ', all true) === 'a b c\nd'`. With only `collapseSpaces`: `'a   b' → 'a b'`, and the tabs are kept.
  - `textStats('hello world\nfoo') → { chars: 15, words: 3, lines: 2 }`; `textStats('') → { chars:0, words:0, lines:0 }`.
  - **Review Focus 5:** `slugify('Ação Über straße — 2026!') === 'acao-uber-strasse-2026'`; `slugify('  --Hello__World--  ') === 'hello-world'`; `slugify('Hello World', { separator: '_' }) === 'hello_world'`; `slugify('ABC', { lowercase: false }) === 'ABC'`; `slugify('🔥 fire') === 'fire'`; `slugifyLines('A B\n\nC D') === 'a-b\nc-d'`.
  - `generateUuids(5, {uppercase:false,hyphens:true,braces:false})` all match `/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/` and are unique; `count: 5000` returns 1000 items; `count: 0` returns 1; uppercase, no hyphens and braces give `/^\{[0-9A-F]{32}\}$/`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/text`. Expected: FAIL.
- [ ] **Step 3:** Implement the engines. Slugify uses `normalize('NFKD')`, strips `\p{M}`, applies the extra map `{ß:'ss', æ:'ae', ø:'o', œ:'oe', đ:'d', ł:'l'}`, replaces runs of non `[A-Za-z0-9]` with the separator, and trims separators. UUID uses `crypto.randomUUID()`, falling back to `crypto.getRandomValues` with the v4 bits set.
- [ ] **Step 4:** Run the unit tests. Expected: PASS.
- [ ] **Step 5:** Implement the three widgets and register them. Uuid: count input (default 10), 3 checkboxes, a "Generate" button, the output list in a readonly CodeArea, Copy all and Download `.txt`. Slugify: a single/batch toggle, separator radio, lowercase checkbox, live output.
- [ ] **Step 6:** Write the 4 tool data files (catalogNo 007–010; json/csv/yaml take 011–013 in Task 6). Each needs its own use cases, a `details` section and an `example` (input/output from the engine's actual output). Related links stay within the cluster plus `json-to-csv` where sensible. Add the 4 `ToolIcon`s.
- [ ] **Step 7: Write the e2e test** `tests/e2e/tools/text.spec.ts`: on `/remove-line-breaks-online/`, fill the input with `'a\nb'` and the output becomes `'a b'` (mode `space` is the default); on `/remove-extra-spaces-from-text/`, `'a   b'` gives `'a b'`; on `/slugify-text-online/`, `'Hello World'` gives `'hello-world'`; on `/uuid-v4-generator/`, Generate gives 10 lines matching the v4 regex. Clicking Copy shows the toast `Copied`. Download triggers a `download` event with the filename `uuids.txt`.
- [ ] **Step 8:** Run `npx playwright test tests/e2e/tools/text.spec.ts tests/e2e/page-structure.spec.ts`, then `npm run build`. Expected: PASS and the build succeeds (catalog valid).
- [ ] **Step 9:** Commit `feat: text tools (line breaks, spaces, slugify, uuid)`.

---

### Task 6: Data tools: JSON→CSV, CSV→JSON, YAML→JSON (3 pages)

**Files:**
- Create: `src/engines/data/{json-to-csv,csv-to-json,yaml-to-json,format-json}.ts`, `src/widgets/{DataConvert.astro,data-convert.client.ts}`, `src/data/tools/{json-to-csv,csv-to-json,yaml-to-json}.ts`, `tests/unit/engines/data/*.test.ts`, `tests/fixtures/excel-export.csv`, `tests/e2e/tools/data.spec.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`

**Interfaces:**
- Consumes: `EngineResult`, `ok`, `fail`.
- Produces:
  - `jsonToCsv(text: string, opts: { delimiter: ',' | ';' | '\t' }): EngineResult<{ csv: string; headers: string[]; rows: string[][] }>`
  - `csvToJson(text: string, opts: { header: boolean; inferTypes: boolean; delimiter?: ',' | ';' | '\t' | '|' }): EngineResult<{ data: unknown[]; detectedDelimiter: string }>`
  - `yamlToJson(text: string, opts: { indent: 0 | 2 | 4 }): EngineResult<string>`
  - `formatJson(value: unknown, indent: 0 | 2 | 4): string`
  - `DataConvert` widget config `{ engine: 'json-to-csv' | 'csv-to-json' | 'yaml-to-json' }`. Input CodeArea with a "Load sample" link; options per engine; output CodeArea; a preview table for json→csv (first 50 rows); errors render in a `role="alert"` box showing `Line L, column C: message`; Copy and Download (`data.csv` / `data.json`); file drop accepted.

- [ ] **Step 1: Write the failing tests.**
  - `jsonToCsv('[{"a":1,"b":"x"},{"a":2,"b":"y,z"}]', {delimiter:','})` → csv `'a,b\r\n1,x\r\n2,"y,z"'`.
  - Nested: `'[{"user":{"address":{"city":"Lisbon"}},"tags":["a","b"]}]'` → headers `['user.address.city','tags']`, row `['Lisbon','["a","b"]']`.
  - **Review Focus 2:** `'{"a":1}'` → one row, headers `['a']`. `'[{"a":1},{"b":2}]'` → headers `['a','b']`, rows `[['1',''],['','2']]`. `'[1,2]'` → `ok:false` with a message containing `array of objects`. `'{bad'` → `ok:false` and `error.line === 1`.
  - Values with quotes and newlines get escaped: `{"q":"say \"hi\"\nok"}` → cell `"say ""hi""\nok"`. `null` → empty cell; booleans → `true`/`false`.
  - **Review Focus 1:** `csvToJson(read('excel-export.csv'), {header:true, inferTypes:true})`. The fixture is a UTF-8 BOM file with `;` delimiter and a quoted field containing a newline, contents `﻿name;age;note\r\nAna;30;"line1\r\nline2"\r\nBo;x;`. Expected: `detectedDelimiter === ';'`; data `[{name:'Ana',age:30,note:'line1\r\nline2'},{name:'Bo',age:'x',note:''}]`; the first key is exactly `'name'`.
  - `csvToJson('a,b\n1,true', {header:false, inferTypes:false})` → `[['a','b'],['1','true']]`. Empty input gives `ok:false` with the message `Input is empty`.
  - `yamlToJson('a: 1\nb: [x, y]', {indent:2})` → `'{\n  "a": 1,\n  "b": [\n    "x",\n    "y"\n  ]\n}'`. Multi-document `'a: 1\n---\nb: 2'` → a JSON array of 2. `'a: [1'` → `ok:false` with a numeric `line`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/data`. Expected: FAIL.
- [ ] **Step 3:** Implement. The json→csv engine is custom: flatten objects into dot-notation, JSON-stringify arrays, take the union of keys in first-seen order, quote with RFC 4180 rules, and use `\r\n` row endings. For JSON parse errors, derive line and column from the error position (`/position (\d+)/` or `/line (\d+) column (\d+)/` in V8 and JSC messages). csv→json uses `papaparse` (`skipEmptyLines: 'greedy'`, strip BOM first, `dynamicTyping` = inferTypes, delimiter auto when omitted). yaml uses `js-yaml` `loadAll` (single doc → value, several → array) and `YAMLException.mark.line + 1`. Load `papaparse` and `js-yaml` with dynamic `import()` from the widget, not eagerly.
- [ ] **Step 4:** Run the unit tests. Expected: PASS.
- [ ] **Step 5:** Implement the widget and register it. Write the 3 data files (catalogNo 011–013) with real examples generated from the engine, plus a `table` for csv-to-json covering the delimiter-detection rules. Add the icons.
- [ ] **Step 6: Write the e2e test** `data.spec.ts`: on json-to-csv, paste `[{"a":1}]` and the output reads `a\n1` (normalize CRLF); the preview table has 1 row; invalid JSON shows an alert containing `Line 1`. On csv-to-json, drop `tests/fixtures/excel-export.csv` via `setInputFiles` and the output JSON parses to 2 objects. On yaml-to-json, the sample converts with no alert.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/data.spec.ts tests/e2e/page-structure.spec.ts && npm run build`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: data converters (json/csv/yaml)`.

---

### Task 7: CSS calculators: px↔rem and aspect ratio (5 pages)

**Files:**
- Create: `src/engines/css/{px-rem,aspect-ratio}.ts`, `src/widgets/{PxRem.astro,px-rem.client.ts,AspectRatio.astro,aspect-ratio.client.ts}`, `src/data/tools/{px-to-rem-converter,rem-to-px-converter,aspect-ratio-calculator,aspect-ratio-calculator-16-9,aspect-ratio-calculator-4-3}.ts`, `tests/unit/engines/css/{px-rem,aspect-ratio}.test.ts`, `tests/e2e/tools/css.spec.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`

**Interfaces:**
- Produces:
  - `parseNumber(input: string): number | null` accepts `12`, ` 1.5 `, `12,5`, `12px`, `1.5rem`, `-2`; returns null for anything else.
  - `formatNumber(n: number): string` (max 4 decimals, trailing zeros trimmed, `-0` → `0`)
  - `pxToRem(px: number, base: number): number`; `remToPx(rem: number, base: number): number`
  - `convertBatch(text: string, direction: 'px-to-rem' | 'rem-to-px', base: number): { input: string; output: string | null; error?: string }[]`
  - `reduceRatio(w: number, h: number): { w: number; h: number }`
  - `solveDimensions(ratio: { w: number; h: number }, known: { width: number } | { height: number }): { width: number; height: number }` (rounds to integer)
  - `nearestCommonRatio(w: number, h: number): string | null`. Checks the list `['1:1','4:3','3:2','16:10','16:9','21:9','9:16','4:5','2:3','3:4']` within 1% and returns e.g. `'16:9'`.
  - `PxRem` config `{ direction: 'px-to-rem' | 'rem-to-px' }`. Single-value live converter with a base input (default 16, from `?base=`), a swap link to the sibling page, a batch textarea and a reference table (rendered statically from the data file).
  - `AspectRatio` config `{ preset?: '16:9' | '4:3' }`. Ratio W:H inputs, width/height inputs (edit one and the other is solved), "reduce from W×H" mode, a preview box scaled to the ratio, state in `?w=&h=&ratio=`.

- [ ] **Step 1: Write the failing tests.** `pxToRem(24,16) === 1.5`; `remToPx(1.5,16) === 24`; `formatNumber(0.3333333) === '0.3333'`; `formatNumber(2.50) === '2.5'`. **Review Focus 4:** `convertBatch('12px\n 1.5 \n12,5\nabc\n\n', 'px-to-rem', 16)` → `[{input:'12px',output:'0.75rem'},{input:'1.5',output:'0.0938rem'},{input:'12,5',output:'0.7813rem'},{input:'abc',output:null,error:'Not a number'}]`, with blank lines skipped. Aspect: `reduceRatio(1920,1080)` → `{w:16,h:9}`; `reduceRatio(1366,768)` → `{w:683,h:384}` and `nearestCommonRatio(1366,768) === '16:9'`; `solveDimensions({w:16,h:9},{width:1280})` → `{width:1280,height:720}`; `solveDimensions({w:4,h:3},{height:600})` → `{width:800,height:600}`; `reduceRatio(0,5)` throws `RangeError`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/css`. Expected: FAIL.
- [ ] **Step 3:** Implement the engines (gcd-based reduce; `parseNumber` replaces a single comma with a dot when no dot is present).
- [ ] **Step 4:** Run the unit tests. Expected: PASS.
- [ ] **Step 5:** Implement the widgets and register them. Write the 5 data files (CSS cluster catalogNo 014–018). Required unique content: px-to-rem gets a `table` of px 1–64 → rem at base 16 (generated from the engine at authoring time); rem-to-px gets a table of rem 0.125–4. The 16-9 page gets a `table` of 16:9 resolutions (640×360, 854×480, 1280×720, 1920×1080, 2560×1440, 3840×2160, 7680×4320 with names nHD…8K) and video/YouTube/TV use cases. The 4-3 page gets a table of 4:3 resolutions (640×480, 800×600, 1024×768, 1280×960, 1400×1050, 1600×1200, 2048×1536) and presentations/iPad/photography/retro-gaming use cases. The generic page gets the common-ratios table. Add the icons.
- [ ] **Step 6: Write the e2e test** `css.spec.ts`: `/px-to-rem-converter/` input 24 shows `1.5rem`; `/px-to-rem-converter/?base=10` input 24 shows `2.4rem`; `/aspect-ratio-calculator-16-9/` has the ratio prefilled `16:9`, and typing width 1280 sets height to `720`; `/aspect-ratio-calculator-4-3/` with height 600 gives width `800`.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/css.spec.ts tests/e2e/page-structure.spec.ts && npm run build`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: px/rem and aspect ratio calculators`.

---

### Task 8: Video bitrate calculator (1 page)

**Files:**
- Create: `src/engines/css/video-bitrate.ts`, `src/widgets/{VideoBitrate.astro,video-bitrate.client.ts}`, `src/data/tools/video-bitrate-calculator.ts`, `tests/unit/engines/css/video-bitrate.test.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`, `tests/e2e/tools/css.spec.ts`

**Interfaces:**
- Produces:
  - `type Resolution = '720p' | '1080p' | '1440p' | '2160p'`; `type Fps = 24 | 25 | 30 | 48 | 50 | 60`; `type Codec = 'h264' | 'h265' | 'av1'`
  - `recommendBitrate(p: { resolution: Resolution; fps: Fps; codec: Codec }): { minKbps: number; maxKbps: number }`
  - `fileSizeMB(videoKbps: number, durationSec: number, audioKbps?: number /* default 128 */): number` (decimal MB, 2 decimals)
  - `bitrateForSize(sizeMB: number, durationSec: number, audioKbps?: number): number` (video kbps, floored, min 0)
  - `BITRATE_TABLE` exported. It is the H.264 SDR base in kbps, `[min,max]`, with fps ≤ 30 in the "standard" bucket and > 30 in the "high" bucket: `720p: std [5000,6500] high [7500,9500]`, `1080p: std [8000,10000] high [12000,15000]`, `1440p: std [16000,20000] high [24000,30000]`, `2160p: std [35000,45000] high [53000,68000]`. Codec multipliers: h264 1, h265 0.6, av1 0.5 (rounded to the nearest 100 kbps).

- [ ] **Step 1: Write the failing tests.** `recommendBitrate({resolution:'1080p',fps:30,codec:'h264'})` → `{minKbps:8000,maxKbps:10000}`; `{'2160p',60,'h265'}` → `{minKbps:31800,maxKbps:40800}`; `{'720p',24,'av1'}` → `{minKbps:2500,maxKbps:3300}` (6500×0.5 = 3250 rounds to 3300); `fileSizeMB(8000,60)` → `60.96`; `bitrateForSize(60.96,60)` → `8000`; `bitrateForSize(1,600)` → `0`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/css/video-bitrate.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Rounding is `Math.round(x/100)*100`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Widget with two tabs: "Recommended bitrate" (resolution/fps/codec selects → range plus a bar) and "File size ↔ bitrate" (duration hh:mm:ss, audio kbps, edit bitrate → size or size → bitrate). Data file (catalogNo 019) with a `table` of the full BITRATE_TABLE and FAQs on CBR/VBR and codecs. Register and add the icon.
- [ ] **Step 6:** Append to `css.spec.ts`: on `/video-bitrate-calculator/`, select 1080p/30/H.264 and it shows `8–10 Mbps`; on the size tab, bitrate 8000 and duration `00:01:00` show `60.96 MB`.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/css.spec.ts && npm run build`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: video bitrate calculator`.

---

### Task 9: Box-shadow generator (1 page)

**Files:**
- Create: `src/engines/css/box-shadow.ts`, `src/widgets/{BoxShadow.astro,box-shadow.client.ts}`, `src/data/tools/box-shadow-generator.ts`, `tests/unit/engines/css/box-shadow.test.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`, `tests/e2e/tools/css.spec.ts`

**Interfaces:**
- Produces:
  - `type ShadowLayer = { x: number; y: number; blur: number; spread: number; color: string /* #rrggbb */; opacity: number /* 0..1 */; inset: boolean }`
  - `layerToCss(l: ShadowLayer): string` (e.g. `'4px 4px 0px 0px rgba(228, 87, 46, 1)'`; inset is prefixed `inset `)
  - `toCssDeclaration(layers: ShadowLayer[]): string` → `'box-shadow: <l1>, <l2>;'` (or `'box-shadow: none;'` when empty)
  - `encodeLayers(layers): string` / `decodeLayers(s: string): ShadowLayer[] | null`: a compact URL-safe form for the `?s=` param; returns null on garbage
  - `PRESETS: { name: string; layers: ShadowLayer[] }[]` with at least 6: Workshop offset, Soft, Layered, Inner, Neumorphic light, Glow

- [ ] **Step 1: Write the failing tests.** `layerToCss({x:4,y:4,blur:0,spread:0,color:'#E4572E',opacity:1,inset:false}) === '4px 4px 0px 0px rgba(228, 87, 46, 1)'`; inset prefix; `toCssDeclaration([])` → `'box-shadow: none;'`; two layers joined with `', '`; the round trip `decodeLayers(encodeLayers(L))` deep-equals L; `decodeLayers('%%%')` → `null`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/css/box-shadow.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Widget: a layer list (add/remove/reorder), sliders with number inputs for each field (x/y −100..100, blur 0..200, spread −100..100), color picker plus opacity, inset toggle, a live preview card on a toggleable light/dark surface, the presets row, the CSS output with Copy, and state synced to `?s=` (debounced `history.replaceState`). Data file (catalogNo 020), register, add the icon.
- [ ] **Step 6:** Append to `css.spec.ts`: choose the "Workshop offset" preset and the output contains `box-shadow: 4px 4px 0px 0px`; reloading the URL with `?s=` restores the same output.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/css.spec.ts && npm run build`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: box-shadow generator`.

---

### Task 10: SVG → PNG (raster pipeline foundation, 1 page)

**Files:**
- Create: `src/engines/image/{svg-meta,filename,rasterize}.ts`, `src/widgets/{SvgToPng.astro,svg-to-png.client.ts}`, `src/data/tools/svg-to-png.ts`, `tests/unit/engines/image/{svg-meta,filename}.test.ts`, `tests/fixtures/{logo-viewbox.svg,logo-sized.svg,no-size.svg,external-font.svg}`, `tests/e2e/tools/image.spec.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`

**Interfaces:**
- Produces:
  - `readSvgSize(svgText: string): EngineResult<{ width: number; height: number; source: 'attributes' | 'viewBox' | 'fallback' }>`: attributes in px or unitless win, then viewBox, then 512×512. Text that is not an SVG returns `fail('Not a valid SVG file')`.
  - `hasExternalRefs(svgText: string): boolean`: true for `href`/`xlink:href` to `http(s):` or `//`, or for `@import`/`url(http` in styles.
  - `outputFilename(inputName: string | undefined, ext: string): string`: `'logo.svg','png'` → `'logo.png'`; `undefined` → `'image.png'`; `'my file.final.svg'` → `'my file.final.png'`.
  - `rasterizeSvg(svgText: string, opts: { width: number; height: number; background: string | null }): Promise<HTMLCanvasElement>`: injects explicit width/height into the root `<svg>` (Firefox needs them), loads via a Blob URL `<img>`, and draws to a canvas.
  - `loadImageFile(file: File): Promise<ImageBitmap>` (for PNG/JPG/WebP inputs; used by Tasks 11–12)
  - `canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob>`
  - `checkFileSize(file: File): string | null` returns the warning text when `file.size > 50 * 1024 * 1024`
  - Widget: Dropzone (accept `.svg,image/svg+xml`) plus a "paste SVG code" CodeArea toggle; scale chips 1×/2×/4×/8× or custom W/H (locked ratio); background transparent/color; preview on a checkerboard; "Download PNG"; notices for the fallback size and external refs.

- [ ] **Step 1: Write the failing tests** (in `svg-meta.test.ts`, use `// @vitest-environment jsdom`). **Review Focus 3:** `readSvgSize(read('logo-viewbox.svg'))` (only `viewBox="0 0 240 120"`) → `{width:240,height:120,source:'viewBox'}`; `logo-sized.svg` (`width="64" height="32"`) → `source:'attributes'`, 64×32; `width="2in"` falls through to the viewBox; `no-size.svg` → `{512,512,'fallback'}`; `'<html>'` → `ok:false`. `hasExternalRefs(read('external-font.svg')) === true`; a plain one gives `false`. Plus the `outputFilename` cases above.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/image`. Expected: FAIL.
- [ ] **Step 3:** Implement the pure modules (DOMParser `image/svg+xml`; check for `parsererror` and that the root is `svg`), then the browser modules.
- [ ] **Step 4:** Run the unit tests. Expected: PASS.
- [ ] **Step 5:** Widget, data file (Image cluster catalogNo 001), register, icon.
- [ ] **Step 6: Write the e2e test** `image.spec.ts`: on `/svg-to-png/`, upload `logo-viewbox.svg`, choose 2×, click Download; the download is named `logo-viewbox.png`; reading the file shows the PNG signature bytes `89 50 4E 47` and IHDR width 480 / height 240 (parse bytes 16–23). Pasting code for `no-size.svg` shows the notice text `512 × 512`.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/image.spec.ts && npm run build`. Expected: PASS on chromium and webkit.
- [ ] **Step 8:** Commit `feat: svg to png converter`.

---

### Task 11: ICO encoder: SVG → ICO and PNG → ICO (2 pages)

**Files:**
- Create: `src/engines/image/ico.ts`, `src/widgets/{Ico.astro,ico.client.ts}`, `src/data/tools/{svg-to-ico,png-to-ico}.ts`, `tests/unit/engines/image/ico.test.ts`, `tests/fixtures/photo-64.png`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`, `tests/e2e/tools/image.spec.ts`, `public/favicon.ico` (regenerate with this tool's engine)

**Interfaces:**
- Consumes: `rasterizeSvg`, `loadImageFile`, `canvasToBlob`, `readSvgSize`, `outputFilename`, `checkFileSize`.
- Produces:
  - `const ICO_SIZES = [16, 32, 48, 64, 128, 256] as const`
  - `encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array`. ICONDIR is reserved 0, type 1, count n (all LE uint16). Each 16-byte ICONDIRENTRY holds width (`size === 256 ? 0 : size`), height (same), colorCount 0, reserved 0, planes 1, bitCount 32, bytesInRes (uint32), imageOffset (uint32). PNG payloads follow in input order. Throws `RangeError` on an empty list or a size outside 1..256.
  - `Ico` widget config `{ input: 'svg' | 'raster' }`. Size checkboxes (default 16, 32, 48 checked), a preview strip of each size, and a warning when the raster source is smaller than the largest selected size: `Your image is 64×64 — sizes above that will be upscaled.`

- [ ] **Step 1: Write the failing tests.** For two fake PNG payloads (`new Uint8Array([1,2,3])` at size 16, `new Uint8Array([4,5])` at size 256): total length is `6 + 32 + 5`; bytes 0–5 are `00 00 01 00 02 00`; entry 1 width byte = 16, entry 2 width byte = 0; entry 1 offset (LE uint32 at byte 18) = 38, entry 2 offset = 41; entry 1 bytesInRes = 3; payload bytes are appended in order. `encodeIco([])` throws `RangeError`; size 300 throws.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/image/ico.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with a `DataView`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Widget, 2 data files (catalogNo 002 svg-to-ico, 004 png-to-ico; png-to-ico includes the multi-size explanation and a favicon `<link>` snippet in `details`), register, icons. Regenerate `public/favicon.ico` (16/32/48) from the logo SVG with `encodeIco`. A one-off script is acceptable, or use the built tool.
- [ ] **Step 6:** Append e2e: `/png-to-ico/` upload `photo-64.png`, check 16/32/64/128; the upscale warning is visible; the download is named `photo-64.ico`, the first 4 bytes are `00 00 01 00`, and the count at byte 4 is `4`. `/svg-to-ico/` upload `logo-viewbox.svg`, defaults; the downloaded count is `3`.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/image.spec.ts && npm run build`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: svg/png to ico converters`.

---

### Task 12: WebP: PNG → WebP and WebP → PNG, batch + zip (2 pages)

**Files:**
- Create: `src/engines/image/{webp,zip}.ts`, `src/widgets/{RasterConvert.astro,raster-convert.client.ts}`, `src/data/tools/{png-to-webp,webp-to-png}.ts`, `tests/unit/engines/image/zip.test.ts`, `tests/fixtures/{sample.png,sample.webp}`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`, `tests/e2e/tools/image.spec.ts`

**Interfaces:**
- Consumes: `loadImageFile`, `canvasToBlob`, `outputFilename`, `checkFileSize`.
- Produces:
  - `zipFiles(files: { name: string; data: Uint8Array }[]): Uint8Array`. Uses fflate `zipSync` with `level: 0` (images are already compressed) and de-duplicates names (`a.png`, `a (2).png`).
  - `supportsNativeWebpEncode(): Promise<boolean>` encodes a 1×1 canvas and checks that `blob.type === 'image/webp'`.
  - `encodeWebp(canvas: HTMLCanvasElement, quality: number /* 0..1 */): Promise<Blob>`. Native when supported; otherwise a dynamic `import('@jsquash/webp')` with `encode(imageData, { quality: quality*100 })`.
  - `RasterConvert` widget config `{ from: 'png' | 'webp'; to: 'webp' | 'png' }`. A multi-file Dropzone; a list of rows (thumbnail, name, original size → output size with % change, per-file download); a quality slider only when `to === 'webp'` (default 0.8); "Download all (.zip)" when there are 2+ files, named `toolcraftweb-converted.zip`. Files are processed sequentially with a progress text `Converting 2 of 5…`.

- [ ] **Step 1: Write the failing test.** `zipFiles([{name:'a.png',data:u8([1])},{name:'a.png',data:u8([2])}])` unzipped with fflate `unzipSync` gives keys `['a.png','a (2).png']` with the matching data.
- [ ] **Step 2:** Run `npx vitest run tests/unit/engines/image/zip.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `zip.ts` and `webp.ts`. Configure Vite so the jsquash WASM is emitted as an asset (`optimizeDeps.exclude: ['@jsquash/webp']`).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Widget, 2 data files (catalogNo 005 png-to-webp, 006 webp-to-png; png-to-webp also accepts JPG and says so in its copy), register, icons.
- [ ] **Step 6:** Append e2e (runs in both chromium and **webkit**, which exercises the WASM fallback path): `/png-to-webp/` upload `sample.png`; the downloaded file starts with `RIFF` and bytes 8–11 are `WEBP`. Upload 2 files and "Download all" yields a zip whose first bytes are `PK`. `/webp-to-png/` upload `sample.webp` and the download has the PNG signature.
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/image.spec.ts && npm run build`. Expected: PASS in both browsers.
- [ ] **Step 8:** Commit `feat: png/webp converters with batch zip`.

---

### Task 13: SVG → PDF (vector, 1 page)

**Files:**
- Create: `src/engines/image/pdf.ts`, `src/widgets/{SvgToPdf.astro,svg-to-pdf.client.ts}`, `src/data/tools/svg-to-pdf.ts`
- Modify: `src/widgets/registry.ts`, `src/components/ToolIcon.astro`, `tests/e2e/tools/image.spec.ts`

**Interfaces:**
- Consumes: `readSvgSize`, `hasExternalRefs`, `outputFilename`.
- Produces:
  - `pageSizePt(page: 'fit' | 'a4' | 'letter', orientation: 'portrait' | 'landscape', svgPx: { width: number; height: number }): { width: number; height: number }`: fit = px × 0.75; A4 = 595.28×841.89; Letter = 612×792; landscape swaps. Pure, unit-tested.
  - `svgToPdf(svgText: string, opts: { page: 'fit' | 'a4' | 'letter'; orientation: 'portrait' | 'landscape'; margin: number /* pt, default 36; 0 for fit */ }): Promise<Blob>`. Lazily imports `jspdf` and `svg2pdf.js`, scales the SVG to fit the page inside the margins while preserving aspect, and centers it.

- [ ] **Step 1: Write the failing test** `tests/unit/engines/image/pdf-size.test.ts`: `pageSizePt('fit','portrait',{width:240,height:120})` → `{width:180,height:90}`; `pageSizePt('a4','landscape',…)` → `{width:841.89,height:595.28}`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `pageSizePt` and `svgToPdf`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Widget (Dropzone/paste, page-size select, orientation, "Download PDF", external-refs notice), data file (catalogNo 003; `details` explains vector vs raster PDF and the font caveat), register, icon.
- [ ] **Step 6:** Append e2e: `/svg-to-pdf/` upload `logo-viewbox.svg`; the download is named `logo-viewbox.pdf`, starts with `%PDF-`, and its text contains no `/Subtype /Image` (vector, not raster).
- [ ] **Step 7:** Run `npx playwright test tests/e2e/tools/image.spec.ts && npm run build`. Expected: PASS.
- [ ] **Step 8:** Commit `feat: svg to pdf (vector)`.

---

### Task 14: Home, legal pages, 404, OG images

**Files:**
- Create: `src/pages/index.astro` (replace the placeholder), `src/pages/{about,contact,privacy,terms}/index.astro`, `src/pages/404.astro`, `src/pages/og/[slug].png.ts`, `src/lib/og/card.ts`, `tests/unit/og/card.test.ts`, `tests/e2e/site.spec.ts`
- Modify: `tests/e2e/page-structure.spec.ts` (include the home and legal pages)

**Interfaces:**
- Consumes: `tools`, `clusters`, `homeJsonLd`, `Base.astro`, `ToolCard`.
- Produces:
  - `ogCardTree(p: { kicker: string /* "Image Converters / 001" */; title: string /* seo.shortName */; theme: 'light' }): object`: a satori-compatible element tree in the Workshop style (paper bg, ruler grid, Fraunces title, accent offset-shadow block, logo mark, "toolcraftweb.com"), 1200×630.
  - Endpoint `GET /og/[slug].png` for every tool slug, every cluster id, and `home`. `getStaticPaths` plus satori with resvg. Fonts are read from the Fontsource `.woff` files in `node_modules` (satori does not support woff2).

- [ ] **Step 1: Write the failing test** `card.test.ts`: `ogCardTree({kicker:'Image Converters / 001', title:'SVG to PNG', theme:'light'})` has root `props.style.width === 1200` and `height === 630`, and a serialized tree contains both strings.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the card and the endpoint. Update Base so `ogImage` defaults to `/og/home.png`; tool pages pass `/og/<slug>.png`; hubs pass `/og/<clusterId>.png`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Home: hero (H1 `Free, private tools for files, data & CSS — crafted to run in your browser.` or a better line written in the same voice), privacy pitch block ("0 bytes uploaded"), three cluster sections each with all their ToolCards, `homeJsonLd`. Legal pages per §10: Privacy (local processing, Cloudflare Web Analytics with no cookies, no accounts, contact email, updated date), Terms (as-is, no warranty, acceptable use, liability limits, governing terms), About (mission and the client-side principle), Contact (`mailto:hello@toolcraftweb.com`). 404 page (Workshop style, links to the hubs; Astro's `404.astro` emits `404.html`, which Pages serves automatically).
- [ ] **Step 6: Write the e2e test** `site.spec.ts`: home has 20 tool card links; `/og/svg-to-png.png` returns `image/png`; `/does-not-exist/` returns 404 and shows a link to `/image-converters/`; `/privacy/` contains `hello@toolcraftweb.com`. Then run the whole `page-structure.spec.ts`.
- [ ] **Step 7:** Run `npx playwright test && npm run build`. Expected: all PASS.
- [ ] **Step 8:** Commit `feat: home, legal pages, 404, og images`.

---

### Task 15: Security headers, robots, Lighthouse CI, launch checklist

**Files:**
- Create: `scripts/write-headers.mjs`, `public/robots.txt`, `lighthouserc.json`, `docs/launch-checklist.md`, `tests/unit/headers.test.ts`
- Modify: `package.json` (`build` script), `.github/workflows/ci.yml` (Lighthouse job), `tests/e2e/site.spec.ts`

**Interfaces:**
- Produces: `buildHeaders(inlineScriptHashes: string[]): string` (exported from `scripts/write-headers.mjs`, which defaults to running when invoked as main). It scans `dist/**/*.html`, computes the `sha256-…` of every inline `<script>` body (including the theme bootstrap; `type="application/ld+json"` blocks are skipped because they are not executed), and writes `dist/_headers`.

- [ ] **Step 1: Write the failing test** `headers.test.ts`: `buildHeaders(['sha256-abc'])` contains a `/*` block with `Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-abc' 'wasm-unsafe-eval' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`, plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and a `/_astro/*` block with `Cache-Control: public, max-age=31536000, immutable`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/headers.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement it. Set `build` to `astro check && astro build && node scripts/write-headers.mjs`. `robots.txt`: `User-agent: *`, `Allow: /`, `Sitemap: https://toolcraftweb.com/sitemap-index.xml`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Append e2e: serve `dist` with headers applied. Use `npx wrangler pages dev dist --port 8788` as a second Playwright `webServer` for a `headers` project, so Cloudflare applies `_headers` locally. Then visit `/`, `/svg-to-png/`, `/png-to-webp/` (convert a file, including the WASM path in webkit), `/csv-to-json/` and `/svg-to-pdf/` (convert) and assert **zero** console messages containing `Content Security Policy`.
- [ ] **Step 6:** `lighthouserc.json`: collect `staticDistDir: ./dist` with URLs `/`, `/svg-to-png/`, `/json-to-csv/`, `/px-to-rem-converter/`, `/box-shadow-generator/`, `/image-converters/`; mobile preset; assert `categories:performance`, `accessibility` and `seo` `minScore: 0.95`. Add a CI job: `npm run build && npx @lhci/cli autorun`. Run it locally. Expected: all assertions pass. Fix any regressions before committing.
- [ ] **Step 7:** Write `docs/launch-checklist.md` (in Portuguese, for the user):
  - (1) Cloudflare Pages → Create → Connect GitHub `toolcraftweb`; preset Astro; build `npm run build`; output `dist`; env `NODE_VERSION=22`.
  - (2) Custom domains: add `toolcraftweb.com` and `www.toolcraftweb.com`.
  - (3) Rules → Redirect Rules: `www` → apex, 301, preserving path and query (Pages `_redirects` cannot match on hostname).
  - (4) Enable Web Analytics on the Pages project (automatic beacon injection).
  - (5) Email Routing: `hello@toolcraftweb.com` → personal inbox.
  - (6) Google Search Console (DNS TXT verification via Cloudflare) and Bing Webmaster Tools (import from GSC); submit `sitemap-index.xml`.
  - (7) Post-launch checks: Rich Results Test on 2 tool pages, PageSpeed Insights, `site:toolcraftweb.com` after ~1 week.
- [ ] **Step 8:** Commit `chore: security headers, robots, lighthouse ci, launch checklist`.

---

### Task 16: Content review gate and release

**Files:**
- Modify: whatever copy the user asks to change in `src/data/**`

- [ ] **Step 1:** Push the branch with all work (`git push -u origin <branch>`). Open a PR with `gh pr create` (the body ends with the attribution line). Expected: CI is green (`gh pr checks --watch`).
- [ ] **Step 2:** Once the user has connected Cloudflare Pages (checklist steps 1–2), share the PR preview URL and ask the user to review all copy: 20 tools, 3 hubs, home and legal pages. **Wait for the user's approval.** Apply the requested edits, then rerun `npm run build && npm test && npm run test:e2e`. Expected: PASS.
- [ ] **Step 3:** With the user's go-ahead, merge to `main` (`gh pr merge --squash`). Confirm the production deploy succeeds in Cloudflare, then smoke-check `https://toolcraftweb.com/`, `/svg-to-png/` and `/sitemap-index.xml` (all 200) with `curl -sI`.
- [ ] **Step 4:** Hand the user `docs/launch-checklist.md` steps 3–7.
