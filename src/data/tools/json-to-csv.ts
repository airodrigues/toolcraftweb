import type { ToolDefinition } from '../schema';

const tool: ToolDefinition = {
  slug: 'json-to-csv',
  cluster: 'text-data-tools',
  catalogNo: '011',
  engine: 'json-to-csv',
  engineConfig: {},
  seo: {
    title: 'JSON to CSV Converter: Flatten Nested JSON Online',
    metaDescription:
      'Convert a JSON array to CSV in your browser. Nested objects become dot-notation columns, with a preview table and clear errors. Free and nothing is uploaded.',
    h1: 'JSON to CSV Converter',
    tagline: 'Turn an API response or a JSON export into a spreadsheet-ready CSV file, nested fields included.',
    shortName: 'JSON to CSV',
  },
  content: {
    howToTitle: 'How to convert JSON to CSV',
    howTo: [
      'Paste your JSON into the Input box, click Open file to pick a .json file, or drop the file onto the box. Load sample fills in an example.',
      'Choose the delimiter: Comma for most tools, Semicolon for Excel in locales that use a decimal comma, or Tab.',
      'Check the result in the Output box and the preview table, which shows the first 50 rows. If the JSON is invalid, an error names the line and column to fix.',
      'Click Copy to put the CSV on your clipboard, or Download .csv to save it as a file.',
    ],
    useCases: [
      {
        title: 'API responses into a spreadsheet',
        body: 'REST APIs return arrays of JSON objects, often with nested fields such as an address or a plan. Paste the response and get one row per object, with nested fields in their own columns, ready for Excel, Google Sheets or Numbers.',
      },
      {
        title: 'Exports for people who do not read JSON',
        body: 'Product catalogues, user lists and analytics exports often come out of a system as JSON. A CSV opens in any spreadsheet, so colleagues can sort, filter and comment without touching a code editor.',
      },
      {
        title: 'Imports into tools that take CSV only',
        body: 'Mailing tools, CRMs and many database import screens accept CSV but not JSON. Convert first, then map the columns in the import screen.',
      },
      {
        title: 'Quick checks on a JSON file',
        body: 'The preview table shows which keys exist and where values are missing. Gaps show up as empty cells, which is often faster to scan than the raw JSON.',
      },
    ],
    details: `**What the input can be.** An array of objects gives one CSV row per object. A single object gives one row. Anything else, such as an array of numbers or a plain string, is rejected with a message saying what was found instead.

**How columns are built.** The header row is every key that appears in any object, in the order the keys are first seen. When an object lacks a key, its cell is left empty.

- **Nested objects** are flattened with dots: \`{"address": {"city": "Lisbon"}}\` becomes a column named \`address.city\`. An empty object gives an empty cell. If a key that already contains a dot collides with a flattened name, the later value wins.
- **Arrays** are written as JSON text in a single cell, for example \`["admin","beta"]\`.
- **null** becomes an empty cell. **true** and **false** are written as text.
- **Numbers** are written as your browser reads them. Integers above 9,007,199,254,740,991 can lose precision, because JSON numbers are read as double-precision floats. Keep long IDs as strings in the JSON if you need them exact.

**Quoting and line endings.** The output follows RFC 4180. A cell is wrapped in double quotes when it contains the delimiter, a double quote or a line break, and quotes inside it are doubled (\`"\` becomes \`""\`). Rows end with CRLF, the line ending the RFC specifies. The downloaded file ends with one final line break.

**Errors.** Invalid JSON shows an error with the line and column of the first problem, such as a missing comma or a trailing comma before \`]\`. The message is the same in every browser.`,
    example: {
      inputLabel: 'JSON array with nested fields',
      input:
        '[\n  { "id": 1, "name": "Ana", "address": { "city": "Lisbon" }, "tags": ["admin", "beta"] },\n  { "id": 2, "name": "Bo, Jr.", "address": { "city": "Porto" }, "active": false }\n]',
      outputLabel: 'CSV, comma delimiter',
      output: 'id,name,address.city,tags,active\n1,Ana,Lisbon,"[""admin"",""beta""]",\n2,"Bo, Jr.",Porto,,false',
      wrap: false,
    },
    faqs: [
      {
        q: 'How are nested JSON objects converted to CSV?',
        a: 'Each nested field gets its own column, named by joining the keys with dots. {"user": {"address": {"city": "Lisbon"}}} becomes a column called user.address.city with the value Lisbon. Arrays are not split into columns; they are kept as JSON text in one cell.',
      },
      {
        q: 'What happens when objects have different keys?',
        a: 'The CSV gets one column for every key found in any object, in the order the keys first appear. Objects that lack a key get an empty cell in that column, so no data is dropped.',
      },
      {
        q: 'Should I choose comma or semicolon?',
        a: 'Comma is the standard and works with Google Sheets, databases and most import screens. Excel uses your system list separator when you double-click a CSV file, and in many European locales that is a semicolon, so pick Semicolon there or the whole row lands in one column.',
      },
      {
        q: 'Why do accented letters look wrong when I open the CSV in Excel?',
        a: 'The file is saved as UTF-8 without a byte order mark, and Excel may read such a file in an older encoding when you double-click it. Import it with Data › From Text/CSV and choose UTF-8 (65001) as the file origin, or open it in Google Sheets, which reads UTF-8 directly.',
      },
      {
        q: 'Why is my JSON rejected?',
        a: 'Either the text is not valid JSON, in which case the error shows the line and column to fix, or it is valid JSON of the wrong shape. The converter needs an object or an array of objects; an array of plain values such as [1, 2, 3] has no column names to use.',
      },
    ],
  },
  related: ['csv-to-json', 'yaml-to-json', 'remove-extra-spaces-from-text', 'remove-line-breaks-online'],
  updated: '2026-11-12',
};

export default tool;
