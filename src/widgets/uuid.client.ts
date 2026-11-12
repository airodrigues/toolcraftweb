/**
 * Client controller for Uuid.astro. Generated values are kept in canonical
 * form, so toggling a format option re-formats the same UUIDs instead of
 * replacing them. Imports engines and UI helpers only (never src/data).
 */
import { clampCount, formatUuid, generateUuids, UUID_MAX, type UuidFormat } from '../engines/text/uuid';
import { announce, bindOutputActions } from '../lib/client/ui';

const CANONICAL: UuidFormat = { uppercase: false, hyphens: true, braces: false };

export function mountUuid(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('form')!;
  const count = root.querySelector<HTMLInputElement>('[data-field="count"]')!;
  const output = root.querySelector<HTMLTextAreaElement>('[data-field="output"]')!;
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

  bindOutputActions(root, { getText: () => output.value, filename: 'uuids.txt', output });

  // A first batch on arrival, so the page is useful without a click.
  generate(false);
}
