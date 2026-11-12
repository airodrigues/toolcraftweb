import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../src/lib/markdown';

describe('renderMarkdown', () => {
  it('renders bold and escapes raw HTML', () => {
    expect(renderMarkdown('a **b** <script>')).toBe('<p>a <strong>b</strong> &lt;script&gt;</p>');
  });

  it('renders inline code with its content escaped', () => {
    expect(renderMarkdown('use `<svg>` & `a*b`')).toBe('<p>use <code>&lt;svg&gt;</code> &amp; <code>a*b</code></p>');
  });

  it('renders internal links', () => {
    expect(renderMarkdown('see [the hub](/x/)')).toBe('<p>see <a href="/x/">the hub</a></p>');
  });

  it('does not turn external or script URLs into links', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('<a');
    expect(renderMarkdown('[x](https://evil.example/)')).not.toContain('<a');
  });

  it('does not link protocol-relative paths, including the backslash form browsers accept', () => {
    expect(renderMarkdown('[x](//evil.example/)')).not.toContain('<a');
    expect(renderMarkdown('[x](/\\evil.example/)')).not.toContain('<a');
    expect(renderMarkdown('[x](/a\\b/)')).not.toContain('<a');
  });

  it('renders lists', () => {
    expect(renderMarkdown('- one\n- **two**')).toBe('<ul><li>one</li><li><strong>two</strong></li></ul>');
  });

  it('joins an indented continuation line onto the previous list item', () => {
    expect(renderMarkdown('- one\n  more\n- two')).toBe('<ul><li>one more</li><li>two</li></ul>');
  });

  it('splits paragraphs on blank lines and joins soft-wrapped lines', () => {
    expect(renderMarkdown('first\nline\n\nsecond')).toBe('<p>first line</p><p>second</p>');
  });

  it('handles a paragraph followed directly by a list', () => {
    expect(renderMarkdown('Intro:\n- a\n- b\n\nOutro')).toBe('<p>Intro:</p><ul><li>a</li><li>b</li></ul><p>Outro</p>');
  });

  it('escapes quotes and handles CRLF and empty input', () => {
    expect(renderMarkdown('"q" \'s\'\r\n\r\nx')).toBe('<p>&quot;q&quot; &#39;s&#39;</p><p>x</p>');
    expect(renderMarkdown('')).toBe('');
  });
});
