/**
 * /third-party-licenses.txt: the full licence text of every third-party
 * library and typeface that ships to the browser (list: src/lib/licenses.ts),
 * read verbatim from node_modules at build time.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { APIRoute } from 'astro';
import { SITE } from '../config';
import { BUNDLED, FONTS, licenseText } from '../lib/licenses';

const read = (file: string) => readFileSync(join(process.cwd(), 'node_modules', file), 'utf8');

export const GET: APIRoute = () => {
  const body = [
    `${SITE.name} (${SITE.url}): third-party notices`,
    '',
    'The tools on this site run in your browser using the open-source software below.',
    'Each entry gives the project, its licence and copyright notice, then the licence text as published by its authors.',
    '',
    '# Libraries',
    '',
    ...BUNDLED.map((n) => licenseText(n, read)),
    '# Typefaces',
    '',
    ...FONTS.map((n) => licenseText(n, read)),
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
