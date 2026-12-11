// Loom's own checks, put into any repo (2026-12-11): the designer's checks used to live only in one
// prototype. electron/checks/*.mjs are generic (no project names): scan (the whole repo, at most 5 things
// to look at), escape-hatches (counts eslint-disable, ts-ignore, skipped tests ... so none is added
// quietly), where (every page a word could mean). Installing copies them to scripts/loom/, adds npm
// scripts, ignores .scan/, records the first escape-hatch count, and adds a commit hook only when the
// repo has none. It never edits an existing hook.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, 'checks');
const FILES = ['scan.mjs', 'escape-hatches.mjs', 'where.mjs'];

function installed(repo) {
  return fs.existsSync(path.join(repo, 'scripts/loom/escape-hatches.mjs'));
}

function install(repo) {
  const done = [];
  const dest = path.join(repo, 'scripts/loom');
  fs.mkdirSync(dest, { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(SRC, f), path.join(dest, f));
  done.push('Copied scan, escape-hatches and where to scripts/loom/.');

  const pj = path.join(repo, 'package.json');
  if (fs.existsSync(pj)) {
    const pkg = JSON.parse(fs.readFileSync(pj, 'utf8'));
    pkg.scripts = { ...(pkg.scripts ?? {}), 'loom:scan': 'node scripts/loom/scan.mjs', 'loom:hatches': 'node scripts/loom/escape-hatches.mjs', 'loom:where': 'node scripts/loom/where.mjs' };
    fs.writeFileSync(pj, JSON.stringify(pkg, null, 2) + '\n');
    done.push('Added npm run loom:scan, loom:hatches and loom:where.');
  }

  const gi = path.join(repo, '.gitignore');
  const ignore = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  if (!/^\/?\.scan\/?$/m.test(ignore)) { fs.writeFileSync(gi, ignore + (ignore.endsWith('\n') || !ignore ? '' : '\n') + '\n# Loom repo scan (local only)\n/.scan\n'); done.push('Ignored .scan/ in git.'); }

  execFileSync(process.execPath, [path.join(dest, 'escape-hatches.mjs'), '--accept', 'first count, when Loom added its checks'], { cwd: repo, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'ignore' });
  done.push('Counted the exits past checks that exist today; from now on a new one needs a reason.');

  const hooksPath = (() => { try { return execFileSync('git', ['-C', repo, 'config', 'core.hooksPath'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
  const hasHook = hooksPath || fs.existsSync(path.join(repo, '.husky')) || fs.existsSync(path.join(repo, '.git/hooks/pre-commit'));
  if (!hasHook) {
    const hook = path.join(repo, '.githooks/pre-commit');
    fs.mkdirSync(path.dirname(hook), { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\n# Added by Loom: a commit stops when an exit past a check is added without a reason.\nnode scripts/loom/escape-hatches.mjs || exit 1\n', { mode: 0o755 });
    execFileSync('git', ['-C', repo, 'config', 'core.hooksPath', '.githooks']);
    done.push('Added a commit hook (.githooks/pre-commit) that runs the escape-hatch check.');
  } else {
    done.push('The repo already has a commit hook; Loom left it as it is.');
  }
  return { ok: true, done };
}

module.exports = { install, installed };
