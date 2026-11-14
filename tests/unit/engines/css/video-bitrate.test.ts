import { describe, expect, it } from 'vitest';
import {
  BITRATE_TABLE,
  CODEC_MULTIPLIER,
  bitrateForSize,
  describeBitrateForSize,
  describeFileSize,
  describeRecommendation,
  fileSizeMB,
  formatDuration,
  formatRange,
  parseAmount,
  parseDuration,
  recommendBitrate,
  type Codec,
  type Fps,
  type Resolution,
} from '../../../../src/engines/css/video-bitrate';

describe('BITRATE_TABLE', () => {
  it('is the H.264 SDR base from the brief', () => {
    expect(BITRATE_TABLE).toEqual({
      '720p': { standard: [5000, 6500], high: [7500, 9500] },
      '1080p': { standard: [8000, 10000], high: [12000, 15000] },
      '1440p': { standard: [16000, 20000], high: [24000, 30000] },
      '2160p': { standard: [35000, 45000], high: [53000, 68000] },
    });
    expect(CODEC_MULTIPLIER).toEqual({ h264: 1, h265: 0.6, av1: 0.5 });
  });
});

describe('recommendBitrate', () => {
  it('1080p 30 fps H.264 is 8000–10000 kbps', () => {
    expect(recommendBitrate({ resolution: '1080p', fps: 30, codec: 'h264' })).toEqual({ minKbps: 8000, maxKbps: 10000 });
  });

  it('2160p 60 fps H.265 is 0.6 × the high bucket', () => {
    expect(recommendBitrate({ resolution: '2160p', fps: 60, codec: 'h265' })).toEqual({ minKbps: 31800, maxKbps: 40800 });
  });

  it('720p 24 fps AV1 rounds 3250 up to 3300', () => {
    expect(recommendBitrate({ resolution: '720p', fps: 24, codec: 'av1' })).toEqual({ minKbps: 2500, maxKbps: 3300 });
  });

  it('24, 25 and 30 fps share the standard bucket; 48, 50 and 60 the high one', () => {
    for (const fps of [24, 25, 30] as const) {
      expect(recommendBitrate({ resolution: '1440p', fps, codec: 'h264' })).toEqual({ minKbps: 16000, maxKbps: 20000 });
    }
    for (const fps of [48, 50, 60] as const) {
      expect(recommendBitrate({ resolution: '1440p', fps, codec: 'h264' })).toEqual({ minKbps: 24000, maxKbps: 30000 });
    }
  });

  it('every combination is a multiple of 100 with min ≤ max', () => {
    const resolutions: Resolution[] = ['720p', '1080p', '1440p', '2160p'];
    const fpsList: Fps[] = [24, 25, 30, 48, 50, 60];
    const codecs: Codec[] = ['h264', 'h265', 'av1'];
    for (const resolution of resolutions)
      for (const fps of fpsList)
        for (const codec of codecs) {
          const r = recommendBitrate({ resolution, fps, codec });
          expect(r.minKbps % 100).toBe(0);
          expect(r.maxKbps % 100).toBe(0);
          expect(r.minKbps).toBeLessThanOrEqual(r.maxKbps);
        }
  });
});

describe('fileSizeMB', () => {
  it('8000 kbps for 60 s with 128 kbps audio is 60.96 MB', () => {
    expect(fileSizeMB(8000, 60)).toBe(60.96);
  });

  it('audio is optional and may be 0', () => {
    expect(fileSizeMB(8000, 60, 0)).toBe(60);
    expect(fileSizeMB(8000, 600, 192)).toBe(614.4);
  });

  it('rounds to 2 decimals', () => {
    // (1000 + 128) × 7 ÷ 8000 = 0.987 MB
    expect(fileSizeMB(1000, 7)).toBe(0.99);
  });

  it('rejects a duration that is not above 0 and negative bitrates', () => {
    expect(() => fileSizeMB(8000, 0)).toThrow(RangeError);
    expect(() => fileSizeMB(-1, 60)).toThrow(RangeError);
    expect(() => fileSizeMB(8000, 60, -1)).toThrow(RangeError);
  });
});

describe('bitrateForSize', () => {
  it('60.96 MB over 60 s is exactly 8000 kbps (no float drift to 7999)', () => {
    expect(bitrateForSize(60.96, 60)).toBe(8000);
  });

  it('guards against float error where naive arithmetic drifts', () => {
    // Math.floor(2.01 * 8000 / 1) is 16079 in floating point; the exact value is 16080.
    expect(Math.floor((2.01 * 8000) / 1)).toBe(16079);
    expect(bitrateForSize(2.01, 1, 0)).toBe(16080);
    expect(bitrateForSize(8.03, 1, 0)).toBe(64240);
  });

  it('gives the bitrate back exactly when fileSizeMB needed no rounding', () => {
    // These sizes are exact to 2 decimals, so nothing is lost on the way back.
    for (const kbps of [1000, 2500, 5000, 8000, 12345, 45000, 68000]) {
      for (const sec of [60, 600, 3600]) {
        expect(bitrateForSize(fileSizeMB(kbps, sec), sec), `${kbps} kbps, ${sec} s`).toBe(kbps);
      }
    }
  });

  it('is at most 1 kbps under after a rounded size (60 s and longer)', () => {
    // 1003 kbps for 60 s is 8.4975 MB, shown as 8.48 MB, which leaves room for 1002 kbps only.
    expect(fileSizeMB(1003, 60)).toBe(8.48);
    expect(bitrateForSize(8.48, 60)).toBe(1002);
    for (let kbps = 1000; kbps <= 1100; kbps++) {
      const back = bitrateForSize(fileSizeMB(kbps, 60), 60);
      expect(kbps - back, `${kbps} kbps`).toBeGreaterThanOrEqual(-1);
      expect(kbps - back, `${kbps} kbps`).toBeLessThanOrEqual(1);
    }
  });

  it('is floored, so the file stays under the size', () => {
    // 500 MB over 10 minutes: 6666.67 − 128 = 6538.67 kbps
    expect(bitrateForSize(500, 600)).toBe(6538);
    expect(fileSizeMB(6538, 600)).toBeLessThanOrEqual(500);
  });

  it('is 0 when the audio alone fills the size', () => {
    expect(bitrateForSize(1, 600)).toBe(0);
  });

  it('accepts a different audio bitrate', () => {
    expect(bitrateForSize(60, 60, 0)).toBe(8000);
  });

  it('rejects a duration that is not above 0', () => {
    expect(() => bitrateForSize(100, 0)).toThrow(RangeError);
  });
});

describe('parseDuration', () => {
  it('reads hh:mm:ss, mm:ss and plain seconds', () => {
    expect(parseDuration('00:01:00')).toEqual({ ok: true, value: 60 });
    expect(parseDuration('1:30:15')).toEqual({ ok: true, value: 5415 });
    expect(parseDuration(' 10:00 ')).toEqual({ ok: true, value: 600 });
    expect(parseDuration('90')).toEqual({ ok: true, value: 90 });
    expect(parseDuration('100:00:00')).toEqual({ ok: true, value: 360000 });
    // Only the first part may be 60 or more: 75:00 is 75 minutes, 4500 is 4500 seconds.
    expect(parseDuration('75:00')).toEqual({ ok: true, value: 4500 });
    expect(parseDuration('4500')).toEqual({ ok: true, value: 4500 });
  });

  it('rejects other shapes, minutes or seconds of 60+, and zero', () => {
    expect(parseDuration('').ok).toBe(false);
    expect(parseDuration('1:2:3:4').ok).toBe(false);
    expect(parseDuration('1.5').ok).toBe(false);
    expect(parseDuration('abc').ok).toBe(false);
    expect(parseDuration('00:60:00')).toEqual({ ok: false, error: { message: 'Minutes must be below 60 in hh:mm:ss' } });
    expect(parseDuration('00:10:60')).toEqual({ ok: false, error: { message: 'Seconds must be below 60' } });
    expect(parseDuration('1:75')).toEqual({ ok: false, error: { message: 'Seconds must be below 60' } });
    expect(parseDuration('00:00:00')).toEqual({ ok: false, error: { message: 'The duration must be above 0' } });
  });
});

describe('parseAmount', () => {
  it('reads non-negative decimals, with a decimal comma', () => {
    expect(parseAmount('8000')).toBe(8000);
    expect(parseAmount(' 60.96 ')).toBe(60.96);
    expect(parseAmount('60,96')).toBe(60.96);
    expect(parseAmount('0')).toBe(0);
  });

  it('rejects anything else', () => {
    for (const s of ['', '-1', 'abc', '1e3', '8 000', '1,000.5']) expect(parseAmount(s), s).toBeNull();
  });
});

describe('formatting', () => {
  it('formatDuration pads to hh:mm:ss', () => {
    expect(formatDuration(60)).toBe('00:01:00');
    expect(formatDuration(5415)).toBe('01:30:15');
    expect(formatDuration(360000)).toBe('100:00:00');
  });

  it('formatRange shows Mbps with an en dash', () => {
    expect(formatRange({ minKbps: 8000, maxKbps: 10000 })).toBe('8–10 Mbps');
    expect(formatRange({ minKbps: 2500, maxKbps: 3300 })).toBe('2.5–3.3 Mbps');
    expect(formatRange({ minKbps: 31800, maxKbps: 40800 })).toBe('31.8–40.8 Mbps');
  });

  it('describeRecommendation gives kbps and the size per minute with 128 kbps audio', () => {
    expect(describeRecommendation({ minKbps: 8000, maxKbps: 10000 })).toBe(
      '8000–10000 kbps · about 61–76 MB per minute with 128 kbps audio',
    );
  });

  it('describeFileSize is the status line for bitrate → size', () => {
    expect(describeFileSize(8000, 60, 128)).toBe('8000 kbps video + 128 kbps audio for 00:01:00 = 60.96 MB');
  });

  it('describeBitrateForSize is the status line for size → bitrate', () => {
    expect(describeBitrateForSize(500, 600, 128)).toBe(
      '500 MB in 00:10:00 with 128 kbps audio = 6538 kbps video (6.5 Mbps)',
    );
    expect(describeBitrateForSize(1, 600, 128)).toBe(
      'No room for video: 128 kbps audio alone takes 9.6 MB in 00:10:00',
    );
  });
});
