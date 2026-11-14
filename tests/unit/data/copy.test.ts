// Copy-accuracy checks for claims the final review found overstated.
import { describe, expect, it } from 'vitest';
import { clusters } from '../../../src/data/clusters';
import svgToPdf from '../../../src/data/tools/svg-to-pdf';

describe('copy accuracy', () => {
  it('svg to pdf: gradient fills are vector, gradient and pattern strokes are drawn solid', () => {
    const details = svgToPdf.content.details;
    expect(details).not.toMatch(/shapes, paths, gradients and text/);
    expect(details).toMatch(/gradient and pattern fills/);
    const unsupported = details.slice(details.indexOf('**What is not supported.**'));
    expect(unsupported).toMatch(/gradient and pattern strokes are drawn solid/i);
  });

  it('the CSS hub does not claim nothing is sent (the analytics beacon reports the page address)', () => {
    const css = clusters.find((c) => c.id === 'css-design-tools')!;
    expect(css.intro).not.toMatch(/nothing sent anywhere/i);
    expect(css.intro).toMatch(/\/privacy\//);
  });
});
