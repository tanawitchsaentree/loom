// Versions and ideas through the prototype's own proto:version commands (docs/ux/prototype-versions.md),
// run by Loom so nobody copies commands. Every change is committed (versions.json is the record; the
// tag or branch is made by the command). Nothing here leaves the machine: publishing a version link or
// deploying the main link goes through the Claude room and its outward card, never from here.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const run = (cmd, args, cwd, env = {}) => new Promise((resolve) => {
  execFile(cmd, args, { cwd, env: { ...process.env, ...env }, timeout: 240000, maxBuffer: 16 * 1024 * 1024 }, (err, out, errOut) =>
    resolve({ ok: !err, out: String(out ?? ''), err: String(errOut ?? ''), code: err?.code ?? 0 }));
});
const git = (repo, args) => run('git', args, repo);
const node = (repo, args) => run(process.execPath, args, repo, { ELECTRON_RUN_AS_NODE: '1' });
/** The command's own refusal ("proto:version: ..."), in its words. */
const why = (r) => (r.err.match(/proto:version: (.*)/)?.[1] ?? r.err.trim().split('\n').filter(Boolean).pop() ?? r.out.trim().split('\n').pop() ?? 'It did not run.').slice(0, 400);
const registry = (repo) => { try { return JSON.parse(fs.readFileSync(path.join(repo, 'public', 'workspace', 'versions.json'), 'utf8')); } catch { return { versions: [], proposals: [] }; } };

class Versions {
  /** proto:version, then commit what it wrote (the repo's rule: every change is committed). */
  async act(repo, args, message) {
    if (!repo || !fs.existsSync(path.join(repo, 'scripts', 'proto-version.mjs'))) return { ok: false, message: 'This project has no proto:version script.' };
    const r = await node(repo, [path.join('scripts', 'proto-version.mjs'), ...args]);
    if (!r.ok) return { ok: false, message: why(r) };
    const add = await git(repo, ['add', 'public/workspace/versions.json']);
    const staged = (await git(repo, ['diff', '--cached', '--name-only'])).out.trim();
    let commit = '';
    if (add.ok && staged) {
      const c = await git(repo, ['commit', '-m', message]);
      if (!c.ok) return { ok: false, message: `It ran, but the commit was stopped: ${(c.err || c.out).trim().split('\n').slice(-3).join(' ')}`, out: r.out };
      commit = (await git(repo, ['rev-parse', '--short', 'HEAD'])).out.trim();
    }
    return { ok: true, message: r.out.trim().split('\n').filter((l) => !l.startsWith('[workspace]')).pop() ?? 'Done.', commit, out: r.out };
  }

  async freeze(repo, { key, summary, status, decidedBy }) {
    const k = String(key).toUpperCase();
    const s = String(summary ?? '').trim();
    if (!s) return { ok: false, message: 'Say in one line what this version shows.' };
    const args = ['freeze', k, '--summary', s, '--status', status === 'Final' ? 'Final' : 'Presented'];
    if (status === 'Final') {
      if (!String(decidedBy ?? '').trim()) return { ok: false, message: 'Final needs who agreed it.' };
      args.push('--decided-by', String(decidedBy).trim());
    }
    const r = await this.act(repo, args, `chore: ${k} freeze as ${status === 'Final' ? 'Final' : 'Presented'}: ${s}`);
    if (!r.ok) return r;
    const v = registry(repo).versions.filter((x) => x.ticket === k).at(-1);
    return { ...r, version: v?.version, tag: v?.tag, status: v?.status };
  }

  async propose(repo, { key, title, source }) {
    const k = String(key).toUpperCase();
    const t = String(title ?? '').trim();
    if (!t) return { ok: false, message: 'Give the idea a title.' };
    const args = ['propose', k, t, ...(String(source ?? '').trim() ? ['--source', String(source).trim()] : [])];
    const r = await this.act(repo, args, `chore: ${k} propose idea: ${t}`);
    if (!r.ok) return r;
    const p = registry(repo).proposals.filter((x) => x.ticket === k).at(-1);
    return { ...r, id: p?.id, branch: p?.branch };
  }

  /** What a merge would bring, before it happens: commits, files, and any file both sides changed. */
  async mergePreview(repo, id) {
    const p = registry(repo).proposals.find((x) => x.id === id);
    if (!p) return { ok: false, message: `No idea ${id}.` };
    if (p.status !== 'open') return { ok: false, message: `${id} is already ${p.status}.` };
    if (!p.branch) return { ok: true, id, branch: null, commits: [], files: [], conflicts: [], blocked: '' };
    const branch = (await git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim();
    const dirty = (await git(repo, ['status', '--porcelain', '--untracked-files=no'])).out.split('\n').filter((l) => l && !l.includes('local_app_data'));
    const commits = (await git(repo, ['log', '--oneline', `main..${p.branch}`])).out.trim().split('\n').filter(Boolean);
    const files = (await git(repo, ['diff', '--stat=200', `main...${p.branch}`])).out.trim().split('\n').filter(Boolean);
    const tree = await git(repo, ['merge-tree', '--write-tree', '--name-only', 'main', p.branch]);
    const conflicts = tree.ok ? [] : tree.out.split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !/^Auto-merging|^CONFLICT/.test(l));
    const blocked = branch !== 'main' ? 'Switch the project to main first (Sync).' : dirty.length ? `main has ${dirty.length} uncommitted change${dirty.length === 1 ? '' : 's'}; commit them first.` : conflicts.length ? 'Both sides changed the same files; ask Claude to bring the idea up to date first.' : '';
    return { ok: true, id, title: p.title, branch: p.branch, commits, files, conflicts, blocked };
  }

  async merge(repo, { id, decidedBy }) {
    const pre = await this.mergePreview(repo, id);
    if (!pre.ok) return pre;
    if (pre.blocked) return { ok: false, message: pre.blocked };
    const args = ['merge', id, ...(String(decidedBy ?? '').trim() ? ['--decided-by', String(decidedBy).trim()] : [])];
    return this.act(repo, args, `chore: merge idea ${id} into main`);
  }

  async reject(repo, { id, reason }) {
    const r = String(reason ?? '').trim();
    if (!r) return { ok: false, message: 'Say why, in one line.' };
    return this.act(repo, ['reject', id, '--reason', r], `chore: reject idea ${id}: ${r}`);
  }
}

module.exports = { Versions };
