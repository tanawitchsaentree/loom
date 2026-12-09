import { Injectable, NgZone, computed, inject, signal } from '@angular/core';

// Where the work is (electron/git.cjs, docs/git.md): this machine, and every remote named by what it is.
// The main process fetches in the background; the window asks again when it comes back into focus.

export interface FileChange { file: string; kind: 'changed' | 'new' | 'deleted' | 'renamed' | 'conflict'; staged: boolean }
export interface Ahead { branch: string; ahead: number; behind: number }
export interface Remote {
  name: string; url: string; host: string; slug: string | null; kind: 'company' | 'github' | 'local' | 'other'; public: boolean; label: string; web: string | null;
  branches: string[]; defaultBranch: string; current: Ahead | null; main: Ahead | null; tracked: boolean;
  fetch: { at: string; ok: boolean; message: string } | null;
}
export interface GitCommit { sha: string; date: string; subject: string }
export interface WorkspaceOnRemotes {
  versions: { ticket: string; version: number; status: string; tag: string | null; commit: string; on: Record<string, { commit: boolean; tag: boolean | null }> }[];
  ideas: { ticket: string; title: string; branch: string; status: string; on: Record<string, boolean> }[];
}
export interface Snapshot {
  repo: string; ok: boolean; branch?: string; head?: string; upstream?: string; changes?: FileChange[];
  local?: { name: string; upstream: string; date: string }[]; remotes?: Remote[]; commits?: GitCommit[];
  workspace?: WorkspaceOnRemotes | null; gate?: { sha: string; ok: boolean; passed: number; total: number; at: string } | null;
  lastPush?: { remote: string; mode: Mode; branch: string } | null; busy?: string | null; fetchedAt?: string | null;
}
export type Mode = 'current' | 'new' | 'existing';
export interface Dest { remote: string; mode: Mode; branch?: string }
export interface Preview {
  ok: boolean; message?: string; remote: Remote; branch: string; mode: Mode; exists: boolean; commits: GitCommit[]; behind: number;
  files: { status: string; file: string }[]; guard: { file: string; line?: number; why: string }[]; dirty: number;
  gate: { ok: boolean; passed: number; total: number; at: string; current: boolean } | null; blocked: boolean; why: string;
}
export interface Result { ok: boolean; message: string; link?: string | null; pr?: boolean; dest?: string; snapshot?: Snapshot }
export interface RepoChoice { name: string; description: string; visibility: string; updatedAt: string; url: string }
export interface Progress { what: 'push' | 'clone'; phase: string; pct: number }
export interface Hosts { github: boolean; githubState: 'ok' | 'missing' | 'no-gh'; company: boolean; companyState: 'ok' | 'missing' | 'invalid' | 'unreachable'; tokenOpen: boolean }
export interface Resolved { ok: boolean; message?: string; needs?: '' | 'github' | 'company'; host?: 'github' | 'company' | 'local' | 'other'; name?: string; url?: string; defaultBranch?: string; visibility?: string; description?: string }
export interface FirstRun { dir: string; install: string | null; start: string | null; loomProject: boolean; claude: boolean }

type Bridge = {
  projects(): Promise<{ current: string; fromEnv: boolean; list: { path: string; at: string | null }[] }>;
  useProject(dir: string): Promise<{ ok: boolean; message?: string }>;
  git: {
    snapshot(): Promise<Snapshot>; fetch(): Promise<Snapshot>; focus(): Promise<Snapshot>;
    pull(remote: string, branch: string): Promise<Result>; switchBranch(name: string): Promise<Result>;
    preview(d: Dest): Promise<Preview>; push(d: Dest): Promise<Result & { preview?: Preview }>;
    hosts(): Promise<Hosts>; repos(host: string, q: string): Promise<{ ok: boolean; message?: string; repos: RepoChoice[] }>;
    resolve(input: string): Promise<Resolved>; firstRun(): Promise<FirstRun | null>;
    find(url: string): Promise<string[]>; pickParent(): Promise<string | null>;
    clone(p: { url: string; parent: string; name?: string; use?: boolean }): Promise<Result>;
    onEvent(cb: (ev: { t: string; snapshot?: Snapshot } & Partial<Progress>) => void): () => void;
  };
};
const bridge = (): Bridge | undefined => (window as unknown as { loom?: Bridge }).loom;

/** Group changed files by the part of the project they are in, so a long list reads at a glance. */
export function areaOf(file: string): string {
  if (/^src\/app\/features\//.test(file)) return 'Screens';
  if (/^src\//.test(file)) return 'App code';
  if (/^public\/workspace\//.test(file)) return 'Workspace';
  if (/^public\//.test(file)) return 'Data and pictures';
  if (/^docs\//.test(file) || /\.md$/.test(file)) return 'Docs';
  if (/^scripts\/|^tools\//.test(file)) return 'Scripts';
  return 'Other';
}

@Injectable({ providedIn: 'root' })
export class GitService {
  private readonly zone = inject(NgZone);
  readonly available = !!bridge()?.git;
  readonly snap = signal<Snapshot | null>(null);
  readonly fetching = signal(false);
  readonly progress = signal<Progress | null>(null);
  readonly projects = signal<{ path: string; at: string | null }[]>([]);

  /** One line for the menu card: branch, then what waits to go and to come. */
  readonly brief = computed(() => {
    const s = this.snap();
    if (!s?.ok) return null;
    const r = this.pushTarget();
    return { branch: s.branch ?? '', ahead: r?.current?.ahead ?? 0, behind: r?.current?.behind ?? 0, changes: s.changes?.length ?? 0, remote: r?.label ?? '' };
  });
  /**
   * The remote the designer pushes to, for the menu's count: the last destination they pushed to,
   * else origin, else the tracked one. The gap to every other remote (Company GitHub can be hundreds
   * behind) stays on the Sync page, so the menu never reads as an alarm.
   */
  readonly pushTarget = computed<Remote | null>(() => {
    const s = this.snap();
    const rs = s?.remotes ?? [];
    const last = s?.lastPush?.remote;
    return rs.find((r) => last && r.name === last) ?? rs.find((r) => r.name === 'origin') ?? this.primary();
  });
  /** The remote this branch tracks, else the company one, else the first. */
  readonly primary = computed<Remote | null>(() => {
    const rs = this.snap()?.remotes ?? [];
    const up = this.snap()?.upstream ?? '';
    return rs.find((r) => up.startsWith(`${r.name}/`)) ?? rs.find((r) => r.kind === 'company') ?? rs[0] ?? null;
  });

  constructor() {
    const b = bridge();
    if (!b?.git) return;
    b.git.onEvent((ev) => this.zone.run(() => {
      if (ev.t === 'snapshot' && ev.snapshot) { this.snap.set(ev.snapshot); this.fetching.set(false); }
      if (ev.t === 'busy') this.fetching.set(true);
      if (ev.t === 'progress') this.progress.set({ what: ev.what as Progress['what'], phase: String(ev.phase ?? ''), pct: Number(ev.pct ?? 0) });
    }));
    window.addEventListener('focus', () => void this.focus());
    void this.load();
  }

  async load(): Promise<void> {
    const b = bridge();
    if (!b?.git) return;
    this.snap.set(await b.git.snapshot());
    this.projects.set((await b.projects()).list);
  }
  async fetch(): Promise<void> {
    const b = bridge();
    if (!b?.git) return;
    this.fetching.set(true);
    try { this.snap.set(await b.git.fetch()); } finally { this.fetching.set(false); }
  }
  private async focus(): Promise<void> { const b = bridge(); if (b?.git) this.snap.set(await b.git.focus()); }
  async pull(remote: string, branch: string): Promise<Result> {
    const r = await bridge()!.git.pull(remote, branch);
    if (r.snapshot) this.snap.set(r.snapshot);
    return r;
  }
  async switchBranch(name: string): Promise<Result> {
    const r = await bridge()!.git.switchBranch(name);
    if (r.snapshot) this.snap.set(r.snapshot);
    return r;
  }
  preview(d: Dest): Promise<Preview> { return bridge()!.git.preview(d); }
  async push(d: Dest): Promise<Result & { preview?: Preview }> {
    this.progress.set(null);
    try {
      const r = await bridge()!.git.push(d);
      if (r.snapshot) this.snap.set(r.snapshot);
      return r;
    } finally { this.progress.set(null); }
  }
  hosts() { return bridge()!.git.hosts(); }
  resolve(input: string) { return bridge()!.git.resolve(input); }
  firstRun() { return bridge()!.git.firstRun(); }
  repos(host: string, q: string) { return bridge()!.git.repos(host, q); }
  find(url: string) { return bridge()!.git.find(url); }
  pickParent() { return bridge()!.git.pickParent(); }
  async clone(p: { url: string; parent: string; name?: string }): Promise<Result> {
    this.progress.set(null);
    try { return await bridge()!.git.clone(p); } finally { this.progress.set(null); }
  }
  async useProject(dir: string): Promise<boolean> {
    const r = await bridge()!.useProject(dir);
    if (r.ok) location.reload();
    return r.ok;
  }
}
