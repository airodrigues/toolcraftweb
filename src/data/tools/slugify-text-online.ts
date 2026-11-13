import type { ToolDefinition } from '../schema';

const tool: ToolDefinition = {
  slug: 'slugify-text-online',
  cluster: 'text-data-tools',
  catalogNo: '009',
  engine: 'slugify',
  engineConfig: {},
  seo: {
    title: 'Slugify Text Online: Free URL Slug Generator',
    metaDescription:
      'Turn titles into clean URL slugs. Strips accents (é to e, ß to ss), drops symbols and emoji, uses hyphens or underscores, and converts whole lists at once.',
    h1: 'Slugify Text: URL Slug Generator',
    tagline: 'Turn any title into a clean, readable URL slug, one at a time or a whole list at once.',
    shortName: 'Slugify',
  },
  content: {
    howToTitle: 'How to turn a title into a URL slug',
    howTo: [
      'Type or paste a title, heading or file name into the Input box.',
      'Choose Single slug for one piece of text, or One per line to convert a list: each line becomes its own slug, and blank lines stay blank so the rows line up.',
      'Pick a hyphen or underscore separator, and untick Lowercase if you need to keep the original capitals.',
      'Copy the result, or download it as slugs.txt.',
    ],
    useCases: [
      {
        title: 'Blog posts and CMS pages',
        body: 'WordPress, Ghost, Shopify and most other CMSs build a URL from the title, but the automatic slug is often long or keeps characters you would rather not have in a link. Write a short, readable slug here and paste it into the slug or permalink field.',
      },
      {
        title: 'File and folder names',
        body: 'Lowercase names made of ASCII letters, digits and hyphens behave the same on Windows, macOS and Linux, and need no escaping in a shell or a URL. That makes them a safe choice for images, downloads and static-site content folders.',
      },
      {
        title: 'Anchor links and CSS classes',
        body: 'Turn section headings into id attributes for in-page links such as #getting-started, or turn labels into class names, with the same rules applied every time.',
      },
      {
        title: 'Bulk migrations',
        body: 'Moving a catalogue or a blog? Paste a column of product names or article titles in One per line mode and get a matching column of slugs for your spreadsheet, import file or redirect map.',
      },
    ],
    details: `**How a slug is built**

- The text is Unicode-normalised (NFKD). That splits an accented letter into its base letter plus an accent mark and expands compatibility characters such as the \`ﬁ\` ligature. The accent marks are then removed, so \`é\` becomes \`e\` and \`Ü\` becomes \`U\`.
- Apostrophes are deleted, so a contraction stays one word: \`Don't Panic\` becomes \`dont-panic\`.
- A fixed list of Latin letters that do not decompose is transliterated: \`ß\` to \`ss\`, \`æ\` to \`ae\`, \`ø\` to \`o\`, \`œ\` to \`oe\`, \`đ\` and \`ð\` to \`d\`, \`ł\` to \`l\`, Turkish \`ı\` to \`i\`, \`þ\` to \`th\`, \`ħ\` to \`h\`, \`ŋ\` to \`n\`, \`ĸ\` to \`k\` and \`ŧ\` to \`t\`.
- Every run of anything else (spaces, punctuation, symbols, emoji) becomes one separator, and separators at the start and end are trimmed.
- Finally the slug is lowercased, unless you untick Lowercase.

**Limits.** Only the letters A to Z and the digits 0 to 9 survive these steps; anything else is removed. Cyrillic, Greek, Arabic, Chinese and other scripts are not transliterated, so they are removed; write a Latin version first. Symbols carry no meaning either: \`C++\` and \`C#\` both shrink to \`c\`, so spell them out (\`cpp\`, \`csharp\`) before slugifying. In One per line mode every input line gives one output line: a blank line, or a line with no Latin letters or digits, gives an empty line, so the output stays aligned row for row with your list.

**Hyphen or underscore?** Google's URL guidelines recommend hyphens rather than underscores to separate words in URLs. Underscores suit identifiers, database values and file names in projects that already use them.`,
    example: {
      inputLabel: 'Three post titles, One per line mode',
      input: 'Crème Brûlée: 5 Easy Steps\nWhy Straße Names Matter (2026)\nC++ vs. C# — A Quick Guide',
      outputLabel: 'Slugs',
      output: 'creme-brulee-5-easy-steps\nwhy-strasse-names-matter-2026\nc-vs-c-a-quick-guide',
    },
    faqs: [
      {
        q: 'What is a URL slug?',
        a: 'The slug is the part of a URL that names one specific page in readable words. In toolcraftweb.com/remove-line-breaks-online/, the slug is remove-line-breaks-online.',
      },
      {
        q: 'Should I use hyphens or underscores in URLs?',
        a: 'Hyphens. Google recommends them over underscores for separating words in URLs, and they are the convention on most of the web. Keep underscores for identifiers and file names where your project already uses them.',
      },
      {
        q: 'Should I remove words like "a", "the" and "of"?',
        a: 'Often, because it makes the slug shorter and easier to read. It is an editorial call, though: keep them when removing them changes the meaning or reads oddly. This tool never drops words on its own, so you stay in control.',
      },
      {
        q: 'What happens to accented and non-English characters?',
        a: 'Accents are stripped (ação becomes acao, Über becomes uber) and a few special letters are transliterated, such as ß to ss and ø to o. Letters from non-Latin scripts are removed, so write a Latin transliteration before converting.',
      },
      {
        q: 'Is it safe to change the slug of a published page?',
        a: 'Changing the slug changes the page address, so old links and bookmarks will break. If the page is already live, set up a permanent (301) redirect from the old URL to the new one.',
      },
    ],
  },
  related: ['remove-extra-spaces-from-text', 'remove-line-breaks-online', 'uuid-v4-generator', 'yaml-to-json'],
  updated: '2026-11-12',
};

export default tool;
