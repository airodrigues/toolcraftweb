/**
 * Browser-side UI helpers shared by every widget. No catalog imports here:
 * this module ships to the client.
 *
 * Base.astro renders `#sr-live` and `#toast` statically (live regions work
 * best when they exist before the first message); the helpers create them
 * on demand so they also work in isolation.
 */

const TOAST_MS = 2500;

function region(id: string, init: (el: HTMLElement) => void): HTMLElement {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    init(el);
    document.body.append(el);
  }
  return el;
}

/** Politely announce a status message to assistive technology. */
export function announce(message: string): void {
  const live = region('sr-live', (el) => {
    el.className = 'visually-hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
  });
  // Clear first so repeating the same message is announced again.
  live.textContent = '';
  setTimeout(() => {
    live.textContent = message;
  }, 50);
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Short visual confirmation (e.g. "Copied"), also announced via #sr-live. */
export function toast(message: string): void {
  const el = region('toast', (node) => {
    node.className = 'toast';
    // Screen readers get the message through announce(); avoid a double read.
    node.setAttribute('aria-hidden', 'true');
  });
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), TOAST_MS);
  announce(message);
}

/** Copy text to the clipboard. Resolves false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission denied or insecure context: fall through to the legacy path.
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/** Save a Blob under the given filename. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
