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

const text = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be kebab-case');
const seoTitle = text.max(60);
const metaDescription = z.string().trim().min(120).max(160);

/** Spec §5. Length and count limits are what the build enforces (spec §2, §5). */
export const toolSchema = z.strictObject({
  slug,
  cluster: z.enum(CLUSTER_IDS),
  catalogNo: z.string().regex(/^\d{3}$/, 'must be three digits, e.g. "001"'),
  engine: z.enum(ENGINE_IDS),
  engineConfig: z.record(z.string(), z.unknown()),
  seo: z.strictObject({
    title: seoTitle,
    metaDescription,
    h1: text,
    tagline: text,
    shortName: text,
  }),
  content: z.strictObject({
    howTo: z.array(text).min(3).max(5),
    useCases: z.array(z.strictObject({ title: text, body: text })).min(3).max(4),
    details: text,
    example: z
      .strictObject({ inputLabel: text, input: text, outputLabel: text, output: text })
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
});

export type ToolDefinition = z.infer<typeof toolSchema>;

export function countWords(markdown: string): number {
  return markdown.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export const clusterSchema = z.strictObject({
  id: z.enum(CLUSTER_IDS),
  name: text,
  navLabel: text,
  tagline: text,
  intro: text.refine((s) => {
    const n = countWords(s);
    return n >= 150 && n <= 300;
  }, 'intro must be 150–300 words'),
  order: z.number().int().positive(),
  seoTitle,
  metaDescription,
});

export type Cluster = {
  id: ClusterId;
  name: string;
  navLabel: string;
  tagline: string;
  /** Markdown, 150–300 words. */
  intro: string;
  order: number;
  seoTitle: string;
  metaDescription: string;
};

/**
 * Cross-record rules the per-item schemas cannot see. Returns human-readable
 * errors; an empty array means the catalog is valid. Per-tool shape rules
 * (lengths, counts, 3–5 related) belong to `toolSchema`.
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
  for (const c of clusters) {
    if (clusterIds.has(c.id)) errors.push(`duplicate cluster id "${c.id}"`);
    clusterIds.add(c.id);
  }

  const slugs = new Set<string>();
  const catalogNos = new Set<string>();
  for (const tool of tools) {
    if (slugs.has(tool.slug)) errors.push(`duplicate slug "${tool.slug}"`);
    slugs.add(tool.slug);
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
