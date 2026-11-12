import { clusters } from './clusters';
import { loadCatalog, type Cluster, type ClusterId, type ToolDefinition } from './schema';

export type { Cluster, ClusterId, EngineConfig, EngineId, ToolDefinition } from './schema';
export { clusters };

/**
 * Every `./tools/<slug>.ts` default-exports one ToolDefinition. The glob may
 * match nothing (tools are added incrementally); an empty catalog is valid.
 */
const modules = import.meta.glob<{ default: unknown }>('./tools/*.ts', { eager: true });

export const tools: ToolDefinition[] = loadCatalog(modules, clusters);

export function getTool(slug: string): ToolDefinition | undefined {
  return tools.find((t) => t.slug === slug);
}

export function getCluster(id: ClusterId): Cluster | undefined {
  return clusters.find((c) => c.id === id);
}

export function toolsByCluster(id: ClusterId): ToolDefinition[] {
  return tools.filter((t) => t.cluster === id);
}
