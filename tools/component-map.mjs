// Builds console/src/app/component-map.ts: for every Angular component in the prototype repo,
// its tag (selector) and the files that draw it. Point uses it to turn "the thing I clicked" into
// "this file". Run again when components are added or moved:
//   node tools/component-map.mjs [prototype repo path]
// Reads only. Paths in the output are relative to the prototype repo root.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const repo = process.argv[2] || process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const src = path.join(repo, 'src', 'app');
const out = new URL('../console/src/app/component-map.ts', import.meta.url).pathname;

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts')) yield p;
  }
}

const map = {};
let files = 0;
for await (const file of walk(src)) {
  const text = await readFile(file, 'utf8');
  if (!text.includes('@Component')) continue;
  files++;
  const sel = text.match(/selector:\s*['"`]([^'"`]+)['"`]/);
  if (!sel) continue;
  const rel = (p) => path.relative(repo, path.resolve(path.dirname(file), p));
  const tpl = text.match(/templateUrl:\s*['"`]([^'"`]+)['"`]/);
  const sty = text.match(/styleUrls?:\s*\[?\s*['"`]([^'"`]+)['"`]/);
  const cls = text.match(/export class (\w+)/);
  // A selector can list several (a, b) or be an attribute ([x]); keep element tags only.
  for (const s of sel[1].split(',').map((x) => x.trim()).filter((x) => /^[a-z][\w-]*-[\w-]*$/.test(x))) {
    map[s] = {
      cls: cls?.[1] ?? null,
      ts: path.relative(repo, file),
      html: tpl ? rel(tpl[1]) : null,
      scss: sty ? rel(sty[1]) : null,
    };
  }
}
const sorted = Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
const body = JSON.stringify(sorted, null, 1);
await writeFile(out, `// Made by tools/component-map.mjs on ${new Date().toISOString()} from ${path.basename(repo)}. Do not edit by hand.\n` +
  `export interface ComponentFiles { cls: string | null; ts: string; html: string | null; scss: string | null }\n` +
  `export const COMPONENTS: Record<string, ComponentFiles> = ${body};\n`);
console.log(`OK ${Object.keys(sorted).length} tags from ${files} component files -> ${path.relative(process.cwd(), out)}`);
