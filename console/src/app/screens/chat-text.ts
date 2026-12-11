// Claude's markdown, shown without putting any HTML on the page. Each kind of answer part gets its
// own look so the eye finds it: the answer line first, then tables, steps, callouts, links, code.

export type Seg =
  | { t: 'text' | 'code' | 'bold' | 'em'; v: string }
  | { t: 'link'; v: string; href: string; src: string; internal: boolean };
export type Callout = 'note' | 'tip' | 'important' | 'warning' | 'caution' | 'quote';
export type Block =
  | { t: 'h'; v: string; level: number }
  | { t: 'p'; v: string }
  | { t: 'ul' | 'ol'; items: string[]; checks: (boolean | null)[] }
  | { t: 'pre'; v: string; lang: string }
  | { t: 'table'; head: string[]; rows: string[][]; num: boolean[] }
  | { t: 'quote'; kind: Callout; body: Block[] }
  | { t: 'hr' };

/** Where a link goes, said in one word, so a Figma link reads as Figma before you read the URL. */
function sourceOf(href: string): string {
  if (href.startsWith('#')) return 'Loom';
  let host = '';
  try { host = new URL(href).hostname.replace(/^www\./, ''); } catch { return ''; }
  if (/figma\.com$/.test(host)) return 'Figma';
  if (/confluence/.test(host) || /\/wiki\//.test(href)) return 'Confluence';
  if (/atlassian\.net$|jira/.test(host)) return 'Jira';
  if (/github/.test(host)) return 'GitHub';
  if (/^(localhost|127\.0\.0\.1)$/.test(host)) return 'Prototype';
  return host;
}
/** A bare URL, shortened to something a person can read. */
function shortUrl(href: string): string {
  try {
    const u = new URL(href);
    const path = decodeURIComponent(u.pathname).replace(/\/$/, '');
    const p = path.length > 28 ? `${path.slice(0, 27)}…` : path;
    return `${u.hostname.replace(/^www\./, '')}${p}`;
  } catch { return href; }
}
const link = (label: string, href: string): Seg => ({ t: 'link', v: label, href, src: sourceOf(href), internal: href.startsWith('#') });

/**
 * A page of the prototype, like /fnol/search or /claims/CLM-2024-001/overview: never a file path, a
 * system folder or a route pattern with :id. Such a page opens in Loom's Preview (#/open/...).
 */
export function pagePath(v: string): string | null {
  const p = v.trim();
  if (!/^\/[A-Za-z][\w-]*(\/[\w.~-]+)*\/?(\?[^\s]*)?$/.test(p)) return null;
  if (/:/.test(p) || /\.(ts|js|mjs|cjs|json|md|html|scss|css|png|svg|sh|txt|yml|yaml)(\?|$)/i.test(p)) return null;
  if (/^\/(Users|tmp|var|private|etc|opt|usr|bin|src|node_modules|docs|scripts|public|tools|console|electron|dist)(\/|$)/.test(p)) return null;
  return p;
}
const pageLink = (label: string, path: string): Seg => ({ t: 'link', v: label, href: `#/open/${encodeURIComponent(path)}`, src: 'Prototype', internal: true });

const INLINE = new RegExp([
  '`([^`]+)`', // 1 code
  '\\*\\*([^*]+)\\*\\*', // 2 bold
  '\\[([^\\]]+)\\]\\(((?:https?:\\/\\/|#|\\/)[^)\\s]*)\\)', // 3 label, 4 href (a /page of the prototype too)
  '(https?:\\/\\/[^\\s<>()]+[^\\s<>().,;:!?\'"])', // 5 bare url
  '(?<![*\\w])\\*(?![\\s*])([^*\\n]+?)(?<!\\s)\\*(?![*\\w])', // 6 italic
].join('|'), 'g');

/** `code`, **bold**, *italic*, [links](url) and bare URLs inside one line. */
export function segments(text: string): Seg[] {
  const out: Seg[] = [];
  let at = 0;
  INLINE.lastIndex = 0;
  for (let m = INLINE.exec(text); m; m = INLINE.exec(text)) {
    if (m.index > at) out.push({ t: 'text', v: text.slice(at, m.index) });
    if (m[1] !== undefined) { const pg = pagePath(m[1]); out.push(pg ? pageLink(pg, pg) : { t: 'code', v: m[1] }); }
    else if (m[2] !== undefined) out.push({ t: 'bold', v: m[2].replace(/`/g, '') });
    else if (m[3] !== undefined) out.push(m[4].startsWith('/') ? (pagePath(m[4]) ? pageLink(m[3].replace(/[`*]/g, ''), m[4]) : { t: 'text', v: m[3] }) : link(m[3].replace(/[`*]/g, ''), m[4]));
    else if (m[5] !== undefined) out.push(link(shortUrl(m[5]), m[5]));
    else out.push({ t: 'em', v: m[6] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ t: 'text', v: text.slice(at) });
  return out;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const RULE_ROW = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const ALERT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i;
/** Cells of one table row; a pipe inside `code` or written as \| is not a border. */
function cells(line: string): string[] {
  const s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const out: string[] = [];
  let cur = '';
  let tick = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (c === '`') tick = !tick;
    if (c === '|' && !tick) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}
/** Money, counts, percents, sizes, times: right-aligned so the digits line up. */
const NUMERIC = /^[~≈<>+-]?\s*[$€฿]?\s*[\d.,]+\s*(%|k|m|ms|s|px|x|×|tokens?|min)?$/i;

/** Paragraphs, headings, lists, task lists, tables, callouts, code blocks and rules. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let para: string[] = [];
  const flush = () => { if (para.length) { out.push({ t: 'p', v: para.join('\n') }); para = []; } };
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    const fence = /^\s*```\s*([\w+-]*)/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (n++; n < lines.length && !/^\s*```/.test(lines[n]); n++) body.push(lines[n]);
      out.push({ t: 'pre', v: body.join('\n'), lang: fence[1] ?? '' });
      continue;
    }
    // A table: a row of cells with a rule row under it.
    if (line.includes('|') && n + 1 < lines.length && RULE_ROW.test(lines[n + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      for (n += 2; n < lines.length && lines[n].includes('|') && lines[n].trim(); n++) rows.push(cells(lines[n]));
      n--;
      const num = head.map((_, c) => rows.length > 0 && rows.every((r) => !r[c] || NUMERIC.test(r[c].replace(/[*`]/g, '').trim())));
      out.push({ t: 'table', head, rows, num });
      continue;
    }
    // A quote, or a callout: > [!WARNING] then its lines.
    if (/^\s*>/.test(line)) {
      flush();
      const body: string[] = [];
      for (; n < lines.length && /^\s*>/.test(lines[n]); n++) body.push(lines[n].replace(/^\s*>\s?/, ''));
      n--;
      const a = ALERT.exec(body[0] ?? '');
      out.push({ t: 'quote', kind: a ? (a[1].toLowerCase() as Callout) : 'quote', body: blocks((a ? body.slice(1) : body).join('\n')) });
      continue;
    }
    const h = /^\s*(#{1,6})\s+(.*)$/.exec(line);
    if (h) { flush(); out.push({ t: 'h', v: h[2].replace(/\*\*/g, ''), level: h[1].length }); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push({ t: 'hr' }); continue; }
    const b = BULLET.exec(line) ?? NUMBER.exec(line);
    if (b) {
      flush();
      const kind = BULLET.test(line) ? 'ul' : 'ol';
      const task = /^\[( |x|X)\]\s+(.*)$/.exec(b[1]);
      const item = task ? task[2] : b[1];
      const check = task ? task[1].toLowerCase() === 'x' : null;
      const prev = out[out.length - 1];
      if (prev && prev.t === kind) { prev.items.push(item); prev.checks.push(check); }
      else out.push({ t: kind, items: [item], checks: [check] });
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    // A line under a list item that is indented belongs to it.
    const prev = out[out.length - 1];
    if (!para.length && prev && (prev.t === 'ul' || prev.t === 'ol') && /^\s{2,}\S/.test(line)) { prev.items[prev.items.length - 1] += ` ${line.trim()}`; continue; }
    para.push(line);
  }
  flush();
  return out;
}

/** The answer line: a short first paragraph in front of more, shown larger so it is read first. */
export function isLead(list: Block[], i: number): boolean {
  const b = list[i];
  return i === 0 && list.length > 1 && b.t === 'p' && b.v.length <= 240 && !b.v.includes('\n');
}

/** The same text with the marks taken off, for while it is still being written. */
export function plain(text: string): string { return inkText(text); }

/** One streamed piece with its marks taken off. Stars and backticks only ever mark. */
export function inkText(piece: string): string {
  return piece.replace(/[*`]/g, '').replace(/(^|\n)\s*#{1,6}\s+/g, '$1');
}

/** Text still being written: a mark that is opened but not closed yet is held back. */
export function settle(text: string): string {
  let t = text;
  if ((t.match(/\*\*/g) ?? []).length % 2) t = t.replace(/\*\*(?![\s\S]*\*\*)/, '');
  if ((t.match(/```/g) ?? []).length % 2) t += '\n```';
  else if ((t.replace(/```/g, '').match(/`/g) ?? []).length % 2) t = t.replace(/`(?![\s\S]*`)/, '');
  // A link whose (url) has not fully arrived shows as its words for now.
  t = t.replace(/\[([^\]\n]*)(\]\([^)\s]*)?$/, '$1');
  return t;
}

/** Words with the space after them, so each can glow in on its own. */
export function words(text: string): string[] { return text.match(/\S+\s*|\s+/g) ?? []; }
