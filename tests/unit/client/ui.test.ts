// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  announce,
  bindBlobDownload,
  bindOutputActions,
  copyText,
  downloadBlob,
  manualCopyHint,
  toast,
  withFinalNewline,
} from '../../../src/lib/client/ui';

const original = {
  createObjectURL: URL.createObjectURL,
  revokeObjectURL: URL.revokeObjectURL,
  execCommand: document.execCommand,
};

beforeEach(() => {
  document.body.innerHTML = '';
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  URL.createObjectURL = original.createObjectURL;
  URL.revokeObjectURL = original.revokeObjectURL;
  document.execCommand = original.execCommand;
});

/** Stub URL.createObjectURL and anchor clicks; returns the downloaded blobs and names. */
function captureDownloads() {
  const blobs: Blob[] = [];
  const names: string[] = [];
  URL.createObjectURL = vi.fn((b: Blob) => {
    blobs.push(b);
    return 'blob:x';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { blobs, names };
}

describe('announce', () => {
  it('writes to a single polite #sr-live region', () => {
    announce('Converted 1 file');
    vi.runAllTimers();
    const live = document.querySelectorAll('#sr-live');
    expect(live).toHaveLength(1);
    expect(live[0]!.getAttribute('aria-live')).toBe('polite');
    expect(live[0]!.textContent).toBe('Converted 1 file');
  });

  it('reuses an existing region', () => {
    document.body.innerHTML = '<div id="sr-live" aria-live="polite"></div>';
    announce('a');
    announce('b');
    vi.runAllTimers();
    expect(document.querySelectorAll('#sr-live')).toHaveLength(1);
    expect(document.getElementById('sr-live')!.textContent).toBe('b');
  });
});

describe('toast', () => {
  it('shows one #toast region and hides it after 2.5 s', () => {
    toast('Copied');
    toast('Copied again');
    const el = document.getElementById('toast')!;
    expect(document.querySelectorAll('#toast')).toHaveLength(1);
    expect(el.textContent).toBe('Copied again');
    expect(el.classList.contains('is-visible')).toBe(true);
    vi.advanceTimersByTime(2400);
    expect(el.classList.contains('is-visible')).toBe(true);
    vi.advanceTimersByTime(200);
    expect(el.classList.contains('is-visible')).toBe(false);
  });

  it('announces the message to screen readers', () => {
    toast('Copied');
    vi.runAllTimers();
    expect(document.getElementById('sr-live')!.textContent).toBe('Copied');
  });
});

describe('copyText', () => {
  it('uses the async clipboard API', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('falls back to execCommand and reports failure as false', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    const exec = vi.fn().mockReturnValue(false);
    document.execCommand = exec;
    await expect(copyText('hello')).resolves.toBe(false);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('focuses and selects the fallback textarea, then restores focus', async () => {
    vi.stubGlobal('navigator', {});
    document.body.innerHTML = '<button id="b">Copy</button>';
    const button = document.getElementById('b')!;
    button.focus();
    let state = { focused: false, selected: '' };
    document.execCommand = vi.fn(() => {
      const ta = document.activeElement as HTMLTextAreaElement;
      state = {
        focused: ta.tagName === 'TEXTAREA',
        selected: ta.value.slice(ta.selectionStart, ta.selectionEnd),
      };
      return true;
    });
    await expect(copyText('hello')).resolves.toBe(true);
    expect(state).toEqual({ focused: true, selected: 'hello' });
    expect(document.activeElement).toBe(button);
  });
});

describe('downloadBlob', () => {
  it('clicks a temporary link with the filename and revokes the URL', () => {
    const { names } = captureDownloads();
    downloadBlob(new Blob(['x']), 'logo.png');
    expect(names).toEqual(['logo.png']);
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
});

describe('withFinalNewline', () => {
  it('ends text with exactly one line break', () => {
    expect(withFinalNewline('a')).toBe('a\n');
    expect(withFinalNewline('a\n')).toBe('a\n');
    expect(withFinalNewline('a\n\n\n')).toBe('a\n');
    expect(withFinalNewline('a\n\nb')).toBe('a\n\nb\n');
  });

  it('keeps CRLF text in CRLF', () => {
    expect(withFinalNewline('a,b\r\n1,2')).toBe('a,b\r\n1,2\r\n');
    expect(withFinalNewline('a,b\r\n1,2\r\n\r\n')).toBe('a,b\r\n1,2\r\n');
  });
});

describe('manualCopyHint', () => {
  it('names the right shortcut per platform', () => {
    expect(manualCopyHint({ platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 0 })).toBe('press ⌘C');
    expect(manualCopyHint({ userAgentData: { platform: 'macOS', mobile: false } })).toBe('press ⌘C');
    expect(manualCopyHint({ platform: 'Win32', userAgent: 'Windows NT 10.0' })).toBe('press Ctrl+C');
    expect(manualCopyHint({ platform: 'Linux x86_64', userAgent: 'X11; Linux' })).toBe('press Ctrl+C');
  });

  it('gives touch devices a non-keyboard hint (including iPadOS, which reports a Mac)', () => {
    expect(manualCopyHint({ platform: 'iPhone', userAgent: 'iPhone; Mobile' })).toBe(
      'use Copy from the selection menu',
    );
    expect(manualCopyHint({ platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 5 })).toBe(
      'use Copy from the selection menu',
    );
    expect(manualCopyHint({ userAgentData: { platform: 'Android', mobile: true } })).toBe(
      'use Copy from the selection menu',
    );
  });
});

describe('bindOutputActions', () => {
  function mount(text: string, filename: string | (() => string) = 'out.txt') {
    document.body.innerHTML = `
      <div id="root">
        <textarea id="out"></textarea>
        <button data-action="copy">Copy</button>
        <button data-action="download">Download</button>
      </div>`;
    const root = document.getElementById('root')!;
    const output = document.getElementById('out') as HTMLTextAreaElement;
    output.value = text;
    bindOutputActions(root, { getText: () => output.value, filename, output });
    const click = async (action: string) => {
      root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!.click();
      await vi.runAllTimersAsync();
    };
    return { root, output, click };
  }

  const toastText = () => document.getElementById('toast')?.textContent;

  it('copies the text and confirms with a toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { click } = mount('hello');
    await click('copy');
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(toastText()).toBe('Copied');
  });

  it('says there is nothing to copy or download for blank output', async () => {
    const { click } = mount('  \n');
    await click('copy');
    expect(toastText()).toBe('Nothing to copy yet');
    await click('download');
    expect(toastText()).toBe('Nothing to download yet');
  });

  it('selects the output and gives a platform hint when copying fails', async () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 0 });
    document.execCommand = vi.fn().mockReturnValue(false);
    const { output, click } = mount('hello');
    await click('copy');
    expect(toastText()).toBe('Could not copy. The output is selected: press ⌘C.');
    expect(document.activeElement).toBe(output);
    expect(output.selectionStart).toBe(0);
    expect(output.selectionEnd).toBe(5);
  });

  it('downloads with exactly one final newline under the given name and announces it', async () => {
    const { blobs, names } = captureDownloads();
    const { click } = mount('a\nb\n\n', () => 'computed.txt');
    await click('download');
    expect(names).toEqual(['computed.txt']);
    expect(await blobs[0]!.text()).toBe('a\nb\n');
    expect(blobs[0]!.type).toBe('text/plain;charset=utf-8');
    expect(document.getElementById('sr-live')!.textContent).toBe('Downloading computed.txt');
  });

  it('waits for an output that is still being computed (a promise from getText)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { blobs, names } = captureDownloads();
    document.body.innerHTML = `
      <div id="root"><button data-action="copy">Copy</button><button data-action="download">Download</button></div>`;
    const root = document.getElementById('root')!;
    bindOutputActions(root, { getText: () => Promise.resolve('fresh'), filename: 'f.txt' });
    root.querySelector<HTMLButtonElement>('[data-action="copy"]')!.click();
    await vi.runAllTimersAsync();
    expect(writeText).toHaveBeenCalledWith('fresh');
    root.querySelector<HTMLButtonElement>('[data-action="download"]')!.click();
    await vi.runAllTimersAsync();
    expect(names).toEqual(['f.txt']);
    expect(await blobs[0]!.text()).toBe('fresh\n');
  });
});

describe('bindBlobDownload', () => {
  function mount(getBlob: () => Blob | null | Promise<Blob | null>, filename: string | (() => string) = 'logo.png') {
    document.body.innerHTML = `
      <div id="root"><button data-action="download">Download PNG</button></div>`;
    const root = document.getElementById('root')!;
    bindBlobDownload(root, { getBlob, filename });
    return async () => {
      root.querySelector<HTMLButtonElement>('[data-action="download"]')!.click();
      await vi.runAllTimersAsync();
    };
  }

  it('downloads the binary Blob unchanged under the computed name and announces it', async () => {
    const { blobs, names } = captureDownloads();
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
    const click = mount(() => Promise.resolve(png), () => 'logo.png');
    await click();
    expect(names).toEqual(['logo.png']);
    expect(blobs[0]).toBe(png);
    expect(document.getElementById('sr-live')!.textContent).toBe('Downloading logo.png');
  });

  it('says there is nothing to download when there is no Blob yet', async () => {
    const { names } = captureDownloads();
    const click = mount(() => null);
    await click();
    expect(names).toEqual([]);
    expect(document.getElementById('toast')!.textContent).toBe('Nothing to download yet');
  });

  it('reports a failed render instead of downloading nothing', async () => {
    const { names } = captureDownloads();
    const click = mount(() => Promise.reject(new Error('too big')));
    await click();
    expect(names).toEqual([]);
    expect(document.getElementById('toast')!.textContent).toBe('Could not create the file: too big');
  });
});
