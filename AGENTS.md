# AGENTS.md

Guidance for any AI coding agent working in this repository.

## What this is

`toolcraftweb.com` is a programmatic-SEO site of small, free web tools. Every tool runs entirely in the browser: no user data ever leaves the page. v1 ships 20 tool pages, 3 cluster hubs, a home page and legal pages.

- **Stack:** Astro (static output), TypeScript strict, Zod, Vitest (+ jsdom), Playwright, Fontsource (self-hosted fonts).
- **Hosting:** Cloudflare Pages, auto-deployed from GitHub (`airodrigues/toolcraftweb`, private). Production branch is `main`.
- **Design system:** "Workshop" (light) and "Night Shift" (dark).
- **Owner:** writes in Portuguese (reply in Portuguese). All site copy, code, comments and commit messages are in English.

## Source of truth

Read these before changing anything. When they disagree, the spec wins.

| Document | Path |
|---|---|
| Design spec (binding) | `docs/superpowers/specs/2026-11-09-toolcraftweb-design.md` |
| Implementation plan (16 tasks) | `docs/superpowers/plans/2026-11-09-toolcraftweb-v1.md` |
| Progress ledger (local, git-ignored) | `.superpowers/sdd/2026-11-09-toolcraftweb-v1/progress.md` |

The ledger records which tasks are complete, every ruling made where the plan was ambiguous, and deferred findings. It is git-ignored, so it exists only on the owner's machine. If it is missing, reconstruct progress from `git log` and the plan.

## Current status

Work happens on branch `feat/v1-launch`. Do not commit to `main`; merging to `main` deploys to production and needs the owner's explicit go-ahead (plan Task 16).

| Tasks | State |
|---|---|
| 1–15: scaffold through security headers, Lighthouse CI and the launch checklist | Done, reviewed |
| Final whole-branch review and its fix wave | Done (`final-review.md` and `final-fix-report.md` in the ledger folder) |
| 16: content review by the owner, the launch checklist (`docs/launch-checklist.md`), then release | Pending (owner) |

The background remover is deferred to a later wave (needs a licensing and bundle-weight investigation first).

This table goes stale. Check `git log` and the ledger for the real state.

Analytics: the Cloudflare Web Analytics beacon is rendered by `src/layouts/Base.astro` only when the build-time env var `PUBLIC_CF_BEACON_TOKEN` is set (Cloudflare Pages production). It runs with `spa: false`, which the Privacy page relies on. Local builds and tests have no token, so no beacon.

## Commands

```bash
npm run dev          # dev server
npm run build        # astro check + astro build (fails on type or catalog errors)
npm test             # Vitest unit tests
npm run test:e2e     # Playwright (chromium + webkit); builds and previews on port 4321
npm run typecheck    # astro check
```

Node version: see `.nvmrc`. Astro 7 needs Node ≥ 22.23.4.

## Architecture

```
src/data/schema.ts        Zod schema for a tool; ENGINE_IDS
src/data/tools/<slug>.ts  one file per tool: copy, SEO fields, engine + engineConfig
src/data/index.ts         loads and cross-validates the catalog (the build fails on errors)
src/data/clusters.ts      the 3 clusters (hub pages)
src/engines/**            pure logic, no DOM; returns EngineResult (src/engines/result.ts)
src/widgets/<W>.astro     widget markup; root has data-widget="<engineId>" plus explicit data-* settings
src/widgets/<w>.client.ts binds the DOM to an engine; loaded only on pages that use it
src/widgets/registry.ts   EngineId → widget component
src/lib/client/ui.ts      shared copy / download / toast / announce helpers
src/lib/seo/              JSON-LD and meta builders
src/lib/markdown.ts       tiny markdown → HTML for long-form tool copy
src/pages/[tool]/         one static page per tool, at the site root (/svg-to-png/)
src/pages/[cluster]/      hub pages
tests/unit/**  tests/e2e/**  tests/fixtures/**
```

### Adding a tool

1. Write failing unit tests for the engine in `tests/unit/engines/...`, then the engine in `src/engines/...`. Engines are pure and return `ok(...)` or `fail(...)`.
2. Add the widget pair (`.astro` + `.client.ts`) and replace the `PendingWidget` entry in `src/widgets/registry.ts`, following the convention in its header comment: the widget takes its mode from the `engine` prop; anything the client needs is an explicit `data-*` attribute on the root (there is no generic `data-config`); element ids derive from `slug`; client scripts find elements inside their own root by `data-field`; option groups are `<fieldset class="widget-options">` + `<legend>`. Never import from `src/data` in client code (it would bundle Zod).
3. Add `src/data/tools/<slug>.ts`. Examples in the copy must be generated from the real engine, not written by hand.
4. Add an icon, then an e2e spec in `tests/e2e/tools/`.
5. Use the shared helpers in `src/lib/client/` for copy, download and toasts. Do not re-implement them per widget.

## Rules that fail the build or the review

- **Privacy:** no user data in any network request. No third-party origins except the Cloudflare Web Analytics beacon. Libraries are bundled and served from the same origin, never from a CDN. No Google Fonts.
- **Heavy libraries** (papaparse, js-yaml, jspdf, etc.) are loaded with dynamic `import()` from the widget, never eagerly.
- **Catalog limits:** title ≤ 60 characters; meta description 120–160; 4–6 FAQs; 3–4 use cases; 3–5 how-to steps; 3–5 related slugs. `related` may only name tools that already exist, and no tool may be an orphan.
- **Copy accuracy:** every claim on a tool page must match what the engine and widget actually do.
- **URLs:** tools live at the root with a trailing slash; canonicals are absolute; `trailingSlash: 'always'`.
- **Design tokens:** exactly the table in spec §8. Every text pair meets WCAG 2.1 AA.
- **Theme:** `data-theme` on `<html>`, set before first paint from `localStorage['tcw-theme']`, falling back to `prefers-color-scheme`.
- **Quality bar:** Lighthouse ≥ 95 (Performance, SEO, Accessibility, mobile) on tool pages.
- **Ads:** `SITE.adsEnabled` is `false`; `AdSlot` renders nothing until it is turned on.
- **Fixtures** under `tests/fixtures/` are byte-exact (BOM, CRLF). Never normalise their line endings.

## Working conventions

- Test-driven: failing test first, then the implementation.
- Before claiming something works, run the unit tests, `astro check`, the build and the relevant Playwright specs, and report the real output.
- Conventional commits (`feat:`, `fix:`, `chore:`, `docs:`). Stage explicit paths; the repo lives in OneDrive and stray files appear.
- Do not push to `main`, merge, or change Cloudflare or GitHub settings without asking the owner.
- When the plan is ambiguous, decide using the spec, and record the decision and its cost in the ledger.
