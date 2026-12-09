#!/usr/bin/env node
/**
 * audit-template-clean.mjs - the template (and any knowledge pack) carries no project data.
 *
 * A blank starter must never ship a team's tickets, people or links. This scans every text file
 * under a folder (default: this project) and fails on:
 *   - ticket keys written like Jira keys of a real project (PROJ-123 shapes listed in KEY_PATTERNS)
 *   - record ids of a real project's mock data (CLM-2024-001 shapes)
 *   - e-mail addresses (example.com, example.org and noreply@ are allowed)
 *   - links to one Jira issue or one Confluence page, Atlassian page ids
 *   - Figma file keys other than the shared Allianz libraries in ALLOWED_FIGMA
 *   - tokens and keys (GitHub, Supabase, Slack, AWS shapes)
 *   - people's names: two or three Title Case words whose hash is in lib/name-hashes.json
 *     (collected from a real project's mock and Jira data; hashes only, no names in this repo)
 *
 * Runs only while project.config.json says "template": true (the starter itself). `npm run setup`
 * turns that off, because a real project is supposed to have tickets and links.
 *
 *   node scripts/audit-template-clean.mjs [folder ...]   # e.g. ../../knowledge
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { ROOT } from './lib/project.mjs';

const cfgFile = join(ROOT, 'project.config.json');
const cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {};
const explicit = process.argv.slice(2);
if (!cfg.template && !explicit.length) {
  console.log('audit:template-clean skipped (this is a project, not the template)');
  process.exit(0);
}

const KEY_PATTERNS = [/\bBMPCC-\d+/i, /\bCHAMP-[A-Z]*-?\d+/];
const ID_PATTERNS = [/\b(CLM|SK)-20\d\d-\d{3}\b/];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}/g;
const EMAIL_OK = /@example\.(com|org)$|^noreply@|^no-reply@/i;
// Company-wide design-system pages (A1 Get started, A1 Migration) are shared references, not project data.
const ALLOWED_PAGES = new Set(['3008212195', '2932838309']);
const LINKS = [/\bConfluence (?:page )?\d{6,}/i, /\bpage(?:Id)? ?\d{9,}/, /atlassian\.net\/browse\/[A-Z]+-\d+/, /\/browse\/[A-Z][A-Z0-9]+-\d+/, /[?&]pageId=\d{5,}/, /\/wiki\/spaces\/[^/\s]+\/pages\/\d{5,}/, /\/display\/[A-Z0-9]+\/\S+/];
const TOKENS = [/\bghp_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bsb_publishable_[A-Za-z0-9_-]{10,}/, /\bxox[bpa]-[A-Za-z0-9-]{10,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bsupabase\.co\b/];
// Shared Allianz Figma libraries (NDBX Web, NDBX Icons, A1 Components, A1 screen collection).
const ALLOWED_FIGMA = new Set(['9y6ELcWWB89H6SZct3UbKN', 'tpV5MXk9BqKoWnPvKHH6Ny', 'lp7p5wPxcwF1IvsbLlSkW1', 'KxE2vwYKWNqsGmaBteziAU']);
// A bare 22-character key with upper case, lower case and at least 3 digits (a Figma file key shape;
// camelCase identifiers rarely have 3 digits).
const BARE_KEY = /\b(?=[A-Za-z0-9]*[A-Z])(?=[A-Za-z0-9]*[a-z])(?=(?:[A-Za-z]*\d){3})[A-Za-z0-9]{22}\b/g;
const FIGMA_KEY = [/figma\.com\/(?:design|file|board|proto)\/([A-Za-z0-9]{20,26})/g, /"fileKey"\s*:\s*"([A-Za-z0-9]{20,26})"/g, /fileKey[`'"\s:=]+([A-Za-z0-9]{22})\b/g];
const NAME_HASHES = new Set(JSON.parse(readFileSync(join(ROOT, 'scripts/lib/name-hashes.json'), 'utf8')).hashes);
const hash = (s) => createHash('sha256').update(s.toLowerCase()).digest('hex').slice(0, 16);

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.angular', 'coverage', '.theme-snapshots', 'review']);
const TEXT = new Set(['.ts', '.js', '.mjs', '.cjs', '.json', '.md', '.html', '.scss', '.css', '.yml', '.yaml', '.txt', '.sh', '']);
const SELF = new Set(['scripts/audit-template-clean.mjs', 'scripts/lib/name-hashes.json']);

const roots = explicit.length ? explicit.map((p) => resolve(p)) : [ROOT];
const findings = [];
function scan(file, base) {
  const rel = relative(base, file);
  if (SELF.has(relative(ROOT, file))) return;
  const text = readFileSync(file, 'utf8');
  text.split('\n').forEach((line, i) => {
    const at = `${rel}:${i + 1}`;
    for (const re of [...KEY_PATTERNS, ...ID_PATTERNS]) if (re.test(line)) findings.push(`${at} project key or id: ${line.match(re)[0]}`);
    for (const m of line.matchAll(EMAIL)) if (!EMAIL_OK.test(m[0]) && !/^[\w.-]+@\d/.test(m[0])) findings.push(`${at} e-mail address`);
    for (const re of LINKS) { const m = line.match(re); if (m && ![...ALLOWED_PAGES].some((id) => m[0].includes(id))) findings.push(`${at} link to one issue or page: ${m[0]}`); }
    for (const re of TOKENS) if (re.test(line)) findings.push(`${at} token or key shape`);
    const keys = new Set();
    for (const re of FIGMA_KEY) for (const m of line.matchAll(re)) keys.add(m[1]);
    for (const m of line.matchAll(BARE_KEY)) keys.add(m[0]);
    for (const k of keys) if (!ALLOWED_FIGMA.has(k)) findings.push(`${at} Figma file key ${k} is not a shared library`);
    const words = line.match(/[A-Za-zÄÖÜäöüß'-]+/g) ?? [];
    for (let n = 2; n <= 3; n++) for (let w = 0; w + n <= words.length; w++) {
      const phrase = words.slice(w, w + n).join(' ');
      if (/^[A-ZÄÖÜ]/.test(phrase) && NAME_HASHES.has(hash(phrase))) findings.push(`${at} a name from project data ("${phrase.slice(0, 1)}..."), use a role or a neutral label`);
    }
    if (NAME_HASHES.has(hash(line.trim())) && line.trim().length > 3) findings.push(`${at} a name from project data`);
  });
}
function walk(dir, base) {
  for (const n of readdirSync(dir)) {
    if (SKIP_DIRS.has(n)) continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, base);
    else if (TEXT.has(extname(n)) && st.size < 2_000_000) scan(p, base);
  }
}
for (const r of roots) walk(r, r);

if (findings.length) {
  findings.slice(0, 80).forEach((f) => console.log('FAIL ' + f));
  if (findings.length > 80) console.log(`... and ${findings.length - 80} more`);
  console.log(`\naudit:template-clean: ${findings.length} finding(s). The template must carry no project data.`);
  process.exit(1);
}
console.log(`audit:template-clean pass (${roots.map((r) => relative(process.cwd(), r) || '.').join(', ')})`);
