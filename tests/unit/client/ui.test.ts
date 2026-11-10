// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announce, copyText, downloadBlob, toast } from '../../../src/lib/client/ui';

beforeEach(() => {
  document.body.innerHTML = '';
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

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
    vi.unstubAllGlobals();
  });

  it('falls back to execCommand and reports failure as false', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    const exec = vi.fn().mockReturnValue(false);
    (document as unknown as { execCommand: unknown }).execCommand = exec;
    await expect(copyText('hello')).resolves.toBe(false);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('downloadBlob', () => {
  it('clicks a temporary link with the filename and revokes the URL', () => {
    const create = vi.fn().mockReturnValue('blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this);
    });
    downloadBlob(new Blob(['x']), 'logo.png');
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.download).toBe('logo.png');
    expect(clicks[0]!.href).toBe('blob:x');
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});
