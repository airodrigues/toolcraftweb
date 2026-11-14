/**
 * Static OG images: /og/<tool slug>.png, /og/<cluster id>.png and /og/home.png,
 * rendered once at build time (satori + resvg). Nothing here ships to the client.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { clusters, tools } from '../../data/index';
import { ogCards, ogCardTree, type OgCard } from '../../lib/og/card';
import { renderOgPng } from '../../lib/og/render';

export const getStaticPaths = (() =>
  ogCards(tools, clusters).map((card) => ({ params: { slug: card.slug }, props: { card } }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ card: OgCard }> = async ({ props }) => {
  const { kicker, title } = props.card;
  const png = await renderOgPng(ogCardTree({ kicker, title, theme: 'light' }));
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
