/**
 * Client controller for Uuid.astro. Generated values are kept in canonical
 * form, so toggling a format option re-formats the same UUIDs instead of
 * replacing them. Imports engines and UI helpers only (never src/data).
 */
import { clampCount, formatUuid, generateUuids, UUID_MAX, type UuidFormat } from '../engines/text/uuid';
import { announce, copyText, downloadBlob, toast } from '../lib/client/ui';

const FILENAME = 'uuids.txt';
const CANONICAL: UuidFormat = { uppercase: false, hyphens: true, braces: false };

export function mountUuid(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('form')!;
  const count = root.querySelector<HTMLInputElement>('#uuid-count')!;
  const output = root.querySelector<HTMLTextAreaElement>('#uuid-output')!;
  const stats = root.querySelector<HTMLElement>('[data-stats]')!;
  const box = (name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.checked ?? false;

  let uuids: string[] = [];

  const format = (): UuidFormat => ({ uppercase: box('uppercase'), hyphens: !box('nohyphens'), braces: box('braces') });
  const render = () => {
    const fmt = format();
    output.value = uuids.map((u) => formatUuid(u, fmt)).join('\n');
  };

  const generate = (speak = true) => {
    const n = clampCount(Number(count.value));
    const clamped = String(n) !== count.value;
    count.value = String(n);
    uuids = generateUuids(n, CANONICAL);
    render();
    const label = `${n.toLocaleString('en-US')} ${n === 1 ? 'UUID' : 'UUIDs'}`;
    stats.textContent = `${label} generated`;
    if (speak) announce(clamped ? `Generated ${label}. Allowed range is 1 to ${UUID_MAX}.` : `Generated ${label}`);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    generate();
  });

  root.querySelector('.uuid-format')?.addEventListener('change', () => {
    render();
    if (uuids.length > 0) announce('Format updated');
  });

  root.querySelector('[data-action="copy"]')?.addEventListener('click', async () => {
    if (output.value === '') return toast('Nothing to copy yet');
    toast((await copyText(output.value)) ? 'Copied' : 'Copy failed: select the output and press Ctrl+C');
  });

  root.querySelector('[data-action="download"]')?.addEventListener('click', () => {
    if (output.value === '') return toast('Nothing to download yet');
    downloadBlob(new Blob([output.value + '\n'], { type: 'text/plain;charset=utf-8' }), FILENAME);
    announce(`Downloading ${FILENAME}`);
  });

  // A first batch on arrival, so the page is useful without a click.
  generate(false);
}
