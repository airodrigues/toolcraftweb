/**
 * Open Graph cards (1200×630) in the Workshop light style: paper with the
 * ruler grid, a mono kicker, the Fraunces title on a card with the accent
 * offset shadow, the logo and the domain. `ogCardTree` returns a plain
 * element tree that satori renders at build time (src/pages/og/[slug].png.ts);
 * it never reaches a client bundle.
 *
 * Satori rules this tree follows: every element with more than one child sets
 * `display: 'flex'`, and colours are literal values (no CSS variables). The
 * hex values are the spec §8 light tokens.
 */
import type { Cluster, ToolDefinition } from '../../data/schema';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Spec §8, Workshop (light). */
const T = {
  paper: '#f4efe6',
  ink: '#1b1a17',
  muted: '#4a463f',
  card: '#fffdf8',
  accent: '#e4572e',
  accentText: '#b83d18',
  grid: 'rgba(27, 26, 23, 0.06)',
} as const;

export interface OgCardProps {
  /** Mono label above the title, e.g. "Image Converters / 001". */
  kicker: string;
  /** Large Fraunces title, e.g. a tool's `seo.shortName`. */
  title: string;
  theme: 'light';
}

export interface OgElement {
  type: string;
  props: {
    style?: Record<string, string | number>;
    children?: OgChild | OgChild[];
    [key: string]: unknown;
  };
}
type OgChild = OgElement | string;

function el(type: string, style: Record<string, string | number>, children?: OgChild | OgChild[], extra = {}): OgElement {
  return { type, props: { style, ...extra, ...(children === undefined ? {} : { children }) } };
}

/** The cut-corner accent mark of the logo, as an inline SVG image. */
const MARK_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M0 0H100V62L62 100H0Z" fill="${T.accent}"/></svg>`,
)}`;

function logo(): OgElement {
  return el('div', { display: 'flex', alignItems: 'center' }, [
    el('img', { width: 46, height: 46, marginRight: 16 }, undefined, { src: MARK_SVG, width: 46, height: 46 }),
    el('div', { display: 'flex', fontFamily: 'Fraunces', fontWeight: 700, fontSize: 44, color: T.ink, letterSpacing: -0.8 }, [
      'Tool',
      el('span', { fontStyle: 'italic', color: T.accent }, 'Craft'),
    ]),
    el(
      'div',
      {
        display: 'flex',
        marginLeft: 10,
        marginBottom: 18,
        paddingTop: 3,
        paddingRight: 5,
        paddingBottom: 3,
        paddingLeft: 7,
        border: `2.5px solid ${T.ink}`,
        fontFamily: 'JetBrains Mono',
        fontWeight: 600,
        fontSize: 18,
        letterSpacing: 2.5,
        color: T.ink,
      },
      'WEB',
    ),
  ]);
}

/** Title size steps down for longer titles so each card stays on two lines at most. */
function titleSize(title: string): number {
  if (title.length <= 14) return 104;
  if (title.length <= 22) return 88;
  if (title.length <= 32) return 72;
  return 60;
}

export function ogCardTree(p: OgCardProps): OgElement {
  return el(
    'div',
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      paddingTop: 60,
      paddingRight: 72,
      paddingBottom: 52,
      paddingLeft: 72,
      backgroundColor: T.paper,
      backgroundImage: `linear-gradient(to right, ${T.grid} 2px, transparent 2px), linear-gradient(to bottom, ${T.grid} 2px, transparent 2px)`,
      backgroundSize: '40px 40px',
      fontFamily: 'IBM Plex Sans',
      color: T.ink,
    },
    [
      el('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' }, [
        logo(),
        el(
          'div',
          {
            display: 'flex',
            fontFamily: 'JetBrains Mono',
            fontWeight: 600,
            fontSize: 20,
            letterSpacing: 2.4,
            textTransform: 'uppercase',
            color: T.muted,
          },
          'Free · Private',
        ),
      ]),
      el('div', { display: 'flex', flexDirection: 'column' }, [
        el(
          'div',
          {
            display: 'flex',
            marginBottom: 22,
            fontFamily: 'JetBrains Mono',
            fontWeight: 600,
            fontSize: 26,
            letterSpacing: 3,
            textTransform: 'uppercase',
            color: T.accentText,
          },
          p.kicker,
        ),
        el(
          'div',
          {
            display: 'flex',
            alignSelf: 'flex-start',
            maxWidth: 1040,
            paddingTop: 22,
            paddingRight: 40,
            paddingBottom: 30,
            paddingLeft: 40,
            backgroundColor: T.card,
            border: `3px solid ${T.ink}`,
            boxShadow: `14px 14px 0 0 ${T.accent}`,
          },
          el(
            'div',
            {
              display: 'flex',
              fontFamily: 'Fraunces',
              fontWeight: 700,
              fontSize: titleSize(p.title),
              lineHeight: 1.05,
              letterSpacing: -2,
              color: T.ink,
            },
            p.title,
          ),
        ),
      ]),
      el(
        'div',
        {
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: 22,
          borderTop: `2px dashed ${T.ink}`,
          fontFamily: 'JetBrains Mono',
          fontWeight: 600,
          fontSize: 24,
          letterSpacing: 1,
        },
        [
          el('div', { display: 'flex', color: T.ink }, 'toolcraftweb.com'),
          el('div', { display: 'flex', color: T.muted, fontWeight: 400 }, 'Runs in your browser · 0 bytes uploaded'),
        ],
      ),
    ],
  );
}

export interface OgCard {
  /** File name under /og/: a tool slug, a cluster id, or `home`. */
  slug: string;
  kicker: string;
  title: string;
}

/** Every OG card the site publishes: home, one per cluster hub, one per tool. */
export function ogCards(
  tools: Pick<ToolDefinition, 'slug' | 'cluster' | 'catalogNo' | 'seo'>[],
  clusters: Pick<Cluster, 'id' | 'name' | 'order'>[],
): OgCard[] {
  const clusterName = new Map(clusters.map((c) => [c.id, c.name]));
  const plural = (n: number) => `${n} ${n === 1 ? 'tool' : 'tools'}`;
  return [
    { slug: 'home', kicker: `Catalog / ${plural(tools.length)}`, title: 'Tools for files, data & CSS' },
    ...clusters.map((c) => ({
      slug: c.id,
      kicker: `Workbench ${String(c.order).padStart(2, '0')} / ${plural(tools.filter((t) => t.cluster === c.id).length)}`,
      title: c.name,
    })),
    ...tools.map((t) => ({
      slug: t.slug,
      kicker: `${clusterName.get(t.cluster) ?? t.cluster} / ${t.catalogNo}`,
      title: t.seo.shortName,
    })),
  ];
}
