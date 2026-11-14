import type { ToolDefinition } from '../schema';

const tool: ToolDefinition = {
  slug: 'svg-to-pdf',
  cluster: 'image-converters',
  catalogNo: '003',
  engine: 'svg-to-pdf',
  engineConfig: {},
  seo: {
    title: 'SVG to PDF Converter: Vector, A4 or Letter, No Upload',
    metaDescription:
      'Convert SVG to a vector PDF in your browser: the drawing’s own size, A4 or Letter, portrait or landscape. Sharp at any zoom, free, and nothing is uploaded.',
    h1: 'SVG to PDF Converter',
    tagline: 'Turn an SVG file or pasted SVG code into a one-page vector PDF that stays sharp at any zoom and prints cleanly.',
    shortName: 'SVG to PDF',
  },
  content: {
    howToTitle: 'How to convert SVG to PDF',
    howTo: [
      'Drop an .svg file on the input or click it to choose one. To paste markup instead, choose SVG code and paste it into the box, or paste it anywhere on the page.',
      'Pick a page size. Fit to drawing makes the page exactly the size of the SVG; A4 and Letter scale the drawing to fill the page inside a half-inch margin, centred.',
      'For A4 or Letter, choose Portrait or Landscape.',
      'Read any notices, then click Download PDF. The file is named after the SVG, so logo.svg downloads as logo.pdf; pasted or edited code downloads as image.pdf.',
    ],
    useCases: [
      {
        title: 'Logos and artwork for print',
        body: 'Printers and many upload forms ask for a PDF. A vector PDF keeps every edge sharp at any print size, where a PNG would need a very high resolution to do the same.',
      },
      {
        title: 'Diagrams for documents and slides',
        body: 'Charts and diagrams exported as SVG become a PDF page you can insert into a report, a LaTeX document or a slide deck, and they stay crisp when readers zoom in.',
      },
      {
        title: 'A one-page handout at a standard size',
        body: 'Choose A4 or Letter to place a poster, a floor plan or a certificate design on a standard sheet, scaled and centred, ready to print.',
      },
    ],
    details: `**Vector, not a picture of the SVG.** Many converters draw the SVG into a bitmap and wrap that image in a PDF, which goes blurry when you zoom in or print large. This tool translates the SVG’s shapes, paths, gradient and pattern fills, and text into PDF drawing commands, so the PDF is vector and stays sharp at any zoom. Bitmap images embedded inside the SVG (PNG or JPEG as \`data:\` URLs) are the exception: they are placed in the PDF as images and scale like any photo.

**Page sizes.** Fit to drawing makes a page the size of the SVG at 96 px per inch (so 1 px becomes 0.75 pt), with no margin. A4 (595.28 × 841.89 pt) and Letter (612 × 792 pt) are portrait or landscape; the drawing is scaled up or down to fill the page inside a 36 pt (half-inch) margin, keeps its proportions and is centred. The SVG’s own size is read from its \`width\` and \`height\` in pixels, or its viewBox; an SVG with neither is treated as 512 × 512 px, with a notice. The PDF has one page.

**Fonts.** Text stays real, selectable text, but it is set in the fonts every PDF reader has built in: Helvetica, Times and Courier. The first font in the SVG’s \`font-family\` list that is one of these, or a generic name, decides which: Arial, Verdana and \`sans-serif\` become Helvetica; \`serif\` becomes Times; \`monospace\` becomes Courier. Any other font, including web fonts and fonts embedded in the SVG, is not used, and text with no recognised font falls back to Times. These fonts cover Western European (Latin) characters only. For an exact match, or for other scripts, convert the text to outlines in your design tool before converting.

**What is not supported.** Filters (blur, drop shadows and other effects), masks, HTML inside \`<foreignObject>\` and text on a path cannot be drawn as PDF vectors by the converter; the tool names any it finds in a notice, and they are left out. Gradient and pattern strokes are drawn solid, with no notice. Scripts do not run, and an animated SVG gives a still page.

**Linked files are left out, never fetched.** The PDF is made from the SVG file alone. Images, fonts and stylesheets linked by a web address or a file path are removed before converting, so linked images are missing from the PDF, and a notice says so. Nothing is requested from those addresses.

**Limits.** With Fit to drawing, a page can be up to 14,400 pt (200 inches) on a side, the most PDF readers open, so an SVG wider or taller than 19,200 px needs A4 or Letter. Files over 50 MB get a warning, as they can be slow to convert. The PDF code (jsPDF and svg2pdf.js) loads from this site the first time you convert.`,
    example: {
      inputLabel: 'SVG with viewBox="0 0 240 120", Fit to drawing',
      input: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120">…</svg>',
      outputLabel: 'PDF page',
      output: '180 × 90 pt',
    },
    table: {
      caption: 'Where a 240 × 120 px SVG lands on each page (36 pt margin on A4 and Letter)',
      headers: ['Page', 'Page size (pt)', 'Drawing size (pt)'],
      rows: [
        ['Fit to drawing', '180 × 90', '180 × 90'],
        ['A4 portrait', '595.28 × 841.89', '523.28 × 261.64'],
        ['A4 landscape', '841.89 × 595.28', '769.89 × 384.95'],
        ['Letter portrait', '612 × 792', '540 × 270'],
        ['Letter landscape', '792 × 612', '720 × 360'],
      ],
    },
    faqs: [
      {
        q: 'Is the PDF vector or a raster image?',
        a: 'Vector. Shapes, paths and text become PDF drawing commands rather than pixels, so the PDF stays sharp at any zoom and prints cleanly at any size. Only bitmap images embedded inside the SVG stay bitmaps.',
      },
      {
        q: 'Why does the text in my PDF use a different font?',
        a: 'The PDF uses the fonts built into every PDF reader: Helvetica, Times and Courier. A font-family of Arial or sans-serif becomes Helvetica, serif becomes Times, monospace becomes Courier, and any other font falls back to Times. To keep your exact font, convert the text to outlines in your design tool first.',
      },
      {
        q: 'Why is my drop shadow or blur missing?',
        a: 'Filters such as blurs and drop shadows, masks, HTML in <foreignObject> and text on a path cannot be drawn as PDF vectors by this converter, so they are left out and the tool names them in a notice. Flatten those effects in your design tool, or use SVG to PNG if a bitmap is acceptable.',
      },
      {
        q: 'What page sizes can I choose?',
        a: 'Fit to drawing, where the page is the SVG’s own size (1 px = 0.75 pt) with no margin; A4 at 595.28 × 841.89 pt; and Letter at 612 × 792 pt. A4 and Letter can be portrait or landscape, and the drawing is scaled to fit inside a 36 pt (half-inch) margin and centred.',
      },
      {
        q: 'Is my SVG uploaded anywhere?',
        a: 'No. The file or the code you paste is read and converted in this browser tab, and the PDF is created there too. Images, fonts or stylesheets the SVG links to are removed before converting, so nothing is requested from those addresses.',
      },
    ],
  },
  related: ['svg-to-png', 'svg-to-ico', 'png-to-webp', 'aspect-ratio-calculator'],
  updated: '2026-11-13',
};

export default tool;
