// History for the Cost page: every command in Claude Code's own transcripts (~/.claude/projects),
// read only. Keeps numbers and the first 120 characters of each message, nothing else.
// Runs in a worker thread so the window never waits; a file is read again only when it changed.
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const readline = require('node:readline');
const os = require('node:os');
const { loadConfig, Tally, kindOf, ticketIn, round } = require('./cost.cjs');

let describe = (name) => name;
try { describe = require('./agent.cjs').describe ?? describe; } catch { /* the label falls back to the tool name */ }

// Bump when the split or the naming changes, so cached history is read again.
const ENGINE = 6;
const WANT = /"type":"(assistant|user)"|"compact_boundary"/;

/** A message text as a designer would recognise it, without the machine parts. */
const rawText = (content) => (typeof content === 'string' ? content : (content ?? []).filter((b) => b?.type === 'text').map((b) => b.text).join(' '));
function promptText(content) {
  let raw = rawText(content);
  // Loom puts its context block first; the designer's words come after the blank lines.
  if (/^\s*Context from Loom:/.test(raw)) {
    const at = raw.indexOf('\n\n');
    raw = at < 0 ? raw : raw.slice(at + 2);
    raw = raw.replace(/^The designer adjusted earlier answers[\s\S]*?<\/kept>\n\n/, '').replace(/^Screenshots from the designer[^\n]*\n(?:[^\n]+\n)*\n/, '');
  }
  return raw.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
const isNotice = (t) => /^\s*(<task-notification>|\[SYSTEM NOTIFICATION)/.test(t) || /<task-notification>/.test(t);
const isLocal = (t) => /^\s*<(local-command-caveat|command-name|local-command-stdout|command-message)>/.test(t);

async function eachLine(file, fn) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    if (line.startsWith('{"type":"')) { if (line.startsWith('{"type":"cost-state"')) { try { fn(JSON.parse(line)); } catch { /* skip */ } } continue; }
    if (!WANT.test(line)) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    fn(o);
  }
}

/** One session file (plus its helpers' files) -> one row per command. */
async function readSession(cfg, file, helpers) {
  const cmds = [];
  const states = [];
  let cur = null, entry = 'cli', cwd = '', branch = '', sessionId = path.basename(file, '.jsonl');
  const start = (o, text) => {
    cur = { at: o.timestamp, last: o.timestamp, text, tally: new Tally(cfg, { describe: (n, i) => describe(cwd || os.homedir(), n, i), resumed: cmds.length > 0, promptTokens: Math.round(text.length / 3.5) + 200 }) };
    cmds.push(cur);
  };
  await eachLine(file, (o) => {
    if (o.type === 'cost-state') { states.push({ total: o.totalCostUSD, startTime: o.startTime, upto: cmds.length }); return; }
    if (o.entrypoint) entry = o.entrypoint;
    if (o.cwd) cwd = o.cwd;
    if (o.gitBranch) branch = o.gitBranch;
    if (o.sessionId) sessionId = o.sessionId;
    if (o.type === 'system' && o.subtype === 'compact_boundary') { cur?.tally.compacted(); return; }
    if (o.isSidechain) return; // helpers are read from their own files
    if (o.type === 'user') {
      const c = o.message?.content;
      const blocks = Array.isArray(c) ? c : [];
      if (blocks.some((b) => b?.type === 'tool_result')) { cur?.tally.results(blocks); if (cur) cur.last = o.timestamp; return; }
      if (o.isMeta) return;
      const raw = rawText(c);
      // A helper's report or a compaction summary carries on the command that was running.
      const notice = isNotice(raw) || o.isCompactSummary || /^This session is being continued from a previous conversation/.test(raw.trim());
      if (notice && cur) return;
      const text = notice ? 'Carried on after a summary or a helper report' : promptText(c);
      if (!text || isLocal(raw)) return;
      start(o, text);
      return;
    }
    if (o.type === 'assistant' && cur) { cur.tally.assistant(o.message, false); cur.last = o.timestamp; }
  });
  // Helpers belong to the command that was running when they started.
  for (const h of helpers) {
    let target = null;
    await eachLine(h, (o) => {
      if (o.type !== 'assistant') return;
      if (!target) {
        const t = Date.parse(o.timestamp);
        target = [...cmds].reverse().find((c) => Date.parse(c.at) <= t) ?? cmds[0];
      }
      target?.tally.assistant(o.message, true);
      if (target && o.timestamp > target.last) target.last = o.timestamp; // a command lasts until its helpers finish
    });
  }
  const project = cwd ? path.basename(cwd) : path.basename(path.dirname(file));
  const rows = cmds.map((c, n) => {
    const s = c.tally.summary();
    if (s.usd <= 0) return null;
    const figmaText = [...c.tally.steps.values()].filter((x) => x.cat.startsWith('figma')).map((x) => String(x.input?.code ?? '').slice(0, 3000)).join(' ');
    return {
      v: 1, id: `h:${sessionId}:${n}`, src: entry === 'cli' ? 'outside' : 'loom', at: c.at, sessionId, project, cwd,
      prompt: c.text.slice(0, 120), kind: kindOf(s), ticket: ticketIn(c.text, s.figma?.subject, figmaText, branch),
      usd: s.usd, by: s.by, tokens: s.tokens, turns: s.turns, ...(s.context ? { ctx: s.context } : {}), steps: s.steps.slice(0, 3), redraws: s.redraws, figma: s.figma,
      model: s.model, models: s.models, durationMs: Math.max(0, Date.parse(c.last) - Date.parse(c.at)) || 0, estimated: true,
    };
  });
  // Where Claude Code wrote its own total for a run, bring that run's commands in line with it.
  let from = 0;
  for (const st of states) {
    const win = rows.slice(from, st.upto).filter((r) => r && Date.parse(r.at) >= (st.startTime ?? 0) - 60000);
    const sum = win.reduce((a, r) => a + r.usd, 0);
    const f = sum > 0 ? st.total / sum : 0;
    if (f > 0.8 && f < 1.25) for (const r of win) {
      r.reconciled = Number(f.toFixed(4));
      r.usd = round(r.usd * f);
      for (const k of Object.keys(r.by)) r.by[k] = round(r.by[k] * f);
      for (const st2 of r.steps) st2.usd = round(st2.usd * f);
      if (r.figma) { r.figma.usd = round(r.figma.usd * f); r.figma.shotsUsd = round(r.figma.shotsUsd * f); }
      r.redraws.usd = round(r.redraws.usd * f);
    }
    from = st.upto;
  }
  return { rows: rows.filter(Boolean), states: states.map((s) => s.total) };
}

async function scan({ userDir, projectsDir, onProgress }) {
  const cfg = loadConfig(userDir);
  const cacheFile = path.join(userDir, 'loom-cost-history.json');
  let cache = { v: ENGINE, files: {} };
  try { const c = JSON.parse(await fsp.readFile(cacheFile, 'utf8')); if (c?.v === ENGINE) cache = c; } catch { /* none yet */ }
  const dirs = await fsp.readdir(projectsDir).catch(() => []);
  const jobs = [];
  for (const d of dirs) {
    const dir = path.join(projectsDir, d);
    const names = await fsp.readdir(dir).catch(() => []);
    for (const n of names) {
      if (!n.endsWith('.jsonl')) continue;
      const file = path.join(dir, n);
      const sub = path.join(dir, n.replace(/\.jsonl$/, ''), 'subagents');
      const helpers = (await fsp.readdir(sub).catch(() => [])).filter((x) => x.endsWith('.jsonl')).map((x) => path.join(sub, x));
      const stats = await Promise.all([file, ...helpers].map((f) => fsp.stat(f).catch(() => null)));
      const sig = stats.map((s) => (s ? `${s.size}:${Math.round(s.mtimeMs)}` : '-')).join('|');
      jobs.push({ file, helpers, sig });
    }
  }
  const out = { v: ENGINE, files: {} };
  let done = 0;
  for (const j of jobs) {
    const hit = cache.files[j.file];
    if (hit && hit.sig === j.sig) out.files[j.file] = hit;
    else {
      try { const r = await readSession(cfg, j.file, j.helpers); out.files[j.file] = { sig: j.sig, rows: r.rows, states: r.states }; }
      catch { out.files[j.file] = { sig: j.sig, rows: [], states: [] }; }
    }
    done += 1;
    if (onProgress && (done % 10 === 0 || done === jobs.length)) onProgress(done, jobs.length);
  }
  await fsp.writeFile(cacheFile, JSON.stringify(out));
  return Object.values(out.files).flatMap((f) => f.rows);
}

module.exports = { scan, readSession, promptText };

// As a worker thread: { userDir, projectsDir } in, progress and rows out.
const { parentPort, workerData, isMainThread } = require('node:worker_threads');
if (!isMainThread && parentPort && workerData?.userDir) {
  scan({ ...workerData, onProgress: (done, total) => parentPort.postMessage({ t: 'progress', done, total }) })
    .then((rows) => parentPort.postMessage({ t: 'done', rows }))
    .catch((err) => parentPort.postMessage({ t: 'error', message: String(err?.message ?? err) }));
}
