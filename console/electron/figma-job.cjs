// Flow A (docs/cheap-runs.md §3): a Kit screen that mirrors a prototype page is matched by Loom itself.
// measure -> fit-run -> run in Figma -> read the frame back -> diff -> stamp -> screenshot, with no Claude
// turn at all. Only when the diff is over the baseline does a small fixer session start (figma-fixer.cjs).
// Every step is the repo's own script (claim-management scripts/figma-verify.mjs, figma-doc/fit-run.mjs,
// figma-pipeline/cli.mjs); Loom only runs them in order and carries the bodies to Figma.
const path = require('node:path');
const fs = require('node:fs/promises');
const { readFileSync, existsSync } = require('node:fs');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { figmaLink } = require('./figma-exec.cjs');

const PORT = 4321; // the port scripts/figma-verify.mjs measures on
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const readJson = (f, fb = null) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return fb; } };
const up = (url) => new Promise((resolve) => { const r = http.get(url, (res) => { res.resume(); resolve(true); }); r.on('error', () => resolve(false)); r.setTimeout(1500, () => { r.destroy(); resolve(false); }); });

/** Runs a node script in the repo; resolves with code and output, never rejects. */
function node(repo, args, { timeoutMs = 600000 } = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, args, { cwd: repo, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    let out = '', err = '';
    const t = setTimeout(() => p.kill('SIGTERM'), timeoutMs);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => { clearTimeout(t); resolve({ code, out, err }); });
    p.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out, err: String(e) }); });
  });
}

/** The screens Flow A can match: a route to measure, a frame to draw, a baseline to hold. */
function matchable(repo) {
  if (!repo) return [];
  const specs = readJson(path.join(repo, 'scripts', 'figma-doc', 'specs.json'), { screens: [] });
  const base = readJson(path.join(repo, 'scripts', 'figma-doc', 'verify-baseline.json'), {});
  const fit = existsSync(path.join(repo, 'scripts', 'figma-doc', 'fit-run.mjs'));
  return (specs.screens ?? []).filter((s) => s.route && fit && base[s.name] != null).map((s) => ({ name: s.name, route: s.route, baseline: base[s.name], frame: typeof s.frame === 'string' ? s.frame : s.frameName, page: s.page }));
}

/**
 * Is this message a Figma job Loom can run alone? Words first (no model call); null when it is not one.
 * Haiku is not needed for the screens we know: a known screen name plus a Figma word is a job.
 */
function detect(repo, text) {
  const t = String(text ?? '').toLowerCase();
  if (!/figma|kit|คิท|ฟิกม่า/.test(t)) return null;
  if (!/(match|update|redraw|draw|build|make|create|sync|fix|เหมือน|ตรง|สร้าง|อัปเดต|อัพเดต|วาด|แก้|ขึ้น)/.test(t)) return null;
  const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  for (const s of matchable(repo)) {
    const w = words(s.name);
    if (w.length && w.every((x) => t.includes(x))) return s;
  }
  return null;
}

class FigmaJob {
  /** @param {{ repo: () => string, exec: import('./figma-exec.cjs').FigmaExec, shotsDir: string }} o */
  constructor({ repo, exec, shotsDir }) {
    this.repo = repo;
    this.exec = exec;
    this.shotsDir = shotsDir;
    this.server = null; // the prototype Loom started, kept warm between jobs
  }

  async ensureServer(step) {
    const base = `http://127.0.0.1:${PORT}`;
    if (await up(base)) return step('server', 'The prototype is running', 'done');
    step('server', 'Starting the prototype (first time takes about a minute)', 'running');
    const repo = this.repo();
    this.server = spawn(path.join(repo, 'node_modules', '.bin', 'ng'), ['serve', '--port', String(PORT), '--host', '127.0.0.1'], { cwd: repo, stdio: 'ignore', env: { ...process.env, NG_CLI_ANALYTICS: 'false' } });
    for (let i = 0; i < 240 && !(await up(base)); i++) await new Promise((r) => setTimeout(r, 1000));
    if (!(await up(base))) throw new Error('The prototype did not start on port 4321.');
    step('server', 'The prototype is running', 'done');
  }

  stop() { try { this.server?.kill(); } catch { /* gone */ } this.server = null; }

  /**
   * Match one screen. `step(id, text, state, detail?)` reports progress as rows in the room.
   * @returns {Promise<object>} the result card's facts
   */
  async match(screen, step, { signal } = {}) {
    const repo = this.repo();
    const t0 = Date.now();
    this.exec.take();
    const s = slug(screen.name);
    const dir = path.join(repo, 'docs', 'ux', 'measure');
    const check = () => { if (signal?.aborted) throw new Error('Stopped.'); };
    const fail = (id, text, why) => { step(id, text, 'failed', why); throw Object.assign(new Error(why), { step: id }); };

    await this.ensureServer(step); check();

    step('measure', 'Measuring the prototype page', 'running');
    const protoFile = path.join(dir, `${s}.json`);
    const before = await fs.readFile(protoFile, 'utf8').catch(() => null);
    const m = await node(repo, ['scripts/figma-verify.mjs', 'measure', screen.name, '--base', `http://127.0.0.1:${PORT}`]);
    if (m.code !== 0) fail('measure', 'Measuring the prototype page', (m.err || m.out).trim().slice(-600));
    const proto = readJson(protoFile, {});
    // Same facts, new time: keep the old file so a run that found nothing new leaves the repo clean.
    const sameFacts = (a, b) => { try { const x = JSON.parse(a), y = JSON.parse(b); delete x.made; delete y.made; return JSON.stringify(x) === JSON.stringify(y); } catch { return false; } };
    if (before && sameFacts(before, await fs.readFile(protoFile, 'utf8').catch(() => ''))) await fs.writeFile(protoFile, before);
    step('measure', `Measured the prototype: ${proto.texts?.length ?? 0} texts, ${proto.boxes?.length ?? 0} boxes, ${proto.icons?.length ?? 0} icons`, 'done'); check();

    step('fit', 'Building the update from the numbers', 'running');
    const f = await node(repo, ['scripts/figma-doc/fit-run.mjs']);
    if (f.code !== 0 || !f.out.trim()) fail('fit', 'Building the update from the numbers', (f.err || 'fit-run printed nothing').slice(-600));
    step('fit', `Built the update (${Math.round(f.out.length / 1000)}k characters, sent to Figma by Loom, not by Claude)`, 'done'); check();

    step('run', 'Updating the Claims Kit', 'running');
    const r = await this.exec.run(f.out, { description: `Loom: fit the Kit to the prototype (${screen.name})` });
    if (!r.ok) fail('run', 'Updating the Claims Kit', r.error ?? 'Figma did not answer.');
    step('run', `Updated the Claims Kit (${r.via === 'bridge' ? 'Desktop Bridge' : 'Figma MCP'}, ${Math.round(r.ms / 1000)} s)`, 'done'); check();

    step('read', 'Reading the Figma frame back', 'running');
    const b = await node(repo, ['scripts/figma-verify.mjs', 'figma-body', screen.name]);
    if (b.code !== 0) fail('read', 'Reading the Figma frame back', b.err.slice(-600));
    const rb = await this.exec.run(b.out, { description: `Loom: read ${screen.name} back (read only)` });
    if (!rb.ok) fail('read', 'Reading the Figma frame back', rb.error ?? 'Figma did not answer.');
    let facts;
    try { facts = JSON.parse(rb.text); } catch { fail('read', 'Reading the Figma frame back', 'The answer was not JSON: ' + rb.text.slice(0, 200)); }
    if (facts.error) fail('read', 'Reading the Figma frame back', facts.error);
    const figmaFile = path.join(dir, `${s}.figma.json`);
    const oldFacts = await fs.readFile(figmaFile, 'utf8').catch(() => null);
    if (!oldFacts || JSON.stringify(JSON.parse(oldFacts)) !== JSON.stringify(facts)) await fs.writeFile(figmaFile, JSON.stringify(facts) + '\n');
    step('read', 'Read the Figma frame back', 'done'); check();

    step('diff', 'Comparing Figma with the prototype', 'running');
    await node(repo, ['scripts/figma-verify.mjs', 'diff', screen.name]); // exit 1 means mismatches, not a failure
    const d = readJson(path.join(dir, `${s}.diff.json`), null);
    if (!d) fail('diff', 'Comparing Figma with the prototype', 'No diff file was written.');
    const pass = d.count <= screen.baseline;
    step('diff', `${d.count} ${d.count === 1 ? 'mismatch' : 'mismatches'} left, the baseline allows ${screen.baseline}`, pass ? 'done' : 'failed');

    let frameId = null;
    if (pass) {
      const art = (readJson(path.join(repo, 'scripts', 'figma-pipeline', 'manifest.json'), { artifacts: [] }).artifacts ?? []).find((a) => a.spec === `figma-doc-screen:${screen.name}`);
      if (art) {
        step('stamp', 'Stamping the screen as built from today\'s spec', 'running');
        const st = await node(repo, ['scripts/figma-pipeline/cli.mjs', 'stamp', art.id]);
        const sr = st.code === 0 ? await this.exec.run(st.out, { description: `Loom: stamp ${art.id}` }) : { ok: false, error: st.err };
        step('stamp', sr.ok ? 'Stamped' : 'Could not stamp', sr.ok ? 'done' : 'failed', sr.ok ? undefined : String(sr.error ?? '').slice(0, 300));
      }
    }

    step('shot', 'Taking a picture of the Figma frame', 'running');
    const idr = await this.exec.run(`const page = figma.root.children.find((p) => p.name === ${JSON.stringify(screen.page)}); await figma.setCurrentPageAsync(page); const f = page.findAll((n) => n.type === 'FRAME' && n.name === ${JSON.stringify(screen.frame)})[0]; return { id: f ? f.id : null };`, { description: `Loom: find the ${screen.name} frame (read only)` });
    try { frameId = JSON.parse(idr.text).id; } catch { /* no id */ }
    let shot = null;
    if (frameId) {
      const sh = await this.exec.screenshot(frameId, path.join(this.shotsDir, `figma-${s}-${Date.now()}.png`));
      shot = sh.file;
    }
    step('shot', shot ? 'Took a picture of the Figma frame' : 'No picture (the frame was not found)', shot ? 'done' : 'failed');

    let changed = '';
    try { changed = require('node:child_process').execFileSync('git', ['status', '--porcelain', '--', 'docs/ux/measure', 'scripts/figma-doc'], { cwd: repo, encoding: 'utf8' }); } catch { /* not a git repo */ }
    return {
      screen: screen.name, pass, count: d.count, baseline: screen.baseline, by: d.by ?? {},
      mismatches: (d.mismatches ?? []).slice(0, 10), frameId, link: frameId ? figmaLink(frameId) : null, shot,
      costUsd: this.exec.take(), ms: Date.now() - t0, via: r.via,
      files: changed.split('\n').filter(Boolean).map((l) => l.slice(3)),
    };
  }
}

module.exports = { FigmaJob, matchable, detect, slug, node };
