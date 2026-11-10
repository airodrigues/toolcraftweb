import { z } from 'zod';
import { clusters } from './clusters';
import { toolSchema, validateCatalog, type Cluster, type ClusterId, type ToolDefinition } from './schema';

export type { Cluster, ClusterId, EngineId, ToolDefinition } from './schema';
export { clusters };

/**
 * Every `./tools/<slug>.ts` default-exports one ToolDefinition. The glob may
 * match nothing (tools are added incrementally); an empty catalog is valid.
 */
const modules = import.meta.glob<{ default: unknown }>('./tools/*.ts', { eager: true });

function load(): ToolDefinition[] {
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

  errors.push(...validateCatalog(loaded, clusters));
  if (errors.length > 0) throw new Error('Catalog invalid:\n' + errors.join('\n'));

  return loaded.sort((a, b) => a.catalogNo.localeCompare(b.catalogNo));
}

export const tools: ToolDefinition[] = load();

export function getTool(slug: string): ToolDefinition | undefined {
  return tools.find((t) => t.slug === slug);
}

export function getCluster(id: ClusterId): Cluster | undefined {
  return clusters.find((c) => c.id === id);
}

export function toolsByCluster(id: ClusterId): ToolDefinition[] {
  return tools.filter((t) => t.cluster === id);
}
