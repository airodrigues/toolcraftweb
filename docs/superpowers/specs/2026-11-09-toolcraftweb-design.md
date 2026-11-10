# ToolCraftWeb.com — Design Spec (v1 launch)

**Date:** 2026-11-09
**Status:** Approved by user (2026-11-09)
**Owner:** Alexandre Iglesias

## 1. Goal

Launch `toolcraftweb.com`: a programmatic-SEO site of 20 free, client-side web tools that captures global long-tail organic traffic (English only). Hosting is Cloudflare Pages, which costs close to nothing. The site launches without ads. The layout must be able to take ads later without layout shift (CLS).

**Success criteria**
- All 20 tool pages, 3 cluster hubs, the home page and the legal pages are live on `toolcraftweb.com` and pass the automated tests.
- Lighthouse ≥ 95 for Performance, SEO and Accessibility on tool pages, mobile profile.
- No user data leaves the browser. No third-party network requests except Cloudflare Web Analytics.
- Each page has substantive content of its own. None is a template with swapped names.
- The visual identity is "Workshop" (light) plus "Night Shift" (dark), as approved in brainstorming.

**Decisions taken (from brainstorming)**
| Topic | Decision |
|---|---|
| Business goal | Traffic and authority first, monetization later. Ad slots are reserved but disabled. |
| Language | English only. No i18n scaffolding. |
| Hosting / deploy | GitHub repo created by Claude via `gh`. Cloudflare Pages Git integration with auto deploy and branch previews. Domain is already on Cloudflare. |
| Brand | Built from scratch: "Workshop" direction. |
| Theme | Light and dark, following `prefers-color-scheme`, with a manual toggle that persists. |
| Stack | Astro (static output) with plain TypeScript widgets. Heavy libraries load on demand. |
| Content | Claude writes all copy. The user reviews it before launch. |

## 2. Review of the original strategy (changes adopted)

1. **FAQ rich results:** Google has limited FAQ rich results to authoritative government and health sites since 2023. `FAQPage` JSON-LD stays because it helps semantic understanding and AI search, but no rich-snippet gain is expected. `WebApplication` without ratings produces no rich result either.
2. **Scaled-content risk:** pages that differ only by name risk Google's "scaled content abuse" policy. Every page gets its own use cases, technical details and FAQs, and an example or a data table where one fits (§5).
3. **Cluster hub pages added:** `/image-converters/`, `/text-data-tools/` and `/css-design-tools/`, plus the home page. They anchor internal linking and topical authority.
4. **Inconsistencies resolved:** `/png-to-ico-32x32` is merged into `/png-to-ico`, which gets a size selector, to avoid keyword cannibalization. The aspect-ratio calculators belong to the CSS cluster. `/box-shadow-generator` is in scope. PNG→SVG and Image Resizer are out of scope.
5. **Technical notes:** Safari cannot encode WebP through canvas, so a WASM fallback is needed. ICO needs a custom encoder. Vector SVG→PDF needs jsPDF + svg2pdf.js. OffscreenCanvas is not needed.
6. **Stack:** Astro is chosen over Next.js because it ships zero JS by default.

## 3. Scope

### 3.1 Tools (20)

**Image Converters** (`image-converters`)
`svg-to-png`, `svg-to-ico`, `svg-to-pdf`, `png-to-ico`, `png-to-webp`, `webp-to-png`

**Text & Data Tools** (`text-data-tools`)
`json-to-csv`, `csv-to-json`, `yaml-to-json`, `remove-line-breaks-online`, `remove-extra-spaces-from-text`, `slugify-text-online`, `uuid-v4-generator`

**CSS & Design Calculators** (`css-design-tools`)
`px-to-rem-converter`, `rem-to-px-converter`, `aspect-ratio-calculator`, `aspect-ratio-calculator-16-9`, `aspect-ratio-calculator-4-3`, `video-bitrate-calculator`, `box-shadow-generator`

### 3.2 Supporting pages
Home `/` · 3 cluster hubs · `/about/` · `/contact/` · `/privacy/` · `/terms/` · `404` · `sitemap-index.xml` · `robots.txt`

### 3.3 Out of scope (next waves, each with its own spec)
- **Background remover.** It needs a spike first: model licensing (the `@imgly` package is AGPL, BRIA RMBG is non-commercial; candidates are MODNet, ISNet and BiRefNet), model weight (tens to hundreds of MB) and mobile performance.
- Image resizer, image compressor, PNG→SVG (vectorization).
- Ads (AdSense/Ezoic) and a consent banner (CMP).
- Other languages.

## 4. Architecture

```
src/
  data/
    clusters.ts          # cluster slug, name, intro copy, order
    tools/<slug>.ts      # one file per tool (ToolDefinition)
    index.ts             # aggregates + validates with Zod at build time
  engines/               # pure functions, no DOM, unit-tested
    image/  rasterize-svg.ts, encode-ico.ts, encode-webp.ts, svg-to-pdf.ts, zip.ts
    data/   json-to-csv.ts, csv-to-json.ts, yaml-to-json.ts
    text/   line-breaks.ts, extra-spaces.ts, slugify.ts, uuid.ts
    css/    px-rem.ts, aspect-ratio.ts, video-bitrate.ts, box-shadow.ts
  widgets/               # UI controllers: bind DOM <-> engine, one per engine family
  components/            # Header, Footer, Breadcrumbs, Dropzone, CodeArea, ResultPanel,
                         # Faq, RelatedTools, ToolCard, ThemeToggle, AdSlot, Logo
  layouts/Base.astro     # <head>, meta, canonical, OG, JSON-LD, theme bootstrap
  pages/
    index.astro
    [cluster]/index.astro      # getStaticPaths over clusters
    [tool]/index.astro         # getStaticPaths over tools
    about, contact, privacy, terms, 404
  styles/tokens.css, global.css
public/ robots.txt, _headers, _redirects, fonts/, favicons
tests/ unit (Vitest), e2e (Playwright)
```

**Unit boundaries**
- **Engine:** takes data in and returns data or errors (for example `jsonToCsv(text, { delimiter }) → { ok, csv } | { ok:false, error:{ message, line, column } }`). No DOM. Image engines may use browser APIs (Canvas, Blob) behind a small adapter, so they can be tested in a browser-mode or jsdom/canvas environment.
- **Widget:** reads the controls, calls the engine, renders the result, copy and download, and the errors. It knows nothing about SEO.
- **Page template:** renders the content from the `ToolDefinition` and mounts the widget named by `engine`, passing `engineConfig`.
- Several pages share one engine: px↔rem, the three aspect-ratio pages, the ICO encoder (svg-to-ico and png-to-ico), and the canvas rasterizer.

**Data flow (build):** `data/index.ts` validates every tool → `getStaticPaths` emits one HTML page per tool and per cluster → `@astrojs/sitemap` writes the sitemap → OG images are generated (Satori + resvg) as `/og/<slug>.png`.

**Data flow (runtime):** the static HTML loads. The tool's widget script (with its own hash) loads. Heavy libraries are lazily `import()`ed on first use and served from the same origin. All processing is local.

**URL rules:** tool pages sit at the root with a trailing slash (`/svg-to-png/`). Canonical URLs are absolute. `_redirects` issues a 301 from the non-slash form to the slash form and from `www` to the apex domain.

## 5. Data model

```ts
type ToolDefinition = {
  slug: string;                       // kebab-case, unique
  cluster: 'image-converters' | 'text-data-tools' | 'css-design-tools';
  catalogNo: string;                  // "001" — visual catalog numbering
  engine: EngineId;                   // which widget to mount
  engineConfig: Record<string, unknown>; // e.g. { input:'svg', output:'png' } or { preset:'16:9' }
  seo: {
    title: string;                    // ≤ 60 chars (validated)
    metaDescription: string;          // 120–160 chars (validated)
    h1: string;
    tagline: string;                  // one line under the H1
    shortName: string;                // used in cards / breadcrumbs ("SVG to PNG")
  };
  content: {
    howTo: string[];                  // 3–5 steps
    useCases: { title: string; body: string }[]; // 3–4
    details: string;                  // short markdown: how it works, limits, tips
    example?: { inputLabel: string; input: string; outputLabel: string; output: string };
    table?: { caption: string; headers: string[]; rows: string[][] };
    faqs: { q: string; a: string }[]; // 4–6, specific to this page
  };
  related: string[];                  // 3–5 slugs, must exist (validated)
  updated: string;                    // ISO date -> sitemap lastmod
};
```

**Build-time validation (the build fails on):** duplicate slugs, a broken `related` slug, a title or description outside its length limits, fewer than 4 FAQs, fewer than 3 use cases, a tool with no inbound related link (orphan), an unknown engine id.

**Content rules:** each page's copy is written for its exact intent. The 16:9 and 4:3 pages each carry their own resolution table and use cases (video/YouTube vs. presentations/photography/retro). Copy may not be duplicated across pages beyond short shared phrases such as the privacy line.

## 6. Page template (tool page)

1. Header: logo, cluster nav, theme toggle.
2. Breadcrumbs: Home › Cluster › Tool (`BreadcrumbList` JSON-LD).
3. **Above the fold:** catalog tag (`Image Converters / 001`), H1, tagline, **widget** (input "01 — INPUT", output "02 — OUTPUT"), privacy badge ("processed locally · 0 bytes sent"). On mobile the widget sits directly under the H1 and is still above the fold.
4. `<h2>How to …</h2>` with an `<ol>`.
5. `AdSlot` (renders nothing while ads are disabled; space is reserved only when they are enabled).
6. `<h2>Why use this tool</h2>`: use cases plus the privacy paragraph.
7. `<h2>Good to know</h2>`: details, plus the example or table when there is one.
8. `<h2>Frequently asked questions</h2>` using `<details>/<summary>`.
9. `<h2>Related tools</h2>`: tool cards plus a link to the cluster hub.
10. Footer: clusters, About, Contact, Privacy, Terms, Sitemap.

**Head:** title, meta description, canonical, OpenGraph and Twitter card (per-tool OG image), and JSON-LD `@graph` with `WebApplication` (free `Offer`, `applicationCategory: UtilitiesApplication`, `browserRequirements: Requires JavaScript`), `FAQPage` and `BreadcrumbList`. Home adds `WebSite` and `Organization`. Hubs use `CollectionPage` and `ItemList`.

## 7. Tool behaviour

| Tool | Behaviour | Tech |
|---|---|---|
| svg-to-png | file, drag and drop, or paste code; scale 1–8× or explicit W/H; transparent or solid background; preview; download | `<img>` + Canvas |
| svg-to-ico | multi-size ICO; sizes 16/32/48/64/128/256 selectable | Canvas + custom ICO encoder (PNG-in-ICO) |
| svg-to-pdf | vector PDF; page size Fit / A4 / Letter; orientation | jsPDF + svg2pdf.js, lazy |
| png-to-ico | same as svg-to-ico, from PNG/JPG; warns when the source is smaller than the largest selected size | Canvas + ICO encoder |
| png-to-webp | quality slider; before/after size; batch; zip download | `canvas.toBlob('image/webp')`; jSquash WASM fallback when unsupported (Safari) |
| webp-to-png | batch; individual or zip download | Canvas + fflate |
| json-to-csv | delimiter `,` `;` tab; nested objects flattened to dot-notation; arrays JSON-stringified; preview table; copy/download | custom engine |
| csv-to-json | auto-detect delimiter; header row on/off; type inference toggle; pretty/minified | Papa Parse |
| yaml-to-json | indent 2/4/minified; multi-document support; errors with line and column | js-yaml |
| remove-line-breaks-online | modes: remove / replace with space / keep paragraph breaks; char, word and line counters | regex |
| remove-extra-spaces-from-text | options: collapse spaces, tabs→space, trim lines, remove empty lines | regex |
| slugify-text-online | separator `-`/`_`; lowercase; strip diacritics; batch (one slug per line) | custom engine |
| uuid-v4-generator | 1–1000; uppercase / no hyphens / braces; copy all; download .txt | `crypto.randomUUID()` (fallback `getRandomValues`) |
| px-to-rem-converter / rem-to-px-converter | configurable root font size (default 16); live; reference table; batch (one value per line) | shared engine |
| aspect-ratio-calculator (+ 16-9, 4-3) | solve for the missing W/H; lock ratio; reduce ratio from W×H; visual preview; preset per page; resolution table | shared engine |
| video-bitrate-calculator | (a) resolution + fps + codec → recommended bitrate range (YouTube/streaming references, H.264/H.265/AV1); (b) bitrate × duration ↔ file size | reference tables + math |
| box-shadow-generator | multiple layers; offset/blur/spread/color/opacity/inset; live preview on light/dark card; presets; copy CSS | DOM + CSSOM |

**Common rules**
- No network request carries user data. Lazy libraries are self-hosted (bundled by Vite), never loaded from a CDN.
- Inline, friendly errors: invalid JSON/YAML/CSV shows the line and column; an SVG with no intrinsic size falls back to 512px with a notice; files over 50 MB trigger a warning; an unsupported file type gets a clear message.
- Accessibility: fully keyboard-operable; the dropzone wraps a real `<input type="file">`; results are announced through `aria-live`; visible focus styles.
- Shareable state in the query string where it fits (px-to-rem `?base=`, aspect-ratio values, box-shadow layers). Text and file content is never put in the URL.
- Copy to clipboard confirms with a short toast. Downloads use filenames derived from the input (`logo.svg` → `logo.png`).

## 8. Design system: "Workshop" / "Night Shift"

**Tokens (`tokens.css`)**
| Token | Light (Workshop) | Dark (Night Shift) |
|---|---|---|
| `--paper` | `#F4EFE6` | `#16140F` |
| `--ink` | `#1B1A17` | `#EDE6D8` |
| `--muted` | `#4A463F` | `#A79F90` |
| `--card` | `#FFFDF8` | `#1F1C16` |
| `--accent` | `#E4572E` | `#FF6B3D` |
| `--accent-text` (small text on paper) | darkened to pass AA (≈ `#B83D18`) | `#FF8A63` |
| `--grid` | `rgba(27,26,23,.06)` | `rgba(237,230,216,.05)` |

- Spacing on a 4px scale. Borders 1.5px in `--ink`. The signature effect is a hard offset shadow `4px 4px 0 var(--accent)` on primary buttons and active cards.
- **Type:** Fraunces (display/H1/H2), IBM Plex Sans (body), JetBrains Mono (labels, buttons, code, catalog numbers). Self-hosted WOFF2, Latin subset, `font-display: swap`, display font preloaded.
- **Motifs:** ruler-grid background, catalog numbering, mono uppercase section labels ("01 — INPUT"), dashed-border dropzones, a hand-drawn-style line icon per tool (inline SVG).
- **Logo:** "ToolCraft" wordmark in Fraunces plus the cut-corner accent square. A favicon set (ICO, SVG, apple-touch) is derived from it. 2–3 logo variants will be shown to the user before final implementation.
- **Theme bootstrap:** an inline `<head>` script sets `data-theme` from `localStorage`, falling back to `prefers-color-scheme`, before first paint. The toggle cycles light/dark and persists the choice.
- **Contrast:** every text/background pair meets WCAG 2.1 AA in both themes. Accent-colored text below 18px uses `--accent-text`.
- **Responsive:** breakpoints at 640 and 1024 px. The hero is two columns on desktop (copy | widget) and one column on mobile. No horizontal scroll.
- **AdSlot:** a component with fixed dimensions per placement. It renders nothing while `ADS_ENABLED=false`, so enabling ads later only reserves known space.

## 9. SEO infrastructure

- `@astrojs/sitemap` with `lastmod` taken from `updated`. `robots.txt` references the sitemap.
- Absolute canonical on every page. One H1 per page. Heading order enforced.
- Internal linking: tool → hub, tool → 3–5 siblings, hub → all its tools, home → hubs and featured tools. Build validation catches orphan pages and broken links.
- `_headers`: immutable caching for hashed assets; a strict CSP (`default-src 'self'`, plus the Cloudflare Web Analytics beacon and the hash of the inline theme script); `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy` minimal.
- After launch: register the site in Google Search Console and Bing Webmaster Tools and submit the sitemap. A step-by-step guide ships in `docs/launch-checklist.md`.

## 10. Analytics & legal

- **Cloudflare Web Analytics:** cookieless, so no consent banner is needed now.
- **Privacy Policy:** states that tools process data locally, names Cloudflare Web Analytics, and says there are no cookies. **Terms of Use**, **About** and **Contact** complete the set. The contact address is `hello@toolcraftweb.com`. The user sets it up with Cloudflare Email Routing after launch, forwarding to a personal inbox. A CMP and a privacy-policy update are required before ads are enabled (future wave).

## 11. Testing

- **Vitest (unit):** every engine. Covers normal cases, edge cases (CSV quoting and embedded newlines, deeply nested JSON, empty input, Unicode/diacritics in slugify, YAML multi-doc) and invalid input. Byte-level check of the ICO header and directory. UUID v4 regex and uniqueness over a sample.
- **Data validation tests:** the §5 rules run as tests and inside the build.
- **Playwright (e2e smoke):** for each of the 20 tools, load the page, use the widget with a fixture input, assert the output or download, and check light and dark themes. Plus one check of the 404 page and the theme persistence.
- **Lighthouse CI:** assertion ≥ 95 for Performance, SEO and Accessibility on a sample of tool pages.
- CI: GitHub Actions runs lint, typecheck, unit, build and e2e on every push and PR. Cloudflare Pages builds and deploys on its own.

## 12. Delivery & launch

1. `git init`, `.gitignore` (including `.superpowers/`, `node_modules/`, `dist/`), first commit.
2. Claude creates the GitHub repository with `gh repo create` and pushes.
3. User connects the repo in Cloudflare Pages (framework preset Astro, build `npm run build`, output `dist`), adds the custom domain `toolcraftweb.com`, and sets up the `www` redirect.
4. Build order: foundation and design system → Text & Data tools → CSS & Design tools → Image tools → hubs, home and legal pages → SEO, OG images, tests, Lighthouse.
5. User reviews all copy (on a preview deployment), then merges to `main`, which publishes all pages at once.

## 13. Risks

| Risk | Mitigation |
|---|---|
| Thin or duplicated content flagged | Content rules in §5, validation minimums, user review. |
| Safari WebP encoding | Feature-detect plus the jSquash WASM fallback. |
| SVG rendering differences (external fonts/images in an SVG don't load inside `<img>`) | Detect external references and warn; document it in "Good to know". |
| Large files freezing the tab | Size warning; batch work runs sequentially with progress; WASM in a Web Worker where it fits. |
| Lazy library weight | Libraries load only on the pages and actions that need them; per-page bundle budget checked in CI. |
