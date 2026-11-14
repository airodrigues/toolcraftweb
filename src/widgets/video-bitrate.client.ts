/**
 * Client controller for VideoBitrate.astro. Imports the engine and UI helpers
 * only (never src/data, which would bundle Zod).
 */
import {
  bitrateForSize,
  describeBitrateForSize,
  describeFileSize,
  describeRecommendation,
  fileSizeMB,
  formatRange,
  parseAmount,
  parseDuration,
  recommendBitrate,
  type Codec,
  type Fps,
  type Resolution,
} from '../engines/css/video-bitrate';
import { announce } from '../lib/client/ui';

/** Results are announced once typing pauses, not on every keystroke. */
const ANNOUNCE_MS = 600;

function mark(input: HTMLInputElement, valid: boolean): void {
  if (valid) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
}

export function mountVideoBitrate(root: HTMLElement): void {
  const field = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-field="${name}"]`)!;
  const scale = Number(root.dataset.scale) || 70000;

  /*
   * Screen readers voice what the user types or picks but not the results it
   * produces, so results go through the shared announce() once input pauses.
   * The result elements have aria-live="off" so nothing is read twice.
   */
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  const announceSoon = (message: () => string) => {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const text = message();
      if (text !== '') announce(text);
    }, ANNOUNCE_MS);
  };

  // ---------- Tabs (WAI-ARIA tabs pattern, automatic activation) ----------
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')];

  const select = (tab: HTMLButtonElement, focus: boolean) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    for (const p of panels) p.hidden = p.dataset.panel !== tab.dataset.tab;
    if (focus) tab.focus();
  };

  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(tab);
      const next =
        e.key === 'ArrowRight'
          ? tabs[(i + 1) % tabs.length]
          : e.key === 'ArrowLeft'
            ? tabs[(i - 1 + tabs.length) % tabs.length]
            : e.key === 'Home'
              ? tabs[0]
              : e.key === 'End'
                ? tabs.at(-1)
                : undefined;
      if (!next) return;
      e.preventDefault();
      select(next, true);
    });
  }

  // ---------- Recommended bitrate ----------
  const range = field<HTMLOutputElement>('range');
  const rangeDetail = field<HTMLElement>('range-detail');
  const bar = field<HTMLElement>('bar');
  const picked = (name: string) =>
    root.querySelector<HTMLInputElement>(`input[type="radio"][name$="-${name}"]:checked`)!.value;

  const recommend = () => {
    const r = recommendBitrate({
      resolution: picked('resolution') as Resolution,
      fps: Number(picked('fps')) as Fps,
      codec: picked('codec') as Codec,
    });
    range.textContent = formatRange(r);
    rangeDetail.textContent = describeRecommendation(r);
    bar.style.left = `${(r.minKbps / scale) * 100}%`;
    bar.style.width = `${((r.maxKbps - r.minKbps) / scale) * 100}%`;
    return `Recommended: ${range.textContent}, ${r.minKbps} to ${r.maxKbps} kbps`;
  };

  for (const radio of root.querySelectorAll<HTMLInputElement>('[data-panel="recommend"] input[type="radio"]')) {
    radio.addEventListener('change', () => {
      const message = recommend();
      announceSoon(() => message);
    });
  }

  // ---------- File size ↔ bitrate ----------
  const duration = field<HTMLInputElement>('duration');
  const audio = field<HTMLInputElement>('audio');
  const video = field<HTMLInputElement>('video');
  const size = field<HTMLInputElement>('size');
  const stats = root.querySelector<HTMLElement>('[data-panel="size"] [data-stats]')!;
  const idleStats = stats.textContent ?? '';

  /** The field the user set last; the other one is solved. */
  let driver: 'video' | 'size' = 'video';

  const solve = () => {
    const blank = (i: HTMLInputElement) => i.value.trim() === '';
    const d = parseDuration(duration.value);
    const a = parseAmount(audio.value);
    const known = parseAmount((driver === 'video' ? video : size).value);
    const knownInput = driver === 'video' ? video : size;
    const solvedInput = driver === 'video' ? size : video;
    mark(duration, d.ok || blank(duration));
    mark(audio, a !== null);
    mark(knownInput, known !== null || blank(knownInput));
    mark(solvedInput, true);

    if (blank(duration) || blank(knownInput)) {
      solvedInput.value = '';
      stats.textContent = idleStats;
      return;
    }
    const problem = !d.ok
      ? d.error.message
      : a === null
        ? 'Enter an audio bitrate of 0 or more'
        : known === null
          ? `Enter the ${driver === 'video' ? 'video bitrate' : 'file size'} as a number`
          : '';
    if (problem || !d.ok || a === null || known === null) {
      solvedInput.value = '';
      stats.textContent = problem;
      return;
    }
    if (driver === 'video') {
      size.value = fileSizeMB(known, d.value, a).toFixed(2);
      stats.textContent = describeFileSize(known, d.value, a);
    } else {
      video.value = String(bitrateForSize(known, d.value, a));
      stats.textContent = describeBitrateForSize(known, d.value, a);
    }
  };

  const onInput = () => {
    solve();
    announceSoon(() => stats.textContent ?? '');
  };

  duration.addEventListener('input', onInput);
  audio.addEventListener('input', onInput);
  video.addEventListener('input', () => {
    driver = 'video';
    onInput();
  });
  size.addEventListener('input', () => {
    driver = 'size';
    onInput();
  });

  // Browsers may restore radio choices on back/forward navigation.
  recommend();
}
