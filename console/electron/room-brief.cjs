// Keeping a long room cheap without the designer starting over (docs/cheap-runs.md Flow C).
//  - brief: after each command Haiku folds the room into a short brief (goal, decisions, files, open items).
//  - decide: the next message resumes the session only while that is cheap; otherwise it starts fresh
//    with the brief (context over 60k, quiet over 5 minutes so the cache is gone, or a new ticket).
//  - room_history: a Loom tool that searches the room's older transcripts, so nothing is lost by folding.
//  - caps: tool answers over about 4k tokens are cut to head and tail; pictures go to Claude at 1000 px wide.
//  - scout: a Haiku helper that searches and reads, and comes back with a short summary.
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { readFileSync, existsSync } = require('node:fs');

// LOOM_IDLE_MS only exists for tools/walk-cheap.mjs, so the test does not wait five minutes.
const LIMITS = { context: 60000, idleMs: Number(process.env.LOOM_IDLE_MS) || 5 * 60 * 1000, briefTokens: 1500, toolChars: 16000, imageWidth: 1000, compactAt: 120000 };

class Briefs {
  constructor(dataDir) {
    this.file = dataDir ? path.join(dataDir, 'loom-briefs.json') : null;
    try { this.all = this.file ? JSON.parse(readFileSync(this.file, 'utf8')) : {}; } catch { this.all = {}; }
  }
  get(roomId) { return this.all[roomId] ?? null; }
  async set(roomId, patch) {
    this.all[roomId] = { ...(this.all[roomId] ?? { sessions: [] }), ...patch };
    if (this.file) await fs.writeFile(this.file, JSON.stringify(this.all)).catch(() => {});
    return this.all[roomId];
  }
  /** A session id this room has used (for room_history). */
  async addSession(roomId, sessionId, cwd) {
    if (!sessionId) return;
    const b = this.get(roomId) ?? { sessions: [] };
    if (b.sessions?.some((s) => s.id === sessionId)) return;
    await this.set(roomId, { sessions: [...(b.sessions ?? []), { id: sessionId, cwd }].slice(-40) });
  }
}

/**
 * Resume, or start fresh with the brief? `last` is what the room's previous command left.
 * @returns {{ resume: boolean, why: string }}
 */
function decide({ sessionId, last, ticket, now = Date.now() }) {
  if (!sessionId) return { resume: false, why: 'new' };
  if (!last?.brief) return { resume: true, why: 'no brief yet' };
  if ((last.lastCtx ?? 0) > LIMITS.context) return { resume: false, why: `the conversation had grown to ${Math.round(last.lastCtx / 1000)}k tokens` };
  if (last.lastAt && now - last.lastAt > LIMITS.idleMs) { const m = Math.max(1, Math.round((now - last.lastAt) / 60000)); return { resume: false, why: `${m} ${m === 1 ? 'minute' : 'minutes'} passed since the last message, so the cache had expired` }; }
  if (ticket && last.ticket && ticket !== last.ticket) return { resume: false, why: `a different ticket (${ticket})` };
  return { resume: true, why: 'small and recent' };
}

/** The message a fresh session starts with: the brief, then the designer's words. */
function withBrief(brief, prompt) {
  return `Brief of this room so far, written by Loom from the earlier conversation (the conversation itself is not attached; call mcp__loom__room_history to look something up in it):\n<brief>\n${brief}\n</brief>\n\n${prompt}`;
}

/** Haiku folds the room into a new brief. Small input: the old brief and this one command. */
async function writeBrief({ exe, env, cwd, old, message, answer, files, ticket }) {
  const { query } = await import('@anthropic-ai/claude-agent-sdk');
  const prompt = `Update the brief of a design conversation inside Loom. Keep it under ${LIMITS.briefTokens} tokens, plain words, no em dash.
Plain text, no markdown (no #, no **). Five sections, each a line with its name and a colon, then short lines starting with "- ": Goal, Decided, Files changed, Open, Facts to remember (ids, names, numbers the next message may need). Write "- none" for an empty section.
Drop what no longer matters. Keep what the designer decided in their own words.

Old brief:
${old || '(none yet)'}

Designer's message:
${String(message ?? '').slice(0, 3000)}

Answer:
${String(answer ?? '').slice(0, 6000)}

Files changed: ${(files ?? []).join(', ') || 'none'}${ticket ? `\nTicket: ${ticket}` : ''}

Reply with the new brief only.`;
  const q = query({ prompt, options: { cwd, pathToClaudeCodeExecutable: exe, env, model: 'haiku', settingSources: ['user'], strictMcpConfig: true, mcpServers: {}, tools: [], maxTurns: 1, effort: 'low', systemPrompt: 'You write short, exact briefs.' } });
  let text = '', usd = 0, usage = null;
  for await (const m of q) {
    if (m.type === 'result') { usd = m.total_cost_usd ?? 0; if (m.subtype === 'success') text = m.result; usage = m.usage; }
  }
  return { text: text.trim().slice(0, LIMITS.briefTokens * 5), usd, usage };
}

/** Where Claude Code keeps a session's transcript. */
const transcriptOf = (cwd, id) => path.join(os.homedir(), '.claude', 'projects', String(cwd).replace(/[^a-zA-Z0-9]/g, '-'), `${id}.jsonl`);

/** Search the room's older sessions for `query`; returns a few snippets. */
async function searchHistory(sessions, query, max = 8) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return 'Give some words to look for.';
  const hits = [];
  for (const s of [...(sessions ?? [])].reverse()) {
    const f = transcriptOf(s.cwd, s.id);
    if (!existsSync(f)) continue;
    const lines = (await fs.readFile(f, 'utf8').catch(() => '')).split('\n');
    for (const l of lines) {
      let m; try { m = JSON.parse(l); } catch { continue; }
      if (m.type !== 'user' && m.type !== 'assistant') continue;
      const c = m.message?.content;
      const texts = typeof c === 'string' ? [c] : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text) : [];
      for (const t of texts) {
        const low = t.toLowerCase();
        const score = words.filter((w) => low.includes(w)).length;
        if (!score) continue;
        const at = Math.max(0, low.indexOf(words.find((w) => low.includes(w))) - 150);
        hits.push({ score, who: m.type === 'user' ? 'Designer' : 'Claude', at: m.timestamp ?? '', text: t.slice(at, at + 450).replace(/\s+/g, ' ') });
      }
    }
  }
  hits.sort((a, b) => b.score - a.score || String(b.at).localeCompare(String(a.at)));
  return hits.length ? hits.slice(0, max).map((h) => `[${h.who}, ${String(h.at).slice(0, 16)}] ${h.text}`).join('\n\n') : 'Nothing found for that in this room.';
}

/** The in-process MCP server every room gets: room_history. */
async function roomServer(getSessions, extraTools) {
  const { createSdkMcpServer, tool } = await import('@anthropic-ai/claude-agent-sdk');
  if (typeof createSdkMcpServer !== 'function' || typeof tool !== 'function') return null; // a stand-in SDK (tests)
  const { z } = require('zod');
  return createSdkMcpServer({
    name: 'loom', version: '0.1',
    tools: [
      tool('room_history', 'Search the earlier conversation of this room (it is not in your context after Loom folded it into the brief). Returns a few matching snippets.', { query: z.string() }, async ({ query }) => ({ content: [{ type: 'text', text: await searchHistory(getSessions(), query) }] })),
      // Git (electron/git.cjs): where the work is, and push to a chosen destination through Loom's own guard and card.
      ...(extraTools ? extraTools(tool, z) : []),
    ],
  });
}

/** Cut a long tool answer to head and tail, saying how much was left out. */
function capText(t, limit = LIMITS.toolChars) {
  if (t.length <= limit) return null;
  const head = Math.round(limit * 0.7), tail = limit - head;
  return `${t.slice(0, head)}\n\n[Loom cut ${t.length - limit} characters here to keep the conversation small. Ask a narrower question or read a part with offset and limit.]\n\n${t.slice(-tail)}`;
}

/** Make a picture at most 1000 px wide, for Claude (the designer still sees the full one). */
function shrinkImage(block) {
  try {
    const { nativeImage } = require('electron');
    const img = nativeImage.createFromBuffer(Buffer.from(block.source?.data ?? block.data ?? '', 'base64'));
    const { width } = img.getSize();
    if (!width || width <= LIMITS.imageWidth) return null;
    const data = img.resize({ width: LIMITS.imageWidth, quality: 'good' }).toPNG().toString('base64');
    return block.source ? { ...block, source: { ...block.source, media_type: 'image/png', data } } : { ...block, mimeType: 'image/png', data };
  } catch { return null; }
}

/** PostToolUse: caps on MCP answers (text and pictures). Built-in tools keep their own limits. */
function capHook() {
  return async (h) => {
    const r = h.tool_response;
    if (!String(h.tool_name).startsWith('mcp__') || String(h.tool_name).startsWith('mcp__loom__')) return {};
    const blocks = Array.isArray(r) ? r : Array.isArray(r?.content) ? r.content : null;
    if (!blocks) {
      const t = typeof r === 'string' ? r : JSON.stringify(r ?? '');
      const cut = capText(t);
      return cut ? { hookSpecificOutput: { hookEventName: 'PostToolUse', updatedMCPToolOutput: [{ type: 'text', text: cut }] } } : {};
    }
    let changed = false;
    const out = blocks.map((b) => {
      if (b?.type === 'text') { const cut = capText(String(b.text ?? '')); if (cut) { changed = true; return { ...b, text: cut }; } }
      if (b?.type === 'image') { const s = shrinkImage(b); if (s) { changed = true; return s; } }
      return b;
    });
    return changed ? { hookSpecificOutput: { hookEventName: 'PostToolUse', updatedMCPToolOutput: out } } : {};
  };
}

/** The scout: Haiku searches and reads, the main conversation gets a short summary instead of the files. */
const SCOUT = {
  scout: {
    description: 'Use for any search across several files or folders, or to find where something lives. It reads and comes back with a summary of at most 300 words with file:line references, so your own context stays small.',
    prompt: 'You search a repository and report back. Read only what you need (Grep first, then Read with offset and limit). Answer in at most 300 words: what you found, with file:line references. Never paste whole files. Never use an em dash.',
    tools: ['Read', 'Grep', 'Glob', 'Bash'], model: 'haiku', maxTurns: 20, omitClaudeMd: true, effort: 'low',
  },
};

module.exports = { Briefs, decide, withBrief, writeBrief, roomServer, capHook, capText, searchHistory, SCOUT, LIMITS };
