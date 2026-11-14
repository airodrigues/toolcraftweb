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
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.opacity = '0';
  document.body.append(ta);
  // execCommand('copy') copies the focused selection, so the textarea needs focus.
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  previous?.focus({ preventScroll: true });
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

/**
 * The one rule for text downloads: the file ends with exactly one line break.
 * Trailing breaks are collapsed and one is added, CRLF when the text uses CRLF.
 */
export function withFinalNewline(text: string): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return text.replace(/(?:\r\n|\r|\n)+$/, '') + eol;
}

type NavigatorLike = {
  platform?: string;
  userAgent?: string;
  maxTouchPoints?: number;
  userAgentData?: { platform?: string; mobile?: boolean };
};

/** How to copy a selection by hand on this device, as the end of a sentence. */
export function manualCopyHint(nav: NavigatorLike = navigator as NavigatorLike): string {
  const platform = nav.userAgentData?.platform || nav.platform || '';
  const ua = nav.userAgent ?? '';
  const ipad = /Mac/i.test(platform) && (nav.maxTouchPoints ?? 0) > 1; // iPadOS reports a Mac platform
  const touch = nav.userAgentData?.mobile ?? (ipad || /Android|iPhone|iPad|iPod|Mobile/i.test(ua));
  if (touch) return 'use Copy from the selection menu';
  return /Mac|macOS|iPhone|iPad|iPod/i.test(platform) ? 'press ⌘C' : 'press Ctrl+C';
}

export type BlobDownload = {
  /**
   * The file to save, or null when there is nothing yet. May be a promise
   * (e.g. a render still in progress); a rejection is reported in a toast.
   */
  getBlob: () => Blob | null | Promise<Blob | null>;
  /** Download file name, fixed or computed at click time. */
  filename: string | (() => string);
};

/**
 * Wire the `[data-action="download"]` button inside `root` to save a binary
 * Blob (PNG, ICO, PDF…) as-is. Same wording and announcement as the text
 * download in `bindOutputActions`.
 */
export function bindBlobDownload(root: ParentNode, opts: BlobDownload): void {
  root.querySelector('[data-action="download"]')?.addEventListener('click', async () => {
    let blob: Blob | null;
    try {
      blob = await opts.getBlob();
    } catch (err) {
      return toast(`Could not create the file: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (!blob) return toast('Nothing to download yet');
    const name = typeof opts.filename === 'function' ? opts.filename() : opts.filename;
    downloadBlob(blob, name);
    announce(`Downloading ${name}`);
  });
}

export type OutputActions = {
  /**
   * Current output text; blank text gets a "Nothing to … yet" toast. A widget
   * whose output is still being computed (an async conversion just after
   * typing) returns a promise; return a plain string otherwise, so the copy
   * runs inside the click, where every browser allows clipboard writes.
   */
  getText: () => string | Promise<string>;
  /** Download file name, fixed or computed at click time. */
  filename: string | (() => string);
  /** Download MIME type. Default `text/plain;charset=utf-8`. */
  mime?: string;
  /** End the downloaded file with exactly one line break (default true). */
  finalNewline?: boolean;
  /** Output element to select when the clipboard refuses, so it can be copied by hand. */
  output?: HTMLTextAreaElement | HTMLInputElement;
};

/**
 * Wire the `[data-action="copy"]` and `[data-action="download"]` buttons
 * inside `root`. Every widget uses this, so wording, the newline rule and
 * focus handling stay identical across tools.
 */
export function bindOutputActions(root: ParentNode, opts: OutputActions): void {
  const blank = (text: string) => text.trim() === '';

  root.querySelector('[data-action="copy"]')?.addEventListener('click', async () => {
    const pending = opts.getText();
    const text = typeof pending === 'string' ? pending : await pending;
    if (blank(text)) return toast('Nothing to copy yet');
    if (await copyText(text)) return toast('Copied');
    if (opts.output) {
      opts.output.focus();
      opts.output.select();
      toast(`Could not copy. The output is selected: ${manualCopyHint()}.`);
    } else {
      toast(`Could not copy. Select the output and ${manualCopyHint()}.`);
    }
  });

  root.querySelector('[data-action="download"]')?.addEventListener('click', async () => {
    const pending = opts.getText();
    const text = typeof pending === 'string' ? pending : await pending;
    if (blank(text)) return toast('Nothing to download yet');
    const name = typeof opts.filename === 'function' ? opts.filename() : opts.filename;
    const body = opts.finalNewline === false ? text : withFinalNewline(text);
    downloadBlob(new Blob([body], { type: opts.mime ?? 'text/plain;charset=utf-8' }), name);
    announce(`Downloading ${name}`);
  });
}
