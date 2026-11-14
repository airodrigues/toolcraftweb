/**
 * Client controller for DataConvert.astro. Imports UI helpers and, lazily,
 * the engines (never src/data, which would bundle Zod). Papa Parse and
 * js-yaml come in with their engine's chunk on first use, not on page load.
 */
import type { EngineError, EngineResult } from '../engines/result';
import { announce, bindOutputActions } from '../lib/client/ui';

type Kind = 'json-to-csv' | 'csv-to-json' | 'yaml-to-json';

/** What a conversion shows: output text, a status line and (json→csv) a preview. */
type Converted = { text: string; status: string; preview?: { headers: string[]; rows: string[][] } };
type Convert = (text: string, root: HTMLElement) => Promise<EngineResult<Converted>>;

const DEBOUNCE_MS = 250;
const PREVIEW_ROWS = 50;
const LARGE_FILE_BYTES = 50 * 1024 * 1024;

const OUTPUT_EXT: Record<Kind, 'csv' | 'json'> = {
  'json-to-csv': 'csv',
  'csv-to-json': 'json',
  'yaml-to-json': 'json',
};
const MIME = { csv: 'text/csv;charset=utf-8', json: 'application/json;charset=utf-8' };
/** File extensions the input accepts (any text/* MIME type is accepted too). */
const INPUT_EXTS: Record<Kind, string[]> = {
  'json-to-csv': ['json', 'txt'],
  'csv-to-json': ['csv', 'tsv', 'txt'],
  'yaml-to-json': ['yaml', 'yml', 'txt'],
};

const SAMPLES: Record<Kind, string> = {
  'json-to-csv': `[
  {
    "id": 1,
    "name": "Ana Silva",
    "email": "ana@example.com",
    "address": { "city": "Lisbon", "country": "PT" },
    "tags": ["admin", "beta"],
    "active": true
  },
  {
    "id": 2,
    "name": "Bo Chen",
    "email": "bo@example.com",
    "address": { "city": "Toronto, ON", "country": "CA" },
    "tags": [],
    "active": false
  },
  {
    "id": 3,
    "name": "Carla \\"CJ\\" Jones",
    "email": null,
    "address": { "city": "Austin", "country": "US" },
    "active": true
  }
]`,
  'csv-to-json': `id,name,city,score,active
1,Ana Silva,Lisbon,92.5,true
2,Bo Chen,"Toronto, ON",88,false
3,Carla Jones,Austin,,true`,
  'yaml-to-json': `# Two documents, separated by ---, become a JSON array
name: web
image: nginx:1.27
ports:
  - 80
  - 443
env:
  LOG_LEVEL: info
  DEBUG: false
---
name: worker
replicas: 3`,
};

/** Radio values are names (no raw tab in the HTML); this maps them to characters. */
const DELIMITERS = { comma: ',', semicolon: ';', tab: '\t', pipe: '|' } as const;
type DelimiterName = keyof typeof DELIMITERS;
type DelimiterChar = (typeof DELIMITERS)[DelimiterName];

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

function picked(root: HTMLElement, option: string): string | undefined {
  return root.querySelector<HTMLInputElement>(`input[data-option="${option}"]:checked`)?.value;
}

/** The chosen delimiter, or undefined for "Auto-detect". */
function delimiterOf(root: HTMLElement): DelimiterChar | undefined {
  const v = picked(root, 'delimiter');
  return v !== undefined && Object.hasOwn(DELIMITERS, v) ? DELIMITERS[v as DelimiterName] : undefined;
}

function delimiterName(ch: string): string {
  return (Object.keys(DELIMITERS) as DelimiterName[]).find((k) => DELIMITERS[k] === ch) ?? JSON.stringify(ch);
}

function isOn(root: HTMLElement, option: string): boolean {
  return root.querySelector<HTMLInputElement>(`input[data-option="${option}"]`)?.checked ?? true;
}

const indentOf = (root: HTMLElement): 0 | 2 | 4 => {
  const v = Number(picked(root, 'indent') ?? 2);
  return v === 0 || v === 4 ? v : 2;
};

const CONVERTERS: Record<Kind, Convert> = {
  'json-to-csv': async (text, root) => {
    const { jsonToCsv } = await import('../engines/data/json-to-csv');
    const chosen = delimiterOf(root);
    const delimiter = chosen === ';' || chosen === '\t' ? chosen : ',';
    const r = jsonToCsv(text, { delimiter });
    if (!r.ok) return r;
    const { csv, headers, rows } = r.value;
    return {
      ok: true,
      value: {
        text: csv,
        status: `${plural(rows.length, 'row')} · ${plural(headers.length, 'column')}`,
        preview: { headers, rows },
      },
    };
  },
  'csv-to-json': async (text, root) => {
    const [{ csvToJson }, { formatJson }] = await Promise.all([
      import('../engines/data/csv-to-json'),
      import('../engines/data/format-json'),
    ]);
    const delimiter = delimiterOf(root);
    const r = csvToJson(text, { header: isOn(root, 'header'), inferTypes: isOn(root, 'inferTypes'), delimiter });
    if (!r.ok) return r;
    const { data, detectedDelimiter } = r.value;
    const name = delimiterName(detectedDelimiter);
    const how = delimiter ? 'Delimiter' : 'Detected delimiter';
    return {
      ok: true,
      value: {
        text: formatJson(data, indentOf(root)),
        status: `${how}: ${name} · ${plural(data.length, isOn(root, 'header') ? 'record' : 'row')}`,
      },
    };
  },
  'yaml-to-json': async (text, root) => {
    const { convertYaml } = await import('../engines/data/yaml-to-json');
    const r = convertYaml(text, { indent: indentOf(root) });
    if (!r.ok) return r;
    const { json, documents } = r.value;
    return {
      ok: true,
      value: { text: json, status: documents > 1 ? `${documents} documents → JSON array` : '1 document → JSON' },
    };
  },
};

function errorText(e: EngineError): string {
  if (e.line !== undefined && e.column !== undefined) return `Line ${e.line}, column ${e.column}: ${e.message}`;
  if (e.line !== undefined) return `Line ${e.line}: ${e.message}`;
  return e.message;
}

function renderPreview(table: HTMLTableElement, headers: string[], rows: string[][]): void {
  const thead = document.createElement('thead');
  const head = thead.insertRow();
  for (const h of headers) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = h;
    th.title = h;
    head.append(th);
  }
  const tbody = document.createElement('tbody');
  for (const row of rows.slice(0, PREVIEW_ROWS)) {
    const tr = tbody.insertRow();
    for (const cell of row) {
      const td = tr.insertCell();
      td.textContent = cell;
      if (cell.length > 24) td.title = cell;
    }
  }
  table.replaceChildren(thead, tbody);
}

export function mountDataConvert(root: HTMLElement): void {
  // The server renders data-widget from the tool's validated engine id.
  const kind = root.dataset.widget as Kind;
  const convert = CONVERTERS[kind];
  const ext = OUTPUT_EXT[kind];
  const input = root.querySelector<HTMLTextAreaElement>('[data-field="input"]')!;
  const output = root.querySelector<HTMLTextAreaElement>('[data-field="output"]')!;
  const errorBox = root.querySelector<HTMLElement>('[data-field="error"]')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const fileInput = root.querySelector<HTMLInputElement>('[data-field="file"]')!;
  const dropTarget = root.querySelector<HTMLElement>('[data-field="drop-target"]')!;
  const preview = root.querySelector<HTMLElement>('[data-field="preview"]');
  const previewTitle = root.querySelector<HTMLElement>('[data-field="preview-title"]');
  const previewTable = root.querySelector<HTMLTableElement>('[data-field="preview-table"]');
  const idleText = stats.textContent ?? '';

  /** Base name of the last opened file, for the download name (`export.csv` → `export.json`). */
  let baseName = 'data';
  /** A notice about the opened file (e.g. its size), kept in front of the status. */
  let fileNotice = '';
  /**
   * A textarea's value turns every CRLF into LF. To keep bytes exact, the
   * opened file's text is converted (not the textarea's copy of it) until the
   * user edits the input, and Copy/Download use the engine's output (CSV rows
   * end with CRLF), not the textarea's.
   */
  let fileText: string | undefined;
  let result = '';
  let announceNext = false;
  let run = 0;

  /**
   * Show the error next to the field it is about (aria-invalid + described by
   * it), as the other widgets do. It is not an alert: mid-edit input is
   * invalid on most typing pauses, so it is announced only after a paste, a
   * file, the sample or an option change.
   */
  const showError = (message: string, field: 'input' | 'file') => {
    errorBox.hidden = false;
    errorBox.textContent = message;
    for (const el of [input, fileInput]) {
      if (el === (field === 'input' ? input : fileInput)) {
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-describedby', errorBox.id);
      } else {
        el.removeAttribute('aria-invalid');
        el.removeAttribute('aria-describedby');
      }
    }
  };
  const clearError = () => {
    errorBox.hidden = true;
    errorBox.textContent = '';
    for (const el of [input, fileInput]) {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    }
  };
  const hidePreview = () => {
    if (preview) preview.hidden = true;
    previewTable?.replaceChildren();
  };

  const update = async () => {
    const id = ++run;
    const text = fileText ?? input.value;
    if (text.trim() === '') {
      result = '';
      output.value = '';
      clearError();
      hidePreview();
      stats.textContent = idleText;
      announceNext = false;
      return;
    }
    let converted: EngineResult<Converted>;
    try {
      converted = await convert(text, root);
    } catch {
      converted = {
        ok: false,
        error: { message: 'The converter could not be loaded. Reload the page and try again.' },
      };
    }
    if (id !== run) return; // a newer input or option change superseded this run

    if (!converted.ok) {
      result = '';
      output.value = '';
      hidePreview();
      const message = errorText(converted.error);
      showError(message, 'input');
      stats.textContent = fileNotice || 'Fix the input to see the output';
      if (announceNext) announce(message);
    } else {
      clearError();
      result = converted.value.text;
      output.value = result;
      const status = converted.value.status;
      stats.textContent = fileNotice ? `${fileNotice} · ${status}` : status;
      const p = converted.value.preview;
      if (preview && previewTable && previewTitle && p) {
        renderPreview(previewTable, p.headers, p.rows);
        previewTitle.textContent =
          p.rows.length > PREVIEW_ROWS
            ? `Preview · first ${PREVIEW_ROWS} of ${plural(p.rows.length, 'row')}`
            : `Preview · ${plural(p.rows.length, 'row')}`;
        preview.hidden = false;
      }
      if (announceNext) announce(`Converted to ${ext.toUpperCase()}. ${status}`);
    }
    announceNext = false;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The conversion in flight, if any (the latest one; older runs are superseded). */
  let inflight: Promise<void> | undefined;
  const start = () => {
    clearTimeout(timer);
    timer = undefined;
    const p = update();
    inflight = p;
    void p.finally(() => {
      if (inflight === p) inflight = undefined;
    });
  };
  const now = start;

  /** The output for the input as it is now: runs a pending debounced update and waits for it. */
  const settledResult = async (): Promise<string> => {
    if (timer !== undefined) start();
    while (inflight) await inflight;
    return result;
  };

  input.addEventListener('input', () => {
    fileNotice = '';
    fileText = undefined;
    clearTimeout(timer);
    timer = setTimeout(start, DEBOUNCE_MS);
  });
  input.addEventListener('paste', () => {
    announceNext = true;
  });
  root.querySelector('.dc-options')?.addEventListener('change', () => {
    announceNext = true;
    now();
  });

  root.querySelector('[data-action="sample"]')?.addEventListener('click', () => {
    input.value = SAMPLES[kind];
    fileText = undefined;
    baseName = 'data';
    fileNotice = '';
    announceNext = true;
    now();
  });

  const loadFile = async (file: File) => {
    const dot = file.name.lastIndexOf('.');
    const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
    const accepted = INPUT_EXTS[kind];
    if (!accepted.includes(extension) && !file.type.startsWith('text/')) {
      const message = `"${file.name}" is not a supported file. Open a ${accepted.map((e) => `.${e}`).join(', ')} file or paste the text.`;
      showError(message, 'file');
      announce(message);
      return;
    }
    fileNotice =
      file.size > LARGE_FILE_BYTES
        ? `Large file (${Math.round(file.size / 1024 / 1024)} MB): converting may take a while`
        : '';
    if (fileNotice) stats.textContent = fileNotice;
    try {
      fileText = await file.text();
      input.value = fileText;
    } catch {
      showError(`"${file.name}" could not be read.`, 'file');
      announce(`"${file.name}" could not be read.`);
      return;
    }
    baseName = dot > 0 ? file.name.slice(0, dot) : file.name || 'data';
    announceNext = true;
    now();
  };

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = ''; // allow re-opening the same file
    if (file) void loadFile(file);
  });
  fileInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  // Dropping a file on the input pane loads it; dragged text still drops as text.
  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  let depth = 0;
  dropTarget.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    dropTarget.classList.add('is-dragover');
  });
  dropTarget.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });
  dropTarget.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) dropTarget.classList.remove('is-dragover');
  });
  dropTarget.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    dropTarget.classList.remove('is-dragover');
    const file = e.dataTransfer?.files[0];
    if (file) void loadFile(file);
  });

  bindOutputActions(root, {
    // Copy/Download right after typing must not return the previous result.
    getText: () => (timer === undefined && !inflight ? result : settledResult()),
    filename: () => `${baseName}.${ext}`,
    mime: MIME[ext],
    output,
  });
}
