// The small fixer of Flow A (docs/cheap-runs.md §3 A4). Starts only when a matched screen is over its
// baseline. A lean session: a short system prompt, no user or project settings, no outside MCP, only Read
// and Edit (Edit fenced to the fit generators) and three Loom tools that keep every script and every
// Figma answer out of the context:
//   figma_run      runs fit-run.mjs in the Kit (Loom carries the 33k body), answers one line
//   figma_verify   reads the frame back and diffs it, answers the count and the top 10 mismatches
//   figma_inspect  reads a few properties of the nodes with one name in the frame, answers small JSON
// Haiku first; one escalation to Sonnet when Haiku did not lower the count. At most 4 runs, $0.50 a session.
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { node } = require('./figma-job.cjs');

const MAX_RUNS = 4;
const CAP = 0.5;
const readJson = (f, fb = null) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return fb; } };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const line = (m) => `${m.kind}: ${m.what}: ${m.detail}`;
const text = (t) => ({ content: [{ type: 'text', text: t }] });

async function verify(repo, exec, screen) {
  const b = await node(repo, ['scripts/figma-verify.mjs', 'figma-body', screen.name]);
  const r = await exec.run(b.out, { description: `Loom fixer: read ${screen.name} back` });
  if (!r.ok) return { error: r.error };
  const require_ = require('node:fs');
  require_.writeFileSync(path.join(repo, 'docs', 'ux', 'measure', `${slug(screen.name)}.figma.json`), r.text.trim() + '\n');
  await node(repo, ['scripts/figma-verify.mjs', 'diff', screen.name]);
  return readJson(path.join(repo, 'docs', 'ux', 'measure', `${slug(screen.name)}.diff.json`), { count: NaN, mismatches: [] });
}

/**
 * @param {{ repo: string, exec: import('./figma-exec.cjs').FigmaExec, screen: object, start: object, step: Function, signal?: AbortSignal, exe: string, env: object }} o
 */
async function fix({ repo, exec, screen, start, step, signal, exe, env, dryRun = false }) {
  const { query, createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk');
  const { z } = require('zod');
  let best = start.count, last = start, runs = 0, costUsd = 0, turns = 0;
  const ctx = [], seen = new Set();
  const attempts = [];
  const allowedEdit = (f) => { const r = path.relative(repo, path.resolve(repo, String(f ?? ''))); return r === 'scripts/figma-doc/fit-text.js' || /^scripts\/figma-doc\/fit\/[\w.-]+\.js$/.test(r); };

  const loom = createSdkMcpServer({
    name: 'loom', version: '0.1',
    tools: [
      tool('figma_run', 'Run scripts/figma-doc/fit-run.mjs (fit-text, the fit/ parts, fit-text) in the Claims Kit. Loom sends the script; you get one line back.', {}, async () => {
        if (++runs > MAX_RUNS) return text(`Limit reached: ${MAX_RUNS} runs. Stop and list what is left.`);
        if (dryRun) return text('Dry run: nothing was sent to Figma. Stop now and list what you would change.');
        step('fix-run', `Fixer: running the update in Figma (${runs} of ${MAX_RUNS})`, 'running');
        const f = await node(repo, ['scripts/figma-doc/fit-run.mjs']);
        if (f.code !== 0) return text('fit-run failed: ' + (f.err || f.out).slice(-1200));
        const r = await exec.run(f.out, { description: `Loom fixer: fit ${screen.name}` });
        step('fix-run', `Fixer: ran the update (${runs} of ${MAX_RUNS})`, r.ok ? 'done' : 'failed');
        return text(r.ok ? 'ok: ' + r.text.slice(0, 300) : 'Figma error: ' + String(r.error).slice(0, 1200));
      }),
      tool('figma_verify', 'Read the frame back and compare it with the measured prototype. Returns the count and the top 10 mismatches.', {}, async () => {
        step('fix-verify', 'Fixer: comparing again', 'running');
        const d = await verify(repo, exec, screen);
        if (d.error) return text('read failed: ' + d.error);
        last = d; best = Math.min(best, d.count);
        step('fix-verify', `Fixer: ${d.count} mismatches (baseline ${screen.baseline})`, d.count <= screen.baseline ? 'done' : 'failed');
        return text(`${d.count} mismatches, baseline ${screen.baseline}.\n` + (d.mismatches ?? []).slice(0, 10).map(line).join('\n'));
      }),
      tool('figma_inspect', 'Read a few properties of the nodes called `name` inside the screen frame (first 5 matches).', { name: z.string(), props: z.array(z.string()).max(12) }, async ({ name, props }) => {
        const code = `const page = figma.root.children.find((p) => p.name === ${JSON.stringify(screen.page)}); await figma.setCurrentPageAsync(page);
const fr = page.findAll((n) => n.type === 'FRAME' && n.name === ${JSON.stringify(screen.frame)})[0]; if (!fr) return { error: 'no frame' };
const o = fr.absoluteBoundingBox; const props = ${JSON.stringify(props)};
return fr.findAll((n) => n.name === ${JSON.stringify(name)}).slice(0, 5).map((n) => { const r = { id: n.id, type: n.type }; const b = n.absoluteBoundingBox; if (b) r.box = [Math.round(b.x - o.x), Math.round(b.y - o.y), Math.round(b.width), Math.round(b.height)];
for (const p of props) { try { const v = n[p]; r[p] = v === figma.mixed ? 'mixed' : typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; } catch (e) { r[p] = 'n/a'; } } return r; });`;
        const r = await exec.run(code, { description: `Loom fixer: inspect ${name} (read only)` });
        return text(r.ok ? r.text.slice(0, 3000) : 'error: ' + r.error);
      }),
    ],
  });

  const brief = (d) => `Screen "${screen.name}" in the Claims Kit has ${d.count} mismatches against the measured prototype; the baseline allows ${screen.baseline}.
Top mismatches:
${(d.mismatches ?? []).slice(0, 10).map(line).join('\n')}

The screen is drawn by the generators scripts/figma-doc/fit-text.js and scripts/figma-doc/fit/*.js (run together by fit-run.mjs). Fix the generators, then call mcp__loom__figma_run and mcp__loom__figma_verify. At most ${MAX_RUNS} runs.
If a mismatch needs a new Kit component, a new variant or a product decision, do not chase it: list it under "Needs the Kit owner".
End with: what you changed (file and one line each), the final count, and the "Needs the Kit owner" list.`;

  for (const model of ['haiku', 'sonnet']) {
    if (signal?.aborted || best <= screen.baseline) break;
    if (model === 'sonnet' && attempts.length && attempts[0].after < attempts[0].before) break; // Haiku made progress: do not escalate
    step('fixer', `Fixer started (${model === 'haiku' ? 'Haiku' : 'Sonnet'}, lean context, up to $${CAP.toFixed(2)})`, 'running');
    const before = best;
    runs = 0;
    const abort = new AbortController();
    signal?.addEventListener('abort', () => abort.abort());
    const q = query({
      prompt: brief(last),
      options: {
        cwd: repo, pathToClaudeCodeExecutable: exe, env, abortController: abort, model,
        settingSources: ['user'], strictMcpConfig: true, mcpServers: { loom }, mcpServersDelivery: 'argv',
        systemPrompt: 'You fix Figma generator scripts inside Loom. Be brief. Read only the parts of a file you need (use offset and limit). Never print scripts back. Never use an em dash.',
        tools: ['Read', 'Edit'], maxTurns: 30, maxBudgetUsd: CAP, permissionMode: 'default',
        canUseTool: async (t, input) => {
          if (t === 'Read' || t.startsWith('mcp__loom__')) return { behavior: 'allow', updatedInput: input };
          if (t === 'Edit' && allowedEdit(input?.file_path) && !dryRun) return { behavior: 'allow', updatedInput: input };
          return { behavior: 'deny', message: 'The fixer may only edit scripts/figma-doc/fit-text.js and scripts/figma-doc/fit/*.js.' };
        },
      },
    });
    let answer = '';
    try {
      for await (const m of q) {
        if (m.type === 'assistant') { if (!seen.has(m.message?.id)) { seen.add(m.message?.id); turns++; } const u = m.message?.usage; if (u) ctx.push((u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)); for (const b of m.message?.content ?? []) if (b.type === 'tool_use' && b.name === 'Edit') step('fix-edit', `Fixer: changing ${path.relative(repo, b.input?.file_path ?? '')}`, 'done'); }
        if (m.type === 'result') { costUsd += m.total_cost_usd ?? 0; answer = m.subtype === 'success' ? m.result : `Stopped: ${m.subtype}`; }
      }
    } catch (e) { answer = String(e?.message ?? e); }
    attempts.push({ model, before, after: best, answer });
    step('fixer', `Fixer (${model}) finished: ${before} to ${best} mismatches`, best <= screen.baseline ? 'done' : 'failed');
  }
  const owner = /needs the kit owner[:\s]*([\s\S]*)$/i.exec(attempts.at(-1)?.answer ?? '')?.[1]?.split('\n').map((l) => l.replace(/^[-*\s]+/, '').trim()).filter(Boolean).slice(0, 10) ?? [];
  return { count: best, pass: best <= screen.baseline, attempts, costUsd, turns, ctx: { first: ctx[0] ?? 0, max: Math.max(0, ...ctx) }, needsOwner: owner, mismatches: (last.mismatches ?? []).slice(0, 10) };
}

module.exports = { fix, MAX_RUNS, CAP };
