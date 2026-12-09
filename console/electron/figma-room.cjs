// A Figma job inside a room (docs/cheap-runs.md Flow A). The room shows one Go card, then Loom's own
// steps, then one result card with the Figma picture, link, mismatch count and price. Claude is only
// started when the screen is over its baseline, and then only as the small fixer.
const path = require('node:path');
const { FigmaExec } = require('./figma-exec.cjs');
const { FigmaJob, matchable, detect } = require('./figma-job.cjs');
const { fix, CAP } = require('./figma-fixer.cjs');
const { round } = require('./cost.cjs');

let shared = null;
/** One executor and one job runner per Loom process (the prototype server stays warm between jobs). */
function figmaTools(manager, dataDir, shotsDir) {
  if (!shared) {
    const exec = new FigmaExec({ dataDir, log: (l) => manager.book?.log?.(l) });
    shared = { exec, job: new FigmaJob({ repo: () => manager.repo, exec, shotsDir }) };
  }
  return shared;
}

/**
 * @param {import('./agent.cjs').AgentManager} manager
 * @param {{ text: string, title?: string, roomKey?: string, ticket?: string, exe: string, env: object, dataDir: string, shotsDir: string, go?: boolean }} p
 */
async function runFigmaJob(manager, roomId, screen, p) {
  const { exec, job } = figmaTools(manager, p.dataDir, p.shotsDir);
  const abort = new AbortController();
  const run = { q: null, abort, stopping: false };
  manager.rooms.set(roomId, run);
  const send = (ev) => manager.send(roomId, ev);
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  send({ t: 'started' });
  try {
    if (!p.go) {
      const reqId = `r${++manager.seq}`;
      const decision = await new Promise((resolve) => {
        manager.pending.set(reqId, resolve);
        abort.signal.addEventListener('abort', () => manager.answer(reqId, { allow: false, message: 'Stopped by the designer.' }));
        send({ t: 'permission', reqId, go: true, tool: 'loom_figma_match', change: true, outward: false, figma: 'Claims Kit',
          summary: `Match ${screen.name} in the Claims Kit to the prototype`,
          detail: `Loom measures the prototype, updates the Kit, reads it back and compares. Usually about $0.01 and 1 to 2 minutes. A small fixer starts only if more than ${screen.baseline} mismatches are left (up to $${CAP.toFixed(2)}).` });
      });
      if (!decision?.allow) { send({ t: 'stopped' }); return; }
    }
    send({ t: 'figma-job', screen: screen.name });
    const step = (id, text, state, detail) => send({ t: 'figma-step', id, text, state, ...(detail ? { detail: String(detail).slice(0, 600) } : {}) });
    let res = await job.match(screen, step, { signal: abort.signal });
    let fixer = null;
    if (!res.pass && !abort.signal.aborted) {
      fixer = await fix({ repo: manager.repo, exec, screen, start: res, step, signal: abort.signal, exe: p.exe, env: p.env });
      // Picture again after the fixer changed the frame.
      if (res.frameId) { const sh = await exec.screenshot(res.frameId, path.join(p.shotsDir, `figma-after-${Date.now()}.png`)); if (sh.file) res = { ...res, shot: sh.file }; }
      res = { ...res, count: fixer.count, pass: fixer.pass, mismatches: fixer.mismatches };
    }
    const relayUsd = res.costUsd + exec.take();
    const usd = round(relayUsd + (fixer?.costUsd ?? 0));
    const row = {
      v: 1, id: `c${Date.now()}${Math.round(Math.random() * 1e4)}`, at: startedAt, src: 'loom', roomId, room: p.title ?? '',
      sessionId: '', project: manager.repo ? path.basename(manager.repo) : '', cwd: manager.repo ?? '',
      prompt: String(p.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 120), kind: 'figma-build', ticket: p.ticket ?? '',
      model: fixer ? fixer.attempts.map((a) => a.model).join('+') : 'loom', usd,
      by: { 'figma-write': round(relayUsd), ...(fixer ? { helpers: round(fixer.costUsd) } : {}) },
      tokens: {}, models: {}, durationMs: Date.now() - t0, turns: fixer?.turns ?? 0, steps: [], redraws: 0,
      figma: { usd, share: 1, screen: screen.name, count: res.count, baseline: screen.baseline, pass: res.pass, via: res.via, loomOnly: !fixer },
      outcome: abort.signal.aborted ? 'stopped' : 'ok', cap: null,
    };
    try { await manager.book?.append(row); } catch { /* still shown */ }
    send({ t: 'cost', row });
    send({ t: 'figma-done', ok: res.pass, screen: screen.name, count: res.count, baseline: screen.baseline, by: res.by, mismatches: res.mismatches.map((m) => `${m.kind}: ${m.what}: ${m.detail}`),
      link: res.link, shot: res.shot, files: res.files, usd, ms: Date.now() - t0, loomOnly: !fixer, via: res.via,
      needsOwner: fixer?.needsOwner?.length ? fixer.needsOwner : res.pass ? [] : res.mismatches.map((m) => `${m.kind}: ${m.what}`) });
  } catch (e) {
    const msg = String(e?.message ?? e);
    if (abort.signal.aborted || run.stopping) send({ t: 'stopped' });
    else send({ t: 'figma-done', ok: false, screen: screen.name, error: msg.slice(0, 600), ms: Date.now() - t0, usd: round(exec.take()) });
  } finally {
    manager.rooms.delete(roomId);
    send({ t: 'ended' });
  }
}

module.exports = { runFigmaJob, figmaTools, matchable, detect };
