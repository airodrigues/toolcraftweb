import type { ToolDefinition } from '../schema';

const tool: ToolDefinition = {
  slug: 'remove-line-breaks-online',
  cluster: 'text-data-tools',
  catalogNo: '007',
  engine: 'line-breaks',
  engineConfig: {},
  seo: {
    title: 'Remove Line Breaks Online: Free Text Line Joiner',
    metaDescription:
      'Remove line breaks from text copied out of PDFs, emails or old documents. Join lines with spaces or keep paragraphs. Free, instant and private in your browser.',
    h1: 'Remove Line Breaks',
    tagline: 'Turn hard-wrapped text from PDFs and emails back into clean, flowing paragraphs.',
    shortName: 'Line Break Remover',
  },
  content: {
    howToTitle: 'How to remove line breaks from text',
    howTo: [
      'Paste your text into the Input box, or type it.',
      'Pick a mode: Replace with space (the default) joins everything into one line, Keep paragraphs joins lines but keeps the blank-line gaps, and Remove deletes the breaks outright, along with any spaces around them.',
      'Read the result in the Output box. It updates as you type, and the counters show characters, words and lines before and after.',
      'Click Copy to put the result on your clipboard, or Download .txt to save it as a file.',
    ],
    useCases: [
      {
        title: 'Text copied from a PDF',
        body: 'A PDF records where each line is drawn on the page, not where a paragraph starts and ends. Copy a paragraph and you usually get a hard break at the end of every visual line, which turns into a ragged column when you paste it into a document or a form. Replace with space puts the sentences back together.',
      },
      {
        title: 'Hard-wrapped emails and plain-text files',
        body: 'Plain-text email, old README files and many terminal outputs wrap at a fixed width of around 72 to 80 characters. Keep paragraphs rejoins the lines of each paragraph and leaves the gaps between paragraphs where they were.',
      },
      {
        title: 'Fields that only take one line',
        body: 'Spreadsheet cells, CSV values, meta descriptions, image alt text and many web forms expect a single line. Collapse a multi-line note or address into one line before you paste it in.',
      },
      {
        title: 'Strings wrapped across lines',
        body: 'Long URLs, base64 blocks and API keys often arrive split over several lines in emails or logs. Remove mode deletes each break together with the spaces or indentation around it, so the pieces join with nothing in between and the string comes back in one piece.',
      },
    ],
    details: `**How the modes work.** The tool recognises all three line-ending styles: Windows \`CRLF\`, Unix and macOS \`LF\`, and the lone \`CR\` of classic Mac files.

- **Replace with space** turns every run of line breaks into exactly one space. It also absorbs spaces or tabs at the end of one line and the start of the next, so joins never leave double spaces. Breaks at the very start or end of the text are dropped.
- **Keep paragraphs** treats an empty line, or a line holding only spaces or tabs, as a paragraph boundary. Lines inside a paragraph are joined with one space, and paragraphs are separated by a single blank line in the output.
- **Remove** deletes each break together with the spaces and tabs on either side of it (trailing spaces, indentation), so the pieces join with nothing in between. Use it for text that must not gain a space, such as a wrapped URL or key. Other characters at the start of a line, such as the \`>\` of a quoted email, stay where they are.

**What it does not do.** It does not repair words hyphenated at a line end: \`exam-\` at the end of one line and \`ple\` on the next becomes \`exam- ple\`. Spacing inside lines is left as it is. To tidy doubled spaces or tabs as well, run the result through [Remove Extra Spaces](/remove-extra-spaces-from-text/).

**Counters.** Characters are counted as you see them: an emoji counts as one, even a flag or a family emoji, and so does a Windows line break (CRLF). A word is any run of characters without whitespace.`,
    example: {
      inputLabel: 'Hard-wrapped email',
      input: 'The quarterly report is\nattached for review.\n\nPlease send comments\nby Friday.',
      outputLabel: 'Keep paragraphs mode',
      output: 'The quarterly report is attached for review.\n\nPlease send comments by Friday.',
    },
    faqs: [
      {
        q: 'Why does text copied from a PDF have line breaks in the middle of sentences?',
        a: 'PDF is a page-layout format. It stores the position of each line of text, not the paragraph structure, so most PDF viewers insert a line break at the end of every visual line when you copy. Replace with space or Keep paragraphs rebuilds the flowing text.',
      },
      {
        q: 'Will it merge all my paragraphs into one block?',
        a: 'Only in the Replace with space and Remove modes. Choose Keep paragraphs to keep every blank-line gap: the lines inside each paragraph are still joined, but the paragraphs stay separate.',
      },
      {
        q: 'What is the difference between removing line breaks and replacing them with spaces?',
        a: 'Remove deletes the breaks (and any spaces around them), so "end of line" followed by "next line" becomes "end of linenext line". Replace with space puts one space where each break was, which is what you want for normal prose.',
      },
      {
        q: 'Does it handle Windows and Mac line endings?',
        a: 'Yes. Windows CRLF, Unix and macOS LF, and the lone CR used by classic Mac files are all recognised. Line breaks in the output, such as the gaps kept by Keep paragraphs, use LF.',
      },
      {
        q: 'Can I do the same thing in Microsoft Word?',
        a: 'Yes, with Find and Replace: search for ^p (paragraph mark) or ^l (manual line break) and replace it with a space. That also joins your real paragraphs, unless you first swap every ^p^p for a placeholder and restore it afterwards. Keep paragraphs mode does both steps at once.',
      },
    ],
  },
  related: ['remove-extra-spaces-from-text', 'slugify-text-online', 'csv-to-json', 'json-to-csv'],
  updated: '2026-11-12',
};

export default tool;
