import type { Cluster } from './schema';

/** Cluster hubs. The header, footer and home page derive their nav from this list (src/components/nav.ts). */
export const clusters: Cluster[] = [
  {
    id: 'image-converters',
    name: 'Image Converters',
    navLabel: 'Image',
    tagline: 'Convert SVG, PNG, WebP and ICO files without uploading them anywhere.',
    order: 1,
    seoTitle: 'Free Image Converters: SVG, PNG, WebP, ICO and PDF',
    metaDescription:
      'Convert SVG to PNG, ICO or PDF and switch between PNG and WebP in your browser. No uploads, no sign-up, no watermarks. Your images never leave your device.',
    intro: `Most online image converters work the same way: you upload a file, a server converts it, and you download the result. That round trip costs time, and it means your logo, screenshot or client artwork now sits on someone else's machine. The converters here skip the server entirely. Every file is decoded, converted and re-encoded **inside your browser**, so nothing is uploaded and the tools keep working on a slow connection.

The set covers the conversions that come up in day-to-day web and design work:

- **SVG to PNG** for raster exports at the exact width or scale you need.
- **SVG to ICO** and **PNG to ICO** for favicons and Windows icons, with several sizes packed into one file.
- **SVG to PDF** for print-ready vector output that stays sharp at any zoom.
- **PNG to WebP** and **WebP to PNG** for smaller web images, or for opening WebP files in software that still refuses them.

Each tool shows what it does to your file: the output dimensions, whether transparency survives, and what happens to fonts or effects a format cannot carry. If a conversion has a known limit, the tool page explains it rather than handing you a quietly broken image.

No account, no watermark, no daily quota. Open a tool, drop a file and download the result.`,
  },
  {
    id: 'text-data-tools',
    name: 'Text & Data Tools',
    navLabel: 'Text & Data',
    tagline: 'Clean up text and convert JSON, CSV and YAML right in your browser.',
    order: 2,
    seoTitle: 'Free Text & Data Tools: JSON, CSV, YAML and More',
    metaDescription:
      'Convert JSON to CSV, CSV to JSON and YAML to JSON, strip line breaks and extra spaces, slugify text and generate UUIDs. Runs locally, nothing is uploaded.',
    intro: `Text and data rarely arrive in the shape you need. An API returns JSON when your spreadsheet wants CSV. A config file is YAML but the next tool only reads JSON. Text copied from a PDF breaks every line in half. These tools fix those small, constant annoyances in a few seconds, and they do it **entirely in your browser**. That matters here more than anywhere: exports, logs and config files often hold customer records, tokens or internal URLs, and none of it is sent to a server.

What is in the set:

- **JSON to CSV** and **CSV to JSON**, with delimiter handling and clear errors that point at the line and column where parsing failed.
- **YAML to JSON** for config files, CI pipelines and Kubernetes manifests.
- **Remove line breaks** and **remove extra spaces** to clean up text pasted from PDFs, emails and documents.
- **Slugify text** to turn titles into clean, URL-safe slugs.
- **UUID v4 generator** for random identifiers produced with your browser's cryptographic random source.

Paste your input, check the output, then copy it or download it as a file. Invalid input gets an error message you can act on, not a blank result. Every tool is free and needs no account.`,
  },
  {
    id: 'css-design-tools',
    name: 'CSS & Design Tools',
    navLabel: 'CSS & Design',
    tagline: 'Unit converters, ratio calculators and generators for front-end work.',
    order: 3,
    seoTitle: 'Free CSS & Design Tools: px to rem, Aspect Ratio, Shadows',
    metaDescription:
      'Convert px to rem, calculate aspect ratios and video bitrates, and build CSS box shadows visually. Instant results, copy-ready output, nothing to install.',
    intro: `Front-end and video work is full of small sums that are easy to get slightly wrong: a pixel value in rem at a non-default root size, the height that keeps an image at 16:9, the bitrate that fits a video into a size limit. These calculators do the arithmetic instantly and give you values you can paste straight into your stylesheet or export settings. Everything runs **locally in your browser**, with no sign-up, and what you type is never uploaded. A few calculators keep their settings in the page address so you can share a result; the [privacy policy](/privacy/) explains what that address carries.

What is in the set:

- **px to rem** and **rem to px** converters with a configurable root font size, plus a reference table of common values.
- An **aspect ratio calculator** that solves for the missing width or height and reduces any size to its simplest ratio.
- Dedicated **16:9** and **4:3** calculators, each with the standard resolutions for that ratio: video and streaming for 16:9, presentations, photography and retro displays for 4:3.
- A **video bitrate calculator** that suggests a bitrate range for your resolution, frame rate and codec, and, for a given duration, turns a bitrate into a file size, or a size limit into a bitrate.
- A **box-shadow generator** with a live preview and copy-ready CSS.

Each page explains the formula behind its numbers, so you can check the result or work it out yourself next time. The output is plain CSS or plain numbers, with no framework or build step required.`,
  },
];
