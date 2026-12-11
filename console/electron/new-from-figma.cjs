// A new prototype from a Figma link (2026-12-11, the designer: "from a GitHub or a Figma URL, Loom has to
// be able to build it"). Loom makes the folder and the project file; a Claude room then builds the
// screens from the file (the brief is in the window, src/app/new-figma.ts). Nothing is sent anywhere.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

/** File key and a readable name from any Figma link (design, file, proto, with or without a node). */
function parse(url) {
  const m = String(url).match(/figma\.com\/(?:design|file|proto|make)\/([A-Za-z0-9]{10,})(?:\/([^?#\s]+))?(?:\?[^#\s]*node-id=([0-9]+-[0-9]+))?/);
  if (!m) return null;
  const name = decodeURIComponent((m[2] ?? 'Figma prototype').replace(/-/g, ' ')).trim().slice(0, 60) || 'Figma prototype';
  return { key: m[1], name, node: m[3] ? m[3].replace('-', ':') : '', url: String(url).trim() };
}

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'figma-prototype';

/** Where Loom's own prototype starter lives, when Loom runs from its folder (not in the packed app). */
function starter() {
  const p = path.join(__dirname, '..', '..', 'templates', 'prototype');
  return fs.existsSync(path.join(p, 'package.json')) ? p : '';
}

function create(url, parent) {
  const f = parse(url);
  if (!f) return { ok: false, why: 'That is not a Figma file link. Copy it from Figma: Share > Copy link.' };
  const base = parent || path.join(os.homedir(), 'Downloads');
  let dest = path.join(base, slug(f.name));
  for (let i = 2; fs.existsSync(dest); i++) dest = path.join(base, `${slug(f.name)}-${i}`);
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'README.md'), `# ${f.name}\n\nA prototype built from the Figma file [${f.name}](${f.url}) with Loom.\n`);
  fs.writeFileSync(path.join(dest, 'loom.project.json'), JSON.stringify({ version: 1, name: f.name, figma: { kit: f.key, kitName: f.name }, source: { figma: f.url, node: f.node } }, null, 2) + '\n');
  fs.writeFileSync(path.join(dest, '.gitignore'), 'node_modules/\ndist/\n.angular/\n/.scan\n');
  execFileSync('git', ['init', '-q'], { cwd: dest });
  execFileSync('git', ['add', '-A'], { cwd: dest });
  try { execFileSync('git', ['commit', '-q', '-m', `Start: ${f.name} from Figma`], { cwd: dest }); } catch { /* no git identity yet: the room commits later */ }
  return { ok: true, dest, ...f, starter: starter() };
}

module.exports = { create, parse };
