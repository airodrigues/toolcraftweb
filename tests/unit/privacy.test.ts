import { describe, expect, it } from 'vitest';
import { ENGINE_IDS } from '../../src/data/schema';
import { privacyNote } from '../../src/lib/privacy';

describe('privacyNote', () => {
  it('has a note for every engine', () => {
    for (const engine of ENGINE_IDS) expect(privacyNote(engine).length, engine).toBeGreaterThan(40);
  });

  it('never promises "no limits" (several tools have limits)', () => {
    for (const engine of ENGINE_IDS) expect(privacyNote(engine), engine).not.toMatch(/no limit|unlimited/i);
  });

  it('matches what each kind of tool handles', () => {
    // Text tools take no files; the UUID generator takes no input at all.
    for (const engine of ['line-breaks', 'extra-spaces', 'slugify', 'uuid'] as const) {
      expect(privacyNote(engine), engine).not.toMatch(/\bdrop|\bfiles?\b|watermark/i);
    }
    expect(privacyNote('uuid')).not.toMatch(/paste|type/i);
    expect(privacyNote('uuid')).toMatch(/secure random/);
    for (const engine of ['json-to-csv', 'csv-to-json', 'yaml-to-json'] as const) {
      expect(privacyNote(engine)).toMatch(/paste or drop/);
    }
    expect(privacyNote('svg-to-png')).toMatch(/files/);
  });
});
