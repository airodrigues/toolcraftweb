/**
 * The third-party notices on /about/ and /third-party-licenses.txt must match
 * what actually ships: every package the client code imports (and their
 * runtime dependencies) is listed, and each entry's licence and copyright
 * line agree with the files in node_modules.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED, FONTS, NOT_BUNDLED, licenseLabel, licenseText } from '../../src/lib/licenses';

const root = process.cwd();
const pkgJson = (name: string) =>
  JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')) as {
    license: string;
    dependencies?: Record<string, string>;
  };

/** Client-reachable source: widgets, their client helpers, engines, components, layout and styles. */
const CLIENT_DIRS = ['src/widgets', 'src/lib/client', 'src/engines', 'src/components', 'src/layouts', 'src/styles'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

/** "@scope/name/sub?x" → "@scope/name"; "name/sub" → "name". */
const pkgOf = (spec: string) => spec.split('?')[0]!.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');

function importedPackages(): Set<string> {
  const found = new Set<string>();
  const re = /(?:from\s+|import\s*\(\s*)['"]([^./'"][^'"]*)['"]/g;
  for (const dir of CLIENT_DIRS) {
    for (const f of files(join(root, dir))) {
      if (!/\.(ts|astro)$/.test(f)) continue;
      for (const m of readFileSync(f, 'utf8').matchAll(re)) {
        const pkg = pkgOf(m[1]!);
        if (!pkg.startsWith('node:') && pkg !== 'astro' && !pkg.startsWith('astro:')) found.add(pkg);
      }
    }
  }
  return found;
}

describe('third-party notices', () => {
  const listed = new Set(BUNDLED.map((n) => n.pkg));
  const fontPkgs = new Set(FONTS.map((n) => n.pkg));

  it('list every package the client code imports, and their runtime dependencies', () => {
    const seen = new Set<string>();
    const queue = [...importedPackages()].filter((p) => !fontPkgs.has(p));
    expect(queue).toEqual(expect.arrayContaining(['papaparse', 'js-yaml', 'fflate', '@jsquash/webp', 'jspdf', 'svg2pdf.js']));
    while (queue.length) {
      const p = queue.shift()!;
      if (seen.has(p) || NOT_BUNDLED.some((n) => n.pkg === p)) continue;
      seen.add(p);
      expect(listed.has(p), `${p} is bundled but not listed`).toBe(true);
      queue.push(...Object.keys(pkgJson(p).dependencies ?? {}));
    }
  });

  it('list every font package the site serves', () => {
    for (const p of importedPackages()) {
      if (p.startsWith('@fontsource')) expect(fontPkgs.has(p), p).toBe(true);
    }
  });

  it('match each package licence field and copyright line', () => {
    for (const n of [...BUNDLED, ...FONTS]) {
      if (n.checkPackageLicense !== false) expect(pkgJson(n.pkg).license, n.name).toBe(n.license);
      const file = join(root, 'node_modules', n.licenseFile);
      expect(existsSync(file), n.licenseFile).toBe(true);
      expect(readFileSync(file, 'utf8'), `${n.name} copyright`).toContain(n.copyrightInFile ?? n.copyright);
    }
  });

  it('carry the full Apache-2.0 text for jSquash', () => {
    const text = licenseText(BUNDLED.find((n) => n.pkg === '@jsquash/webp')!, (file) =>
      readFileSync(join(root, 'node_modules', file), 'utf8'),
    );
    expect(text).toContain('Apache License');
    expect(text).toContain('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION');
    expect(text).toContain('END OF TERMS AND CONDITIONS');
  });

  it('give every not-bundled package a reason', () => {
    for (const n of NOT_BUNDLED) expect(n.reason.length, n.pkg).toBeGreaterThan(10);
  });
});

describe('licenseLabel', () => {
  it('reads SPDX expressions as plain labels', () => {
    expect(licenseLabel('MIT')).toBe('MIT');
    expect(licenseLabel('Apache-2.0')).toBe('Apache-2.0');
    expect(licenseLabel('(MIT AND Zlib)')).toBe('MIT and Zlib');
    expect(licenseLabel('OFL-1.1')).toBe('SIL Open Font License 1.1');
  });
});
