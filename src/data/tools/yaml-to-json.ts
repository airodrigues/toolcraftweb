import type { ToolDefinition } from '../schema';

const tool: ToolDefinition = {
  slug: 'yaml-to-json',
  cluster: 'text-data-tools',
  catalogNo: '013',
  engine: 'yaml-to-json',
  engineConfig: {},
  seo: {
    title: 'YAML to JSON Converter: Multi-Document Support Online',
    metaDescription:
      'Convert YAML to JSON in your browser, including multi-document files. Choose 2 or 4 space indent or minified output. Errors show the line. Nothing is uploaded.',
    h1: 'YAML to JSON Converter',
    tagline: 'Turn config files, CI pipelines and Kubernetes manifests into JSON, with errors that point at the line.',
    shortName: 'YAML to JSON',
  },
  content: {
    howToTitle: 'How to convert YAML to JSON',
    howTo: [
      'Paste your YAML into the Input box, click Open file to pick a .yaml or .yml file, or drop the file onto the box. Load sample fills in an example.',
      'Choose the indent: 2 spaces, 4 spaces, or Minified for a single line.',
      'Read the JSON in the Output box. If the YAML is invalid, an error shows the line and column where parsing stopped.',
      'Click Copy to put the JSON on your clipboard, or Download .json to save it as a file.',
    ],
    useCases: [
      {
        title: 'Config for tools that only read JSON',
        body: 'Many libraries, APIs and test fixtures take JSON, while the config you have is YAML. Convert it once and paste the result where it is needed.',
      },
      {
        title: 'Checking what a manifest really says',
        body: 'Kubernetes manifests, GitHub Actions workflows and Docker Compose files rely on indentation, anchors and merge keys. The JSON shows the structure the parser actually sees, so a mis-indented key stands out.',
      },
      {
        title: 'Validating YAML before a deploy',
        body: 'A tab, a missing space after a colon or a duplicated key breaks a pipeline. Paste the file first: if it does not parse, the error points at the line to fix.',
      },
    ],
    details: `**Multiple documents.** A file with several documents separated by \`---\`, as Kubernetes manifests often are, becomes a JSON array with one item per document. A single document becomes its own value.

**How YAML values map to JSON.** Parsing follows YAML 1.2 rules (the js-yaml library).

- Only \`true\` and \`false\` (in lower case, Title case or upper case) are booleans. \`yes\`, \`no\`, \`on\` and \`off\` stay strings, so the country code \`NO\` stays \`"NO"\`.
- \`~\`, \`null\` and an empty value become \`null\`. \`.inf\` and \`.nan\` also become \`null\`, because JSON has no infinity or NaN.
- Dates and timestamps become ISO 8601 strings in UTC: \`2026-11-10\` becomes \`"2026-11-10T00:00:00.000Z"\`. A time without a zone is read as UTC.
- Numbers are written the JSON way: \`1.0\` becomes \`1\` and the hex value \`0x1F\` becomes \`31\`.
- Anchors and aliases (\`&base\`, \`*base\`) and merge keys (\`<<: *base\`) are expanded, so the JSON holds the full values.
- Comments are dropped, since JSON has no comments. Key order is kept.

**Errors.** Invalid YAML, a duplicated key, or a tab used for indentation shows an error with the line and column where the parser stopped. The real mistake is often on that line or the one above it.`,
    example: {
      inputLabel: 'Two YAML documents',
      input: 'service: api\nreplicas: 2\nports:\n  - 8080\nenv:\n  DEBUG: false\n---\nservice: worker',
      outputLabel: 'JSON array, 2-space indent',
      output:
        '[\n  {\n    "service": "api",\n    "replicas": 2,\n    "ports": [\n      8080\n    ],\n    "env": {\n      "DEBUG": false\n    }\n  },\n  {\n    "service": "worker"\n  }\n]',
      wrap: false,
    },
    faqs: [
      {
        q: 'Does it handle files with several YAML documents?',
        a: 'Yes. Documents separated by --- are converted into a JSON array, one item per document, in the order they appear. The status line tells you how many documents were found.',
      },
      {
        q: 'Why does my YAML give an error on a line that looks fine?',
        a: 'The parser reports where it noticed the problem, which can be after the mistake. Check that line and the one above it for a tab instead of spaces, a missing space after a colon, an unclosed quote or bracket, or a key indented differently from its siblings.',
      },
      {
        q: 'Are YAML comments kept in the JSON?',
        a: 'No. JSON has no comment syntax, so comments are dropped. Everything else, including key order, is kept.',
      },
      {
        q: 'Will yes and no turn into true and false?',
        a: 'No. This converter follows YAML 1.2, where only true and false are booleans. yes, no, on and off stay strings, which avoids the classic problem of the country code NO turning into false.',
      },
      {
        q: 'What happens to anchors and aliases?',
        a: 'They are expanded. An alias such as *defaults is replaced by a copy of the anchored value, and merge keys (<<) copy the anchored keys into the mapping, so the JSON is self-contained.',
      },
    ],
  },
  related: ['json-to-csv', 'csv-to-json', 'slugify-text-online', 'uuid-v4-generator'],
  updated: '2026-11-12',
};

export default tool;
