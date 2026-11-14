import { z } from 'zod';

export const CLUSTER_IDS = ['image-converters', 'text-data-tools', 'css-design-tools'] as const;
export type ClusterId = (typeof CLUSTER_IDS)[number];

export const ENGINE_IDS = [
  'line-breaks',
  'extra-spaces',
  'slugify',
  'uuid',
  'json-to-csv',
  'csv-to-json',
  'yaml-to-json',
  'px-rem',
  'aspect-ratio',
  'video-bitrate',
  'box-shadow',
  'svg-to-png',
  'ico',
  'svg-to-pdf',
  'png-to-webp',
  'webp-to-png',
] as const;
export type EngineId = (typeof ENGINE_IDS)[number];

/**
 * Top-level paths a tool slug may not take: the cluster hubs (added below) and
 * the site pages and endpoints that live at the root.
 */
export const RESERVED_SLUGS = ['about', 'contact', 'privacy', 'terms', 'og', '404'] as const;

/**
 * The `engineConfig` each engine accepts. A widget gets its mode from `engine`
 * (passed to it as a prop); `engineConfig` only carries settings that differ
 * between tools sharing one engine, such as px-rem's direction. Every schema
 * is strict, so a misspelt or unexpected key fails the build.
 *
 * A widget task that needs settings replaces its `none` entry with a
 * `z.strictObject({...})` and reads them, typed, as `EngineConfig<'its-id'>`.
 */
const none = z.strictObject({});

export const engineConfigSchemas = {
  'line-breaks': none,
  'extra-spaces': none,
  slugify: none,
  uuid: none,
  'json-to-csv': none,
  'csv-to-json': none,
  'yaml-to-json': none,
  'px-rem': z.strictObject({ direction: z.enum(['px-to-rem', 'rem-to-px']) }),
  'aspect-ratio': z.strictObject({ preset: z.enum(['16:9', '4:3']).optional() }),
  'video-bitrate': none,
  'box-shadow': none,
  'svg-to-png': none,
  ico: z.strictObject({ input: z.enum(['svg', 'raster']) }),
  'svg-to-pdf': none,
  'png-to-webp': none,
  'webp-to-png': none,
} as const satisfies Record<EngineId, z.ZodType>;

export type EngineConfig<E extends EngineId = EngineId> = z.infer<(typeof engineConfigSchemas)[E]>;

const text = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be kebab-case');
const seoTitle = text.max(60);
const metaDescription = z.string().trim().min(120).max(160);

/** Every field of a tool except `engine` and `engineConfig`. Spec §5. */
const toolFields = {
  slug,
  cluster: z.enum(CLUSTER_IDS),
  catalogNo: z.string().regex(/^\d{3}$/, 'must be three digits, e.g. "001"'),
  seo: z.strictObject({
    title: seoTitle,
    metaDescription,
    h1: text,
    tagline: text,
    shortName: text,
  }),
  content: z.strictObject({
    /** H2 of the how-to section, phrased like the query. Defaults to "How to use the <shortName> tool". */
    howToTitle: text.max(70).startsWith('How to ', 'must start with "How to "').optional(),
    howTo: z.array(text).min(3).max(5),
    useCases: z.array(z.strictObject({ title: text, body: text })).min(3).max(4),
    details: text,
    example: z
      .strictObject({
        inputLabel: text,
        input: text,
        outputLabel: text,
        output: text,
        /**
         * Example blocks wrap long lines by default. Set `false` where line
         * structure matters (CSV, aligned code); the block then scrolls sideways
         * and is keyboard-focusable.
         */
        wrap: z.boolean().optional(),
      })
      .optional(),
    table: z
      .strictObject({
        caption: text,
        headers: z.array(text).min(1),
        rows: z.array(z.array(z.string())).min(1),
      })
      .refine((t) => t.rows.every((r) => r.length === t.headers.length), {
        message: 'every table row must have one cell per header',
      })
      .optional(),
    faqs: z.array(z.strictObject({ q: text, a: text })).min(4).max(6),
  }),
  related: z.array(slug).min(3).max(5),
  updated: z.iso.date(),
};

const toolBaseSchema = z.strictObject(toolFields);
type ToolBase = z.infer<typeof toolBaseSchema>;

/**
 * A tool is one variant per engine, so `engineConfig` is checked against the
 * schema for its own `engine` (and typed accordingly in the data files).
 */
export type ToolDefinition = {
  [E in EngineId]: ToolBase & { engine: E; engineConfig: EngineConfig<E> };
}[EngineId];

function variant(engine: EngineId) {
  return z.strictObject({ ...toolFields, engine: z.literal(engine), engineConfig: engineConfigSchemas[engine] });
}

type Variant = ReturnType<typeof variant>;

/** Spec §5. Length and count limits are what the build enforces (spec §2, §5). */
export const toolSchema = z.discriminatedUnion(
  'engine',
  ENGINE_IDS.map(variant) as [Variant, ...Variant[]],
) as unknown as z.ZodType<ToolDefinition>;

export function countWords(markdown: string): number {
  return markdown.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export const clusterSchema = z.strictObject({
  id: z.enum(CLUSTER_IDS),
  name: text,
  navLabel: text,
  tagline: text,
  /** Markdown, 150–300 words. */
  intro: text.refine((s) => {
    const n = countWords(s);
    return n >= 150 && n <= 300;
  }, 'intro must be 150–300 words'),
  order: z.number().int().positive(),
  seoTitle,
  metaDescription,
});

export type Cluster = z.infer<typeof clusterSchema>;

/**
 * Cross-record rules the per-item schemas cannot see. Returns human-readable
 * errors; an empty array means the catalog is valid. Per-tool shape rules
 * (lengths, counts, 3–5 related, engineConfig) belong to `toolSchema`.
 */
export function validateCatalog(tools: ToolDefinition[], clusters: Cluster[]): string[] {
  const errors: string[] = [];

  for (const cluster of clusters) {
    const result = clusterSchema.safeParse(cluster);
    if (!result.success) {
      errors.push(`cluster "${cluster.id}" is invalid: ${z.prettifyError(result.error)}`);
    }
  }
  const clusterIds = new Set<string>();
  const orders = new Set<number>();
  for (const c of clusters) {
    if (clusterIds.has(c.id)) errors.push(`duplicate cluster id "${c.id}"`);
    clusterIds.add(c.id);
    if (orders.has(c.order)) errors.push(`duplicate cluster order ${c.order} ("${c.id}")`);
    orders.add(c.order);
  }
  for (const id of CLUSTER_IDS) {
    if (!clusterIds.has(id)) errors.push(`cluster "${id}" is missing from the cluster list`);
  }

  const reserved = new Set<string>([...RESERVED_SLUGS, ...CLUSTER_IDS]);
  const slugs = new Set<string>();
  const catalogNos = new Set<string>();
  for (const tool of tools) {
    if (slugs.has(tool.slug)) errors.push(`duplicate slug "${tool.slug}"`);
    slugs.add(tool.slug);
    if (reserved.has(tool.slug)) {
      errors.push(`slug "${tool.slug}" is reserved (a cluster hub or site page uses /${tool.slug}/)`);
    }
    if (catalogNos.has(tool.catalogNo)) {
      errors.push(`duplicate catalogNo "${tool.catalogNo}" ("${tool.slug}")`);
    }
    catalogNos.add(tool.catalogNo);
    if (!clusterIds.has(tool.cluster)) {
      errors.push(`"${tool.slug}" belongs to unknown cluster "${tool.cluster}"`);
    }
  }

  const inbound = new Set<string>();
  for (const tool of tools) {
    const seen = new Set<string>();
    for (const target of tool.related) {
      if (seen.has(target)) errors.push(`"${tool.slug}" lists related slug "${target}" twice`);
      seen.add(target);
      if (target === tool.slug) {
        errors.push(`"${tool.slug}" relates to itself`);
      } else if (!slugs.has(target)) {
        errors.push(`"${tool.slug}" relates to unknown slug "${target}"`);
      } else {
        inbound.add(target);
      }
    }
  }
  for (const slug of slugs) {
    if (!inbound.has(slug)) errors.push(`"${slug}" is orphaned (no inbound related links)`);
  }

  return errors;
}

/**
 * Validate the modules of `src/data/tools/*.ts` (path → module) and return
 * the tools sorted by catalog number. Throws one error listing every problem.
 * Per-file problems (schema, slug ≠ file name) are reported first; the
 * cross-record checks only run once every file is valid, so a broken file
 * cannot cause misleading "unknown slug" or "orphaned" errors elsewhere.
 */
export function loadCatalog(modules: Record<string, { default: unknown }>, clusters: Cluster[]): ToolDefinition[] {
  const errors: string[] = [];
  const loaded: ToolDefinition[] = [];

  for (const [path, mod] of Object.entries(modules)) {
    const result = toolSchema.safeParse(mod.default);
    if (!result.success) {
      errors.push(`${path}: ${z.prettifyError(result.error)}`);
      continue;
    }
    const expected = path.replace(/^.*\//, '').replace(/\.ts$/, '');
    if (result.data.slug !== expected) {
      errors.push(`${path}: slug "${result.data.slug}" must match its file name "${expected}"`);
    }
    loaded.push(result.data);
  }

  if (errors.length === 0) errors.push(...validateCatalog(loaded, clusters));
  if (errors.length > 0) throw new Error('Catalog invalid:\n' + errors.join('\n'));

  return loaded.sort((a, b) => a.catalogNo.localeCompare(b.catalogNo));
}
