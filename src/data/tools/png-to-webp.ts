import type { ToolDefinition } from '../schema';

const tool: ToolDefinition = {
  slug: 'png-to-webp',
  cluster: 'image-converters',
  catalogNo: '005',
  engine: 'png-to-webp',
  engineConfig: {},
  seo: {
    title: 'PNG to WebP Converter: Batch, Quality Slider, No Upload',
    metaDescription:
      'Convert PNG and JPG images to WebP in your browser. Set the quality, compare sizes before and after, and save each file or a zip. Nothing is uploaded.',
    h1: 'PNG to WebP Converter',
    tagline: 'Turn PNG and JPG images into WebP, one file or many at once, and see how the size of each one changes.',
    shortName: 'PNG to WebP',
  },
  content: {
    howToTitle: 'How to convert PNG to WebP',
    howTo: [
      'Drop one or more PNG or JPG images on the input, or click it to choose them. A copied image can also be pasted with Ctrl+V.',
      'Set the quality. It starts at 80; lower values give smaller files with more visible loss, and 100 gives a lossless WebP. Moving the slider converts the files again.',
      'Watch the list. Files are converted one at a time, and each row shows the original size, the WebP size, the change in percent and whether the WebP is lossy or lossless.',
      'Click Download on a row to save that file (photo.png downloads as photo.webp). With two or more files, Download all (.zip) saves every converted file in one zip.',
    ],
    useCases: [
      {
        title: 'Lighter images for a web page',
        body: 'Screenshots and photos saved as PNG are often much larger than a WebP of the same picture. Convert them at a quality around 80, check the sizes in the list, and serve the WebP files.',
      },
      {
        title: 'A whole export in one go',
        body: 'Export a set of product shots or blog images, drop them all here at once, and download every WebP in a single zip instead of saving them one by one.',
      },
      {
        title: 'Logos and cut-outs with transparency',
        body: 'WebP keeps an alpha channel, so a logo or a product photo on a transparent background stays transparent, which a JPG cannot do.',
      },
    ],
    details: `**Lossy or lossless.** Below 100, the WebP is lossy: the encoder drops detail you are unlikely to notice, and lower values drop more. At 100 the WebP is lossless: it keeps every pixel and is larger than a lossy one. If a browser's own encoder gives a lossy file at 100, the tool encodes it again with its built-in encoder, losslessly. Each row says which kind the saved file is, read from the WebP file itself.

**WebP is not always smaller.** Most photos and screenshots shrink, but a tiny or very simple image, such as a flat icon of a few hundred bytes, can come out larger. The row then shows a plus sign, and keeping the original is the better choice.

**Transparency, metadata and animation.** Transparent areas of a PNG stay transparent in the WebP; a JPG has no transparency, so its background stays solid. The image is redrawn by your browser before it is encoded, so metadata such as EXIF camera details, dates and locations is not copied. An animated PNG gives a still WebP of its first frame.

**Safari.** Safari cannot save WebP from a web page. There the tool encodes with its own WebP encoder: libwebp compiled to WebAssembly, loaded from this site the first time you convert and run in the tab. A notice under the input says whenever it was used. Browsers that can save WebP, such as Chrome, Edge and Firefox, use their own encoder.

**Batches.** Files are converted one after another, with progress shown as "Converting 2 of 5…", and a file that fails gets its own error without stopping the rest. Dropping new files replaces the list. Two files with the same name are saved as photo.webp and photo (2).webp. The zip stores the WebP files as they are, without compressing them again.

**Limits.** Images up to 16,384 px on a side and 67 megapixels in total can be converted. Files over 50 MB get a warning, since they can take a long time and use a lot of memory.`,
    example: {
      inputLabel: 'Three files dropped together',
      input: 'photo.png\nphoto.png\nlogo.jpg',
      outputLabel: 'In toolcraftweb-converted.zip',
      output: 'photo.webp\nphoto (2).webp\nlogo.webp',
      wrap: false,
    },
    faqs: [
      {
        q: 'What quality should I choose?',
        a: 'Start with the default, 80, which is a common choice for photos. For screenshots with small text or sharp edges, try a higher value, or 100 for a lossless WebP. The list shows the size of each file, so you can compare settings before you download.',
      },
      {
        q: 'Can I convert JPG to WebP as well?',
        a: 'Yes. The tool reads PNG and JPG images, and you can mix both in one batch. Files of other types are listed with an error and skipped.',
      },
      {
        q: 'Does the WebP keep transparency?',
        a: 'Yes. Transparent and semi-transparent areas of a PNG stay transparent in the WebP, in lossy and lossless mode. The thumbnails show them over a checkerboard.',
      },
      {
        q: 'Why is my WebP larger than the PNG?',
        a: 'Very small or simple images, such as icons with a few flat colours, are already tiny as PNG, and WebP adds a little overhead. The row shows the change with a plus sign. Keep the PNG for those files.',
      },
      {
        q: 'Does it work in Safari?',
        a: 'Yes. Safari cannot save WebP itself, so the tool uses its own WebP encoder there, loaded from this site the first time you convert. A notice tells you when it is in use, and the files never leave your device.',
      },
      {
        q: 'Are my images uploaded?',
        a: 'No. Every image is decoded and encoded as WebP in this browser tab, and the zip is built in the tab too. Nothing is sent to a server.',
      },
    ],
  },
  related: ['webp-to-png', 'png-to-ico', 'svg-to-png', 'aspect-ratio-calculator'],
  updated: '2026-11-13',
};

export default tool;
