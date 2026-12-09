// What the scripts know about this project: project.config.json at the repo root, written by
// `npm run setup`. Every script reads it here, so no script carries a URL, a Figma key or a page
// list of its own.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = join(ROOT, 'project.config.json');

export function project() {
  const cfg = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
  return {
    name: cfg.name ?? 'prototype',
    deployedUrl: (cfg.prototype?.deployedUrl ?? '').replace(/\/$/, ''),
    localUrl: (cfg.prototype?.localUrl ?? 'http://localhost:4200').replace(/\/$/, ''),
    /** Pages every browser check opens, relative to the app root (no leading slash). */
    pages: cfg.prototype?.pages ?? ['home', 'records', 'records/rec-001'],
    figma: cfg.figma ?? {},
    raw: cfg
  };
}

/** The base path of the deployed link ('/my-prototype/'), '/' when it is served at the root. */
export function basePath() {
  const url = project().deployedUrl;
  if (!url) return '/';
  try {
    const p = new URL(url).pathname;
    return p.endsWith('/') ? p : `${p}/`;
  } catch {
    return '/';
  }
}
