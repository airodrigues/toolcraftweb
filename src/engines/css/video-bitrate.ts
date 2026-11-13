/**
 * Video bitrate calculator (spec §7): (a) a recommended bitrate range for a
 * resolution, frame rate and codec; (b) bitrate × duration ↔ file size.
 * Pure functions. Sizes are decimal: 1 MB = 1,000,000 bytes, 1 kbps = 1000 bit/s.
 */
import { fail, ok, type EngineResult } from '../result';

export type Resolution = '720p' | '1080p' | '1440p' | '2160p';
export type Fps = 24 | 25 | 30 | 48 | 50 | 60;
export type Codec = 'h264' | 'h265' | 'av1';
export type Range = { minKbps: number; maxKbps: number };

export const RESOLUTIONS: readonly Resolution[] = ['720p', '1080p', '1440p', '2160p'];
export const FPS_VALUES: readonly Fps[] = [24, 25, 30, 48, 50, 60];
export const CODECS: readonly Codec[] = ['h264', 'h265', 'av1'];
export const CODEC_NAMES: Record<Codec, string> = { h264: 'H.264', h265: 'H.265', av1: 'AV1' };

/** Audio bitrate assumed when none is given. */
export const DEFAULT_AUDIO_KBPS = 128;

/**
 * H.264 SDR base in kbps, [min, max]. "standard" is up to 30 fps, "high" is
 * above 30 fps.
 */
export const BITRATE_TABLE: Record<Resolution, { standard: [number, number]; high: [number, number] }> = {
  '720p': { standard: [5000, 6500], high: [7500, 9500] },
  '1080p': { standard: [8000, 10000], high: [12000, 15000] },
  '1440p': { standard: [16000, 20000], high: [24000, 30000] },
  '2160p': { standard: [35000, 45000], high: [53000, 68000] },
};

/** Bitrate relative to H.264 for similar quality: a rule of thumb, not a guarantee. */
export const CODEC_MULTIPLIER: Record<Codec, number> = { h264: 1, h265: 0.6, av1: 0.5 };
/** The same multipliers in tenths, so the arithmetic stays in integers. */
const CODEC_TENTHS: Record<Codec, number> = { h264: 10, h265: 6, av1: 5 };

const round100 = (kbps: number) => Math.round(kbps / 100) * 100;

export function recommendBitrate(p: { resolution: Resolution; fps: Fps; codec: Codec }): Range {
  const [min, max] = BITRATE_TABLE[p.resolution][p.fps > 30 ? 'high' : 'standard'];
  const m = CODEC_TENTHS[p.codec];
  return { minKbps: round100((min * m) / 10), maxKbps: round100((max * m) / 10) };
}

function check(name: string, value: number, strict: boolean): void {
  if (!Number.isFinite(value) || value < 0 || (strict && value === 0)) {
    throw new RangeError(`${name} must be a number ${strict ? 'above' : 'of at least'} 0`);
  }
}

/** File size in decimal MB, rounded to 2 decimals: (video + audio) kbps × seconds ÷ 8000. */
export function fileSizeMB(videoKbps: number, durationSec: number, audioKbps = DEFAULT_AUDIO_KBPS): number {
  check('The video bitrate', videoKbps, false);
  check('The duration', durationSec, true);
  check('The audio bitrate', audioKbps, false);
  // kbps × s ÷ 80 is hundredths of a MB.
  return Math.round(((videoKbps + audioKbps) * durationSec) / 80) / 100;
}

/** The video bitrate (kbps, floored, at least 0) that fills `sizeMB` with the audio. */
export function bitrateForSize(sizeMB: number, durationSec: number, audioKbps = DEFAULT_AUDIO_KBPS): number {
  check('The file size', sizeMB, false);
  check('The duration', durationSec, true);
  check('The audio bitrate', audioKbps, false);
  // Work in whole bytes: 60.96 × 1e6 is 60960000.000000004 in floating point.
  const bytes = Math.round(sizeMB * 1e6);
  const totalKbps = (bytes * 8) / (durationSec * 1000);
  // The epsilon absorbs float error just below a whole number (7999.999999 → 8000).
  return Math.max(0, Math.floor(totalKbps - audioKbps + 1e-9));
}

/**
 * `hh:mm:ss`, `mm:ss` or plain seconds, whole numbers only. The first part has
 * no upper limit; minutes and seconds after it must be below 60.
 */
export function parseDuration(input: string): EngineResult<number> {
  const s = input.trim();
  if (!/^\d+(?::\d+){0,2}$/.test(s)) return fail('Use hh:mm:ss, e.g. 00:10:00');
  const parts = s.split(':').map(Number);
  // Only the first part may reach 60 or more: 75:00 is 75 minutes, 4500 is 4500 seconds.
  if (parts.length > 1 && parts.at(-1)! >= 60) return fail('Seconds must be below 60');
  if (parts.length === 3 && parts[1]! >= 60) return fail('Minutes must be below 60 in hh:mm:ss');
  const seconds = parts.reduce((total, n) => total * 60 + n, 0);
  if (seconds === 0) return fail('The duration must be above 0');
  return ok(seconds);
}

/**
 * A non-negative decimal such as `8000`, `60.96` or `60,96` (a single comma
 * is a decimal point when there is no dot); anything else → null.
 */
export function parseAmount(input: string): number | null {
  let s = input.trim();
  if (!s.includes('.') && s.split(',').length === 2) s = s.replace(',', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** At most 2 decimals, trailing zeros trimmed. */
const num = (n: number) => String(Number(n.toFixed(2)));

const mbps = (kbps: number) => num(kbps / 1000);

/** `8–10 Mbps` */
export function formatRange(r: Range): string {
  return `${mbps(r.minKbps)}–${mbps(r.maxKbps)} Mbps`;
}

/** `8000–10000 kbps · about 61–76 MB per minute with 128 kbps audio` */
export function describeRecommendation(r: Range): string {
  const perMin = (kbps: number) => Math.round(fileSizeMB(kbps, 60));
  return (
    `${r.minKbps}–${r.maxKbps} kbps · about ${perMin(r.minKbps)}–${perMin(r.maxKbps)} MB ` +
    `per minute with ${DEFAULT_AUDIO_KBPS} kbps audio`
  );
}

/** Status line for bitrate → size. */
export function describeFileSize(videoKbps: number, durationSec: number, audioKbps: number): string {
  const size = fileSizeMB(videoKbps, durationSec, audioKbps);
  return `${num(videoKbps)} kbps video + ${num(audioKbps)} kbps audio for ${formatDuration(durationSec)} = ${size.toFixed(2)} MB`;
}

/** Status line for size → bitrate. */
export function describeBitrateForSize(sizeMB: number, durationSec: number, audioKbps: number): string {
  const video = bitrateForSize(sizeMB, durationSec, audioKbps);
  const time = formatDuration(durationSec);
  if (video === 0) {
    return `No room for video: ${num(audioKbps)} kbps audio alone takes ${num(fileSizeMB(0, durationSec, audioKbps))} MB in ${time}`;
  }
  return `${num(sizeMB)} MB in ${time} with ${num(audioKbps)} kbps audio = ${video} kbps video (${num(Number((video / 1000).toFixed(1)))} Mbps)`;
}
