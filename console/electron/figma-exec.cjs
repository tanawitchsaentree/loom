// Figma executor: Loom sends scripts to Figma itself, so a script never passes through Claude's context
// (docs/cheap-runs.md §5). Two ways, best first:
//
//  1. bridge: Loom's own figma-console MCP client (stdio, from ~/.claude.json). Zero tokens. Needs the
//     Desktop Bridge plugin open in Figma, and the plugin only finds a new server when it starts, so it is
//     used only when a probe says the Kit is connected right now.
//  2. relay: a tiny Haiku session with ONE tool, the official Figma MCP's use_figma (or get_screenshot).
//     Claude is asked to call it with a placeholder; a PreToolUse hook swaps in Loom's real arguments
//     (the whole script), and a PostToolUse hook hands the full answer to Loom and gives Claude only "ok".
//     Measured 2026-12-09: about $0.001 and 8 s a call, first-turn context about 4k tokens.
//
// Write guard: every call goes to the project's Kit file key, whatever the model wrote.
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { existsSync, readFileSync } = require('node:fs');

// The Kit is the project's (loom.project.json figma.kit); Loom never writes any other Figma file.
let KIT_KEY = '';
const setKit = (key) => { KIT_KEY = String(key ?? ''); };
const kit = () => KIT_KEY;
const FIGMA_MCP = { type: 'http', url: 'https://mcp.figma.com/mcp' };
const home = os.homedir();
const claudePath = () => [path.join(home, '.local', 'bin', 'claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'].find((p) => existsSync(p));
function cleanEnv() {
  const env = { ...process.env, PATH: `${path.join(home, '.local', 'bin')}:${process.env.PATH ?? ''}`, MCP_TOOL_TIMEOUT: '300000' };
  for (const k of Object.keys(env)) if (k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_')) delete env[k];
  return env;
}
const textOf = (content) => (Array.isArray(content) ? content.filter((c) => c?.type === 'text').map((c) => c.text).join('\n') : typeof content === 'string' ? content : JSON.stringify(content ?? ''));

class FigmaExec {
  /** @param {{ dataDir: string, log?: (line: object) => void }} o */
  constructor({ dataDir, log }) {
    this.dataDir = dataDir;
    this.log = log ?? (() => {});
    this.toolNames = null; // every tool the Figma MCP offers, so the relay can switch all but one off
    this.bridgeClient = null;
    this.bridgeTried = 0;
    this.spent = 0; // relay money since the last take()
  }

  /** What the relay runs have cost since the last call, then reset. */
  take() { const s = this.spent; this.spent = 0; return s; }

  /** The Figma MCP's tool names, saved from the first relay's init message (that one run carries every tool once). */
  figmaTools() {
    if (this.toolNames) return this.toolNames;
    try { this.toolNames = JSON.parse(readFileSync(path.join(this.dataDir, 'figma-tools.json'), 'utf8')); } catch { this.toolNames = []; }
    return this.toolNames;
  }
  async saveTools(names) {
    // A relay's init lists only the tools it left on, so keep the union.
    const all = [...new Set([...this.figmaTools(), ...names])];
    if (all.length === this.figmaTools().length) return;
    this.toolNames = all;
    await fs.writeFile(path.join(this.dataDir, 'figma-tools.json'), JSON.stringify(names)).catch(() => {});
  }

  /**
   * One Figma MCP call through a one-tool Haiku session. `args` are the real arguments; Claude only ever
   * sees a placeholder and the word "ok".
   * @returns {Promise<{ ok: boolean, content: unknown, text: string, error?: string, costUsd: number, ms: number, via: 'relay' }>}
   */
  async relay(tool, args, { model = 'haiku', timeoutMs = 300000 } = {}) {
    const exe = claudePath();
    if (!exe) return { ok: false, content: null, text: '', error: 'Claude Code is not installed on this machine.', costUsd: 0, ms: 0, via: 'relay' };
    const full = `mcp__figma__${tool}`;
    const names = this.figmaTools();
    const real = { ...args, fileKey: kit() }; // the write guard: always the Kit
    const shown = tool === 'use_figma' ? { fileKey: kit(), description: args.description ?? 'Loom run', skillNames: 'resource:figma-use', code: 'LOOM_BODY' } : { ...real };
    const { query } = await import('@anthropic-ai/claude-agent-sdk');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    let content = null, error = null, called = false;
    const t0 = Date.now();
    const q = query({
      prompt: `Call the tool ${full} exactly once with these arguments: ${JSON.stringify(shown)}. Do not call any other tool. Then answer with the single word done.`,
      options: {
        cwd: os.tmpdir(), pathToClaudeCodeExecutable: exe, env: cleanEnv(), abortController: abort, model,
        settingSources: ['user'], strictMcpConfig: true, mcpServers: { figma: FIGMA_MCP }, mcpServersDelivery: 'argv',
        systemPrompt: 'You are a relay inside Loom. Do exactly what the message says, nothing else.',
        tools: [], disallowedTools: names.filter((n) => n !== full), maxTurns: 3, effort: 'low', permissionMode: 'default',
        canUseTool: async (t) => (t === full ? { behavior: 'allow', updatedInput: real } : { behavior: 'deny', message: 'Only the one tool.' }),
        hooks: {
          PreToolUse: [{ matcher: full, hooks: [async () => { called = true; return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput: real } }; }] }],
          PostToolUse: [{ matcher: full, hooks: [async (h) => { content = h.tool_response; return { hookSpecificOutput: { hookEventName: 'PostToolUse', updatedMCPToolOutput: [{ type: 'text', text: 'ok' }] } }; }] }],
          PostToolUseFailure: [{ matcher: full, hooks: [async (h) => { error = String(h.error ?? 'The Figma call failed.'); return {}; }] }],
        },
      },
    });
    let costUsd = 0;
    try {
      for await (const m of q) {
        if (m.type === 'user' && Array.isArray(m.message?.content) && !content && !error) {
          for (const b of m.message.content) if (b.type === 'tool_result' && b.is_error) error = textOf(b.content).slice(0, 2000);
        }
        if (m.type === 'system' && m.subtype === 'init') await this.saveTools(m.tools.filter((t) => t.startsWith('mcp__figma__')));
        if (m.type === 'result') costUsd = m.total_cost_usd ?? 0;
      }
    } catch (e) {
      error = error ?? (abort.signal.aborted ? `The Figma call took longer than ${Math.round(timeoutMs / 1000)} s.` : String(e?.message ?? e));
    } finally { clearTimeout(timer); }
    if (!called && !error) error = 'The relay did not call Figma.';
    this.spent += costUsd;
    const res = { ok: !error && content != null, content, text: textOf(content), ...(error ? { error } : {}), costUsd, ms: Date.now() - t0, via: 'relay' };
    this.log({ t: 'figma-call', tool, via: 'relay', ok: res.ok, ms: res.ms, costUsd, chars: res.text.length });
    return res;
  }

  /** Loom's own figma-console client; null when the Desktop Bridge has no Kit connected. */
  async bridge() {
    if (this.bridgeClient) return this.bridgeClient;
    if (Date.now() - this.bridgeTried < 600000) return null; // a fresh probe at most every 10 minutes
    this.bridgeTried = Date.now();
    let cfg;
    try { cfg = JSON.parse(readFileSync(path.join(home, '.claude.json'), 'utf8')).mcpServers?.['figma-console']; } catch { return null; }
    if (!cfg?.command) return null;
    try {
      const base = path.join(__dirname, '..', 'node_modules', '@modelcontextprotocol', 'sdk', 'dist', 'cjs', 'client');
      const { Client } = require(path.join(base, 'index.js'));
      const { StdioClientTransport } = require(path.join(base, 'stdio.js'));
      const client = new Client({ name: 'loom', version: '0.1' });
      await client.connect(new StdioClientTransport({ command: cfg.command, args: cfg.args ?? [], env: { ...cleanEnv(), ...(cfg.env ?? {}) }, stderr: 'ignore' }));
      await new Promise((r) => setTimeout(r, 4000)); // the plugin connects a few seconds after the server starts
      const files = textOf((await client.callTool({ name: 'figma_list_open_files', arguments: {} })).content);
      if (!files.includes(kit())) { await client.close(); this.log({ t: 'figma-bridge', ok: false, why: 'Kit not connected' }); return null; }
      // X1: the figma-doc bodies use top-level await and return; check the bridge runs that shape.
      const probe = textOf((await client.callTool({ name: 'figma_execute', arguments: { code: 'await Promise.resolve(); return 41 + 1;', fileKey: kit() } })).content);
      if (!/42/.test(probe)) { await client.close(); this.log({ t: 'figma-bridge', ok: false, why: 'probe failed' }); return null; }
      this.bridgeClient = client;
      this.log({ t: 'figma-bridge', ok: true });
      return client;
    } catch (e) {
      this.log({ t: 'figma-bridge', ok: false, why: String(e?.message ?? e).slice(0, 200) });
      return null;
    }
  }

  /** Runs a Plugin API body (top-level await, return) in the Kit. */
  async run(code, { description = 'Loom run', timeoutMs = 300000 } = {}) {
    const b = await this.bridge();
    if (b) {
      const t0 = Date.now();
      try {
        const r = await b.callTool({ name: 'figma_execute', arguments: { code, fileKey: kit(), timeout: Math.min(timeoutMs, 300000) } }, undefined, { timeout: timeoutMs });
        const text = textOf(r.content);
        const err = r.isError || /"error"\s*:/.test(text.slice(0, 200)) ? text.slice(0, 2000) : null;
        this.log({ t: 'figma-call', tool: 'figma_execute', via: 'bridge', ok: !err, ms: Date.now() - t0, costUsd: 0, chars: text.length });
        if (!err) return { ok: true, content: r.content, text: unwrapBridge(text), costUsd: 0, ms: Date.now() - t0, via: 'bridge' };
      } catch { this.bridgeClient = null; }
    }
    return this.relay('use_figma', { description, skillNames: 'resource:figma-use', code }, { timeoutMs });
  }

  /** A PNG of one node, saved to `file`. */
  async screenshot(nodeId, file) {
    const r = await this.relay('get_screenshot', { nodeId });
    if (!r.ok) return { ...r, file: null };
    // The Figma MCP answers with a short-lived image URL (or, older, the image itself).
    const img = Array.isArray(r.content) ? r.content.find((c) => c?.type === 'image' && c.data) : null;
    let bytes = img ? Buffer.from(img.data, 'base64') : null;
    if (!bytes) {
      const url = /"image_url"\s*:\s*"([^"]+)"/.exec(r.text)?.[1];
      if (url && /^https:\/\/www\.figma\.com\//.test(url)) {
        const res = await fetch(url).catch(() => null);
        if (res?.ok) bytes = Buffer.from(await res.arrayBuffer());
      }
    }
    if (!bytes) return { ...r, ok: false, error: 'Figma sent no image.', file: null };
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, bytes);
    return { ...r, file };
  }

  async close() { try { await this.bridgeClient?.close(); } catch { /* gone */ } this.bridgeClient = null; }
}

/** figma_execute wraps the return value as { result: ... } with metadata; give back the plain value. */
function unwrapBridge(text) {
  try { const j = JSON.parse(text); if (j && 'result' in j) return typeof j.result === 'string' ? j.result : JSON.stringify(j.result); } catch { /* not JSON */ }
  return text;
}

const figmaLink = (nodeId) => `https://www.figma.com/design/${kit()}/?node-id=${String(nodeId).replace(':', '-')}`;

module.exports = { FigmaExec, kit, setKit, figmaLink, textOf };
