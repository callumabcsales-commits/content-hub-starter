import type { ReactNode } from 'react';

/**
 * A small markdown reader for the playbook and the reports: headings, lists, quotes, paragraphs,
 * **bold**, *italic*, `code` and [links](url). Enough for files Claude writes; no HTML is ever injected.
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('**')) out.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k}>{t.slice(1, -1)}</code>);
    else if (t.startsWith('[')) {
      const [, label, href] = t.match(/\[([^\]]+)\]\(([^)]+)\)/) ?? [];
      out.push(/^https?:\/\//.test(href ?? '') ? <a key={k} href={href} target="_blank" rel="noreferrer">{label}</a> : label);
    } else out.push(<em key={k}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, ''); // front matter is for scripts
  const blocks: ReactNode[] = [];
  const lines = body.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const k = `b${i}`;
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const Tag = (`h${Math.min(level + 1, 5)}`) as 'h2';
      blocks.push(<Tag key={k} className="md-h" data-level={level}>{inline(h[2], k)}</Tag>);
      i++;
    } else if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={k} className="md-list">{items.map((t, n) => <li key={n}>{inline(t, `${k}-${n}`)}</li>)}</List>);
    } else if (line.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) q.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(<blockquote key={k} className="md-quote">{inline(q.join(' '), k)}</blockquote>);
    } else if (line.trim() === '' || /^(-{3,}|\|)/.test(line.trim())) {
      i++;
    } else {
      const p: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#|>|\s*([-*]|\d+\.)\s)/.test(lines[i])) p.push(lines[i++]);
      blocks.push(<p key={k}>{inline(p.join(' '), k)}</p>);
    }
  }
  return <div className="md">{blocks}</div>;
}
