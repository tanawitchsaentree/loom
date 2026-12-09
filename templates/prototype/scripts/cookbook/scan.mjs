#!/usr/bin/env node
// Counts how many different ways each UI pattern is written in a set of Angular frontends.
// It is the before/after meter of the cookbook: a recipe is working when
// its number goes down.
//
//   node scripts/cookbook/scan.mjs <name>=<dir> [<name>=<dir> ...] [--json out.json] [--detail]
//
// Every <dir> is walked for .html / .ts / .scss (spec, stories, e2e, mocks and node_modules
// skipped). Output: one block per pattern, total and per repo, with the distinct variants.
// Company code: write --json output outside this repo; only aggregate counts go in docs.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const detail = args.includes('--detail');
const roots = args.filter((a) => a.includes('=') && !a.startsWith('--')).map((a) => { const [n, d] = a.split('='); return { n, d }; });
if (!roots.length) { console.error('usage: scan.mjs <name>=<dir> ... [--json out.json] [--detail]'); process.exit(1); }

const SKIP = /node_modules|\.spec\.|\.stories\.|\/e2e\/|\/testing\/|\/mocks?\/|\.mock\.|\/dist\/|\/coverage\//;
function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (SKIP.test(p + '/')) continue;
    const s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (/\.(html|ts|scss)$/.test(e) && !SKIP.test(p)) out.push(p);
  }
  return out;
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const sortTokens = (s) => norm(s).split(' ').filter(Boolean).sort().join(' ') || '(default)';
const textOf = (s) => norm(s.replace(/<[^>]+>/g, ' ').replace(/\{\{[^}]*\}\}/g, '{x}'));

// Each probe: which file types, and a function returning the variant strings it finds.
const PROBES = {
  'button: nxButton value': ['html', (t) => [...t.matchAll(/nxButton="([^"]*)"/g)].map((m) => sortTokens(m[1]))],
  'button: plain button': ['html', (t) => [...t.matchAll(/nxPlainButton(?:="([^"]*)")?/g)].map((m) => sortTokens(m[1] || ''))],
  'button: label': ['html', (t) => [...t.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => textOf(m[1])).filter((s) => s && s.length < 40 && !s.includes('{x}'))],
  'heading: raw h1-h6': ['html', (t) => [...t.matchAll(/<(h[1-6])[\s>]/g)].map((m) => m[1])],
  'heading: nxHeadline size': ['html', (t) => [...t.matchAll(/nxHeadline="([^"]*)"/g)].map((m) => m[1] || '(none)')],
  'overlay: dialog open': ['ts', (t) => [...t.matchAll(/\.open(?:Dialog)?\s*\(\s*([A-Z]\w+)/g)].filter((m) => /Dialog|Modal|Component/.test(m[1])).map((m) => m[1])],
  'overlay: dialog/modal component': ['ts', (t, f) => (/(dialog|modal)[^/]*\.component\.ts$/i.test(f) ? [f.split('/').pop().replace('.component.ts', '')] : [])],
  'overlay: panelClass': ['ts', (t) => [...t.matchAll(/panelClass\s*:\s*\[?\s*['"]([^'"]+)['"]/g)].map((m) => m[1])],
  'overlay: modal actions labels': ['html', (t, f) => {
    if (!/(dialog|modal)/i.test(f)) return [];
    const btn = [...t.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => textOf(m[1])).filter((s) => s && s.length < 40);
    return btn.length ? [btn.join(' | ')] : [];
  }],
  'feedback: toast call': ['ts', (t) => [...t.matchAll(/(?:messageToast|toast\w*|NxMessageToastService)[\w.]*\.open\s*\(\s*([`'"][^`'"]*[`'"]|[\w.]+)/gi)].map((m) => norm(m[1]))],
  'feedback: toast config': ['ts', (t) => [...t.matchAll(/context\s*:\s*['"](\w+)['"][^}]{0,80}duration\s*:\s*(\d+)|duration\s*:\s*(\d+)[^}]{0,80}context\s*:\s*['"](\w+)['"]/g)].map((m) => `${m[1] || m[4]} ${m[2] || m[3]}ms`)],
  'feedback: toast copy (constants)': ['ts', (t) => [...t.matchAll(/(\w*TOAST\w*)\s*[:=]\s*[`'"]([^`'"]{3,120})[`'"]/g)].map((m) => norm(m[2]))],
  'feedback: nx-message context': ['html', (t) => [...t.matchAll(/<nx-message[^>]*?context="([^"]*)"/g)].map((m) => m[1])],
  'feedback: inline notification': ['html', (t) => [...t.matchAll(/<(nx-notification|nx-message-banner|nx-message)\b/g)].map((m) => m[1])],
  'state: empty copy': ['html', (t) => [...t.matchAll(/>([^<>{}]*\b(?:[Nn]o |[Nn]othing |not available|[Ee]mpty)[^<>{}]*)</g)].map((m) => norm(m[1])).filter((s) => s.length > 3 && s.length < 90 && !/allowed|earlier|later than/.test(s))],
  'state: loading element': ['html', (t) => [...t.matchAll(/<(nx-spinner|nx-progressbar|[\w-]*skeleton[\w-]*|[\w-]*loader[\w-]*)\b/gi)].map((m) => m[1].toLowerCase().includes('skeleton') ? 'skeleton' : m[1].toLowerCase())],
  'state: loading copy': ['html', (t) => [...t.matchAll(/>([^<>{}]*\b(?:Loading|loading|Please wait)[^<>{}]*)</g)].map((m) => norm(m[1]))],
  'form: formfield appearance': ['html', (t) => [...t.matchAll(/<nx-formfield[^>]*>/g)].map((m) => (m[0].match(/appearance="([^"]*)"/) || [, '(default)'])[1])],
  'form: error copy': ['html', (t) => [...t.matchAll(/<nx-error[^>]*>([\s\S]*?)<\/nx-error>/g)].map((m) => textOf(m[1])).filter((s) => s && !s.includes('{x}') && s.length < 90)],
  'form: native control': ['html', (t) => [...t.matchAll(/<(select|textarea|input type="date")\b/g)].map((m) => m[1])],
  // empty value shown to the user: fallback literals (?? '-', || 'N/A') and literal cells (>N/A<)
  'data: empty placeholder (ts)': ['ts', (t) => [...t.matchAll(/(?:\?\?|\|\|)\s*['"`](-|—|–|N\/A|NA|n\/a|0)['"`]/g)].map((m) => m[1])],
  'data: empty placeholder (html)': ['html', (t) => [...t.matchAll(/(?:\?\?|\|\|)\s*['"](-|—|–|N\/A|NA|n\/a)['"]|>\s*(-|—|–|N\/A|NA)\s*</g)].map((m) => m[1] || m[2])],
  'data: date format': ['html', (t) => [...t.matchAll(/\|\s*date\s*(?::\s*['"]([^'"]*)['"])?/g)].map((m) => m[1] || '(default)')],
  'data: date format (ts)': ['ts', (t) => [...t.matchAll(/['"`]((?:DD|dd|YYYY|yyyy|MM)[-/. ](?:MM|DD|dd|MMM)[-/. ](?:YYYY|yyyy|YY|dd|DD)[^'"`]{0,10})['"`]/g)].map((m) => m[1])],
  'data: currency': ['html', (t) => [...t.matchAll(/\|\s*(currency|number|amount\w*|nxFormat\w*)\s*(?::\s*([^|}"]*))?/g)].map((m) => norm(m[1] + (m[2] ? ': ' + m[2] : '')))],
  'data: hardcoded currency code': ['ts', (t) => [...t.matchAll(/['"](EUR|USD|GBP|CHF|THB|SGD)['"]/g)].map((m) => m[1])],
  'data: badge type': ['html', (t) => [...t.matchAll(/<nx-badge[^>]*?type="([^"]*)"/g)].map((m) => m[1]).concat([...t.matchAll(/<nx-badge(?![^>]*type=)[^>]*>/g)].map(() => '(no type)'))],
  'data: status class': ['html', (t) => [...t.matchAll(/class="[^"]*\b((?:status|badge|chip)[-_][\w-]+)/g)].map((m) => m[1])],
  'data: table kind': ['html', (t) => [...t.matchAll(/<(table|ag-grid-angular)\b[^>]*>/g)].map((m) => (m[1] === 'table' ? (/nxTable/.test(m[0]) ? 'nxTable' + (/condensed/.test(m[0]) ? ' condensed' : '') : 'raw table') : 'ag-grid'))],
  'nav: link used as action': ['html', (t) => [...t.matchAll(/<a\b[^>]*>/g)].filter((m) => /\(click\)/.test(m[0]) && !/href|routerLink/.test(m[0])).map(() => 'a (click) without href')],
  'style: raw colour': ['scss', (t) => [...t.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g)].map((m) => (m[0].startsWith('#') ? m[0].toLowerCase() : 'rgb()'))],
  'style: token colour': ['scss', (t) => [...t.matchAll(/var\(--([\w-]+)/g)].map((m) => m[1])],
  'style: spacing px': ['scss', (t) => [...t.matchAll(/(?:padding|margin|gap)[\w-]*\s*:\s*([^;]+);/g)].flatMap((m) => [...m[1].matchAll(/(\d+)px/g)].map((x) => x[1] + 'px'))],
  'style: font-size': ['scss', (t) => [...t.matchAll(/font-size\s*:\s*([^;]+);/g)].map((m) => norm(m[1]))],
};
// Same component file name living in more than one app = a copied shared component.
const COPIES = {};
const OFF_GRID = (v) => { const n = parseInt(v, 10); return n % 4 !== 0 && n !== 1 && n !== 2; };

const result = { repos: roots.map((r) => r.n), files: {}, probes: {} };
for (const name of Object.keys(PROBES)) result.probes[name] = { total: 0, byRepo: {}, variants: {} };

for (const { n, d } of roots) {
  const files = walk(d);
  result.files[n] = { html: 0, ts: 0, scss: 0 };
  for (const f of files) {
    const ext = f.split('.').pop();
    result.files[n][ext]++;
    const text = readFileSync(f, 'utf8');
    const rel = relative(d, f);
    if (/\.component\.ts$/.test(f)) { const b = f.split('/').pop(); const app = rel.split('/').slice(0, 2).join('/'); (COPIES[b] ||= new Set()).add(n + ':' + app); }
    for (const [name, [kind, fn]] of Object.entries(PROBES)) {
      if (kind !== ext) continue;
      for (const v of fn(text, rel)) {
        const p = result.probes[name];
        p.total++;
        p.byRepo[n] = (p.byRepo[n] || 0) + 1;
        const slot = (p.variants[v] ||= { count: 0, repos: {}, files: [] });
        slot.count++;
        slot.repos[n] = (slot.repos[n] || 0) + 1;
        if (detail && slot.files.length < 5) slot.files.push(`${n}:${rel}`);
      }
    }
  }
}
const off = result.probes['style: spacing px'];
result.offGridSpacing = Object.entries(off.variants).filter(([v]) => OFF_GRID(v)).reduce((a, [, s]) => a + s.count, 0);

result.copiedComponents = Object.fromEntries(Object.entries(COPIES).filter(([, v]) => v.size > 1).map(([k, v]) => [k, [...v]]).sort((a, b) => b[1].length - a[1].length));
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(result, null, 1));
console.log('files', JSON.stringify(result.files));
for (const [name, p] of Object.entries(result.probes)) {
  const vs = Object.entries(p.variants).sort((a, b) => b[1].count - a[1].count);
  console.log(`\n## ${name}: ${p.total} uses, ${vs.length} variants  ${JSON.stringify(p.byRepo)}`);
  for (const [v, s] of vs.slice(0, detail ? 40 : 12)) console.log(`  ${String(s.count).padStart(4)}  ${v}  ${Object.keys(s.repos).join(',')}${detail && s.files.length ? '  ' + s.files.join(' ') : ''}`);
}
console.log(`\n## copied components (same file in 2+ apps): ${Object.keys(result.copiedComponents).length}`);
for (const [k, v] of Object.entries(result.copiedComponents).slice(0, detail ? 60 : 15)) console.log(`  ${String(v.length).padStart(4)}  ${k}  ${detail ? v.join(' ') : ''}`);
console.log(`\noff-grid spacing values (not a multiple of 4): ${result.offGridSpacing}`);
