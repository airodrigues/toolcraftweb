/**
 * Tiny Markdown subset for internal catalog copy (no dependency):
 * paragraphs (blank-line separated), `- ` lists, **bold**, `code` and
 * [text](/internal/path/). Everything else is HTML-escaped. Links to anything
 * other than a site-relative path are rendered as plain text.
 */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

function inline(src: string): string {
  // Split out code spans first so their content is never formatted.
  return src
    .split(/(`[^`]+`)/)
    .map((part, i) => {
      if (i % 2 === 1) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      let out = escapeHtml(part);
      out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text: string, href: string) =>
        // Site-relative only: "//host" and "/\host" are protocol-relative in browsers.
        /^\/(?![/\\])[^"<>\\]*$/.test(href) ? `<a href="${href}">${text}</a>` : text,
      );
      return out;
    })
    .join('');
}

export function renderMarkdown(md: string): string {
  const html: string[] = [];
  let para: string[] = [];
  let list: string[] = [];

  const flushPara = () => {
    if (para.length) html.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list.length) html.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`);
    list = [];
  };

  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
    } else if (line.startsWith('- ')) {
      flushPara();
      list.push(line.slice(2).trim());
    } else if (list.length && /^\s/.test(raw)) {
      // Indented continuation of the previous list item.
      list[list.length - 1] += ' ' + line;
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return html.join('');
}
