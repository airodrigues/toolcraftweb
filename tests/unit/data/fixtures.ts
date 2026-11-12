import type { ToolDefinition } from '../../../src/data/schema';

/**
 * A schema-valid tool. Override any top-level field per test; an override of
 * `engine` must come with a matching `engineConfig` (or the result is invalid).
 */
export function makeTool(overrides: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    slug: 'svg-to-png',
    cluster: 'image-converters',
    catalogNo: '001',
    engine: 'svg-to-png',
    engineConfig: {},
    seo: {
      title: 'SVG to PNG Converter: Free, Private, In Your Browser',
      metaDescription:
        'Convert SVG to PNG at any size right in your browser. Files never leave your device. Set width, scale and background, then download a crisp PNG.',
      h1: 'SVG to PNG Converter',
      tagline: 'Rasterize vector files at any size without uploading them.',
      shortName: 'SVG to PNG',
    },
    content: {
      howTo: ['Drop an SVG file.', 'Pick a width or scale.', 'Download the PNG.'],
      useCases: [
        { title: 'App icons', body: 'Export icon sets at exact pixel sizes.' },
        { title: 'Social images', body: 'Turn a vector logo into an upload-ready PNG.' },
        { title: 'Docs', body: 'Embed diagrams where SVG is not supported.' },
      ],
      details: 'Rendering happens on a canvas in your browser.',
      faqs: [
        { q: 'Is it free?', a: 'Yes.' },
        { q: 'Are files uploaded?', a: 'No, everything runs locally.' },
        { q: 'What sizes work?', a: 'Up to the canvas limit of your browser.' },
        { q: 'Is transparency kept?', a: 'Yes, unless you pick a background.' },
      ],
    },
    related: ['b', 'c', 'd'],
    updated: '2026-11-09',
    ...overrides,
  } as ToolDefinition;
}
