/**
 * Third-party software that ships to visitors' browsers, with its licence and
 * copyright notice. Shown on /about/#licenses; the full licence texts are
 * served at /third-party-licenses.txt (src/pages/third-party-licenses.txt.ts),
 * read from node_modules at build time.
 *
 * tests/unit/licenses.test.ts keeps this list honest: every package the
 * client code imports, and every runtime dependency of those, must be here
 * (or in NOT_BUNDLED with a reason), and each licence field and copyright
 * line must match the package's own files.
 *
 * Build-time tools (Astro, satori, resvg, the static Fraunces used for the OG
 * cards) are not listed: none of their code or font data ships to the page.
 */

export interface Notice {
  /** Display name. */
  name: string;
  /** The npm package it ships in. */
  pkg: string;
  /** SPDX expression, exactly as the package's `license` field states it. */
  license: string;
  /** Copyright notice as displayed. */
  copyright: string;
  /** A substring of the licence file that proves `copyright`, when the display form differs. */
  copyrightInFile?: string;
  /** Licence file, relative to node_modules. */
  licenseFile: string;
  /** Project home. */
  url: string;
  /** What the site uses it for. */
  usedFor: string;
  /** False when the entry is a component inside `pkg` under its own licence (libwebp inside jSquash). */
  checkPackageLicense?: boolean;
}

export const BUNDLED: Notice[] = [
  {
    name: 'Papa Parse',
    pkg: 'papaparse',
    license: 'MIT',
    copyright: 'Copyright (c) 2015 Matthew Holt',
    licenseFile: 'papaparse/LICENSE',
    url: 'https://www.papaparse.com/',
    usedFor: 'CSV parsing and writing (JSON to CSV, CSV to JSON)',
  },
  {
    name: 'js-yaml',
    pkg: 'js-yaml',
    license: 'MIT',
    copyright: 'Copyright (C) 2011-2015 by Vitaly Puzrin',
    licenseFile: 'js-yaml/LICENSE',
    url: 'https://github.com/nodeca/js-yaml',
    usedFor: 'YAML parsing (YAML to JSON)',
  },
  {
    name: 'fflate',
    pkg: 'fflate',
    license: 'MIT',
    copyright: 'Copyright (c) 2026 Arjun Barrett',
    licenseFile: 'fflate/LICENSE',
    url: 'https://github.com/101arrowz/fflate',
    usedFor: 'ZIP archives for batch downloads, and compression inside jsPDF',
  },
  {
    name: 'jSquash WebP',
    pkg: '@jsquash/webp',
    license: 'Apache-2.0',
    copyright: 'Copyright 2023 jamsinclair',
    copyrightInFile: 'Copyright [2023] jamsinclair',
    licenseFile: '@jsquash/webp/LICENSE',
    url: 'https://github.com/jamsinclair/jSquash',
    usedFor: 'WebP encoding in browsers that cannot encode WebP natively (PNG to WebP)',
  },
  {
    name: 'libwebp (compiled to WebAssembly inside jSquash WebP)',
    pkg: '@jsquash/webp',
    license: 'BSD-3-Clause',
    copyright: 'Copyright (c) 2010, Google Inc. All rights reserved.',
    licenseFile: '@jsquash/webp/codec/LICENSE.codec.md',
    url: 'https://chromium.googlesource.com/webm/libwebp',
    usedFor: 'The WebP encoder itself',
    checkPackageLicense: false,
  },
  {
    name: 'wasm-feature-detect',
    pkg: 'wasm-feature-detect',
    license: 'Apache-2.0',
    copyright: 'Copyright 2017 Google Inc.',
    licenseFile: 'wasm-feature-detect/LICENSE',
    url: 'https://github.com/GoogleChromeLabs/wasm-feature-detect',
    usedFor: 'Choosing the fastest WebP encoder build your browser supports',
  },
  {
    name: 'jsPDF',
    pkg: 'jspdf',
    license: 'MIT',
    copyright: 'Copyright (c) 2010-2025 James Hall; (c) 2015-2025 yWorks GmbH',
    copyrightInFile: '(c) 2010-2025 James Hall',
    licenseFile: 'jspdf/LICENSE',
    url: 'https://github.com/parallax/jsPDF',
    usedFor: 'Writing PDF files (SVG to PDF)',
  },
  {
    name: 'svg2pdf.js',
    pkg: 'svg2pdf.js',
    license: 'MIT',
    copyright: 'Copyright (c) 2015-2026 yWorks GmbH',
    licenseFile: 'svg2pdf.js/LICENSE',
    url: 'https://github.com/yWorks/svg2pdf.js',
    usedFor: 'Drawing SVG as vectors into the PDF (SVG to PDF)',
  },
  {
    name: '@babel/runtime',
    pkg: '@babel/runtime',
    license: 'MIT',
    copyright: 'Copyright (c) 2014-present Sebastian McKenzie and other contributors',
    licenseFile: '@babel/runtime/LICENSE',
    url: 'https://babeljs.io/',
    usedFor: 'Small helpers used by jsPDF',
  },
  {
    name: 'fast-png',
    pkg: 'fast-png',
    license: 'MIT',
    copyright: 'Copyright (c) 2015 Michaël Zasso',
    licenseFile: 'fast-png/LICENSE',
    url: 'https://github.com/image-js/fast-png',
    usedFor: 'PNG decoding inside jsPDF',
  },
  {
    name: 'iobuffer',
    pkg: 'iobuffer',
    license: 'MIT',
    copyright: 'Copyright (c) 2015 Michaël Zasso',
    licenseFile: 'iobuffer/LICENSE',
    url: 'https://github.com/image-js/iobuffer',
    usedFor: 'Binary reading inside fast-png',
  },
  {
    name: 'pako',
    pkg: 'pako',
    license: '(MIT AND Zlib)',
    copyright: 'Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn',
    licenseFile: 'pako/LICENSE',
    url: 'https://github.com/nodeca/pako',
    usedFor: 'Compression inside fast-png',
  },
  {
    name: 'cssesc',
    pkg: 'cssesc',
    license: 'MIT',
    copyright: 'Copyright Mathias Bynens',
    licenseFile: 'cssesc/LICENSE-MIT.txt',
    url: 'https://github.com/mathiasbynens/cssesc',
    usedFor: 'CSS escaping inside svg2pdf.js',
  },
  {
    name: 'font-family-papandreou',
    pkg: 'font-family-papandreou',
    license: 'MIT',
    copyright: 'Copyright (c) 2015 Taro Hanamura',
    licenseFile: 'font-family-papandreou/LICENSE',
    url: 'https://github.com/papandreou/font-family',
    usedFor: 'Font-family parsing inside svg2pdf.js',
  },
  {
    name: 'specificity',
    pkg: 'specificity',
    license: 'MIT',
    copyright: 'Copyright (c) 2016 Keegan Street and others',
    licenseFile: 'specificity/LICENSE',
    url: 'https://github.com/keeganstreet/specificity',
    usedFor: 'CSS selector specificity inside svg2pdf.js',
  },
  {
    name: 'svgpath',
    pkg: 'svgpath',
    license: 'MIT',
    copyright: 'Copyright (C) 2013-2015 by Vitaly Puzrin',
    licenseFile: 'svgpath/LICENSE',
    url: 'https://github.com/fontello/svgpath',
    usedFor: 'SVG path parsing inside svg2pdf.js',
  },
];

/** Typefaces served from this site (Latin subset, WOFF2). */
export const FONTS: Notice[] = [
  {
    name: 'Fraunces',
    pkg: '@fontsource-variable/fraunces',
    license: 'OFL-1.1',
    copyright: 'Copyright 2020 The Fraunces Project Authors',
    licenseFile: '@fontsource-variable/fraunces/LICENSE',
    url: 'https://github.com/undercasetype/Fraunces',
    usedFor: 'Headings',
  },
  {
    name: 'IBM Plex Sans',
    pkg: '@fontsource/ibm-plex-sans',
    license: 'OFL-1.1',
    copyright: 'Copyright 2019 IBM Corp.',
    licenseFile: '@fontsource/ibm-plex-sans/LICENSE',
    url: 'https://github.com/IBM/plex',
    usedFor: 'Body text',
  },
  {
    name: 'JetBrains Mono',
    pkg: '@fontsource/jetbrains-mono',
    license: 'OFL-1.1',
    copyright: 'Copyright 2020 The JetBrains Mono Project Authors',
    licenseFile: '@fontsource/jetbrains-mono/LICENSE',
    url: 'https://github.com/JetBrains/JetBrainsMono',
    usedFor: 'Labels, buttons and code',
  },
];

/** Runtime dependencies of listed packages that never reach the browser. */
export const NOT_BUNDLED: { pkg: string; reason: string }[] = [
  { pkg: 'argparse', reason: "js-yaml's command-line tool only; the ESM build the site imports does not use it" },
  { pkg: '@types/pako', reason: 'TypeScript type declarations only, no runtime code' },
];

/** "(MIT AND Zlib)" → "MIT and Zlib", "OFL-1.1" → "SIL OFL 1.1". */
export function licenseLabel(spdx: string): string {
  if (spdx === 'OFL-1.1') return 'SIL Open Font License 1.1';
  return spdx.replace(/^\((.*)\)$/, '$1').replace(/ AND /g, ' and ');
}

/** One entry of the licences file: heading, notice, then the licence text verbatim. */
export function licenseText(n: Notice, read: (licenseFile: string) => string): string {
  const rule = '='.repeat(72);
  return [rule, `${n.name}`, `${n.url}`, `License: ${n.license}`, `${n.copyright}`, rule, '', read(n.licenseFile).trim(), ''].join(
    '\n',
  );
}
