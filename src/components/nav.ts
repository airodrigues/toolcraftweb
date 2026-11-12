/** Cluster hub routes shared by the header, footer and home page, in nav order. */
import { clusters } from '../data/clusters';

export const HUBS = [...clusters]
  .sort((a, b) => a.order - b.order)
  .map((c) => ({ id: c.id, path: `/${c.id}/`, navLabel: c.navLabel, name: c.name }));
