/**
 * Each text tool page shows an Example (input → output). It must be what the
 * engine actually produces, so a behaviour change cannot leave stale copy.
 */
import { describe, expect, it } from 'vitest';
import { removeExtraSpaces } from '../../../../src/engines/text/extra-spaces';
import { removeLineBreaks } from '../../../../src/engines/text/line-breaks';
import { slugifyLines } from '../../../../src/engines/text/slugify';
import { formatUuid } from '../../../../src/engines/text/uuid';
import lineBreaks from '../../../../src/data/tools/remove-line-breaks-online';
import extraSpaces from '../../../../src/data/tools/remove-extra-spaces-from-text';
import slugifyTool from '../../../../src/data/tools/slugify-text-online';
import uuidTool from '../../../../src/data/tools/uuid-v4-generator';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('tool page examples match the engines', () => {
  it('remove-line-breaks-online (keep paragraphs)', () => {
    const ex = lineBreaks.content.example!;
    expect(removeLineBreaks(ex.input, 'keep-paragraphs')).toBe(ex.output);
  });

  it('remove-extra-spaces-from-text (all options)', () => {
    const ex = extraSpaces.content.example!;
    const all = {
      normalizeSpaces: true,
      collapseSpaces: true,
      tabsToSpace: true,
      trimLines: true,
      removeEmptyLines: true,
    };
    expect(removeExtraSpaces(ex.input, all)).toBe(ex.output);
  });

  it('slugify-text-online (one per line)', () => {
    const ex = slugifyTool.content.example!;
    expect(slugifyLines(ex.input)).toBe(ex.output);
  });

  it('uuid-v4-generator example and format table', () => {
    const ex = uuidTool.content.example!;
    const ids = ex.output.split('\n');
    expect(ids).toHaveLength(Number(ex.input));
    for (const id of ids) expect(id).toMatch(V4);

    const rows = uuidTool.content.table!.rows;
    const base = rows[0]![1]!;
    expect(base).toMatch(V4);
    expect(rows.map((r) => r[1])).toEqual([
      formatUuid(base, { uppercase: false, hyphens: true, braces: false }),
      formatUuid(base, { uppercase: true, hyphens: true, braces: false }),
      formatUuid(base, { uppercase: false, hyphens: false, braces: false }),
      formatUuid(base, { uppercase: true, hyphens: true, braces: true }),
    ]);
  });
});
