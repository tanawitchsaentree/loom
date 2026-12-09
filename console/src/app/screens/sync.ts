import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown, lucideArrowUp, lucideCheck, lucideCopy, lucideLink, lucideSquareTerminal, lucideChevronDown, lucideCircleAlert, lucideCloudDownload, lucideExternalLink, lucideFolderOpen,
  lucideGitBranch, lucideGitCommitHorizontal, lucideGlobe, lucideLoaderCircle, lucideLock, lucideMonitor, lucideRotateCw, lucideShieldAlert, lucideUpload, lucideX,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { G } from '../git-content';
import { GitService, areaOf, type Dest, type FirstRun, type Hosts, type Mode, type Preview, type RepoChoice, type Remote, type Resolved, type Result } from '../git';
import { TerminalService } from '../terminal';
import { shortPath } from '../git-content';
import { headline, ago } from '../streams';

/** Sync: where the work is, pull, and the Push and Clone sheets (#/sync/push, #/sync/clone). */
@Component({
  selector: 'loom-sync',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({
    lucideArrowDown, lucideArrowUp, lucideCheck, lucideCopy, lucideLink, lucideSquareTerminal, lucideChevronDown, lucideCircleAlert, lucideCloudDownload, lucideExternalLink, lucideFolderOpen,
    lucideGitBranch, lucideGitCommitHorizontal, lucideGlobe, lucideLoaderCircle, lucideLock, lucideMonitor, lucideRotateCw, lucideShieldAlert, lucideUpload, lucideX,
  })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block min-h-full' },
  templateUrl: './sync.html',
})
export class Sync {
  protected readonly G = G;
  protected readonly git = inject(GitService);
  private readonly terminal = inject(TerminalService);
  readonly sheet = input<string | undefined>(undefined);
  protected readonly s = this.git.snap;
  protected readonly ago = ago;
  protected readonly headline = headline;
  protected readonly note = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly busy = signal('');

  // ── This machine ──
  protected readonly groups = computed(() => {
    const out = new Map<string, { area: string; files: { file: string; kind: string; staged: boolean }[] }>();
    for (const c of this.s()?.changes ?? []) {
      const a = areaOf(c.file);
      if (!out.has(a)) out.set(a, { area: a, files: [] });
      out.get(a)!.files.push(c);
    }
    return [...out.values()].sort((a, b) => b.files.length - a.files.length);
  });
  protected readonly kindCounts = computed(() => {
    const m: Record<string, number> = {};
    for (const c of this.s()?.changes ?? []) m[c.kind] = (m[c.kind] ?? 0) + 1;
    return Object.entries(m);
  });
  protected readonly openArea = signal<string | null>(null);
  protected readonly branchOpen = signal(false);
  protected readonly remoteOnly = computed(() => {
    const local = new Set((this.s()?.local ?? []).map((l) => l.name));
    return (this.s()?.remotes ?? []).flatMap((r) => r.branches.filter((b) => !local.has(b)).map((b) => `${r.name}/${b}`)).slice(0, 30);
  });
  protected readonly gateText = computed(() => {
    const g = this.s()?.gate;
    if (!g) return { tone: 'quiet', text: G.gateNone };
    if (g.sha !== this.s()?.head) return { tone: 'quiet', text: G.gateOld };
    return g.ok ? { tone: 'ok', text: G.gateOk(g.passed, g.total) } : { tone: 'bad', text: G.gateBad(g.passed, g.total) };
  });
  protected tagOf(r: Remote): { label: string; icon: string; tone: string } {
    if (r.kind === 'company') return { label: G.company, icon: 'lucideLock', tone: 'live' };
    if (r.public) return { label: G.public, icon: 'lucideGlobe', tone: 'need' };
    if (r.kind === 'local') return { label: G.local, icon: 'lucideMonitor', tone: 'quiet' };
    return { label: G.private, icon: 'lucideLock', tone: 'quiet' };
  }

  protected async switchTo(name: string): Promise<void> {
    this.branchOpen.set(false);
    this.busy.set('switch');
    try { this.say(await this.git.switchBranch(name)); } finally { this.busy.set(''); }
  }
  protected async pull(r: Remote): Promise<void> {
    if (!r.current) return;
    this.busy.set(`pull:${r.name}`);
    try { this.say(await this.git.pull(r.name, r.current.branch)); } finally { this.busy.set(''); }
  }
  private say(r: Result): void { this.note.set({ ok: r.ok, text: r.message }); }

  // ── Push sheet ──
  protected readonly dest = signal<Dest | null>(null);
  protected readonly newName = signal('');
  protected readonly existing = signal('');
  protected readonly pv = signal<Preview | null>(null);
  protected readonly pvLoading = signal(false);
  protected readonly confirming = signal(false);
  protected readonly pushed = signal<(Result & { preview?: Preview }) | null>(null);
  protected readonly modes: Mode[] = ['current', 'new', 'existing'];
  protected readonly destRemote = computed(() => (this.s()?.remotes ?? []).find((r) => r.name === this.dest()?.remote) ?? null);
  protected readonly fileGroups = computed(() => {
    const m = new Map<string, number>();
    for (const f of this.pv()?.files ?? []) m.set(areaOf(f.file), (m.get(areaOf(f.file)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  });
  private previewSeq = 0;

  constructor() {
    // Opening #/sync/push starts from the last destination of this project, else the branch's own remote.
    effect(() => {
      const sheet = this.sheet();
      const snap = this.s();
      untracked(() => {
        if (sheet !== 'push' || !snap?.ok || this.dest()) return;
        const last = snap.lastPush;
        const first = (snap.remotes ?? []).find((r) => last && r.name === last.remote) ?? this.git.primary();
        if (!first) return;
        const mode: Mode = last && last.remote === first.name ? last.mode : 'current';
        if (mode === 'new') this.newName.set(last?.branch || this.suggestName());
        if (mode === 'existing') this.existing.set(last?.branch ?? '');
        this.setDest({ remote: first.name, mode });
      });
    });
  }
  protected openPush(r?: Remote): void {
    this.pushed.set(null);
    this.confirming.set(false);
    if (r) this.setDest({ remote: r.name, mode: this.dest()?.mode ?? 'current' });
    location.hash = '#/sync/push';
  }
  protected closeSheet(): void {
    this.dest.set(null);
    this.pv.set(null);
    this.confirming.set(false);
    this.pushed.set(null);
    this.picked.set(null);
    this.found.set(null);
    this.address.set('');
    this.clRes.set(null);
    location.hash = '#/sync';
  }
  private suggestName(): string { return `design/${(this.s()?.branch ?? 'work').replace(/^design\//, '')}-${new Date().toISOString().slice(5, 10)}`; }
  protected pickRemote(name: string): void { this.setDest({ ...(this.dest() ?? { mode: 'current' }), remote: name }); }
  protected pickMode(mode: Mode): void {
    if (mode === 'new' && !this.newName()) this.newName.set(this.suggestName());
    this.setDest({ ...(this.dest() ?? { remote: '' }), mode });
  }
  protected setNew(v: string): void { this.newName.set(v); this.refresh(); }
  protected setExisting(v: string): void { this.existing.set(v); this.refresh(); }
  private setDest(d: Dest): void { this.dest.set(d); this.confirming.set(false); this.refresh(); }
  private full(): Dest | null {
    const d = this.dest();
    if (!d?.remote) return null;
    return { remote: d.remote, mode: d.mode, branch: d.mode === 'new' ? this.newName().trim() : d.mode === 'existing' ? this.existing() : undefined };
  }
  private refresh(): void {
    const d = this.full();
    if (!d) return;
    const seq = ++this.previewSeq;
    this.pvLoading.set(true);
    void this.git.preview(d).then((p) => { if (seq === this.previewSeq) { this.pv.set(p); this.pvLoading.set(false); } });
  }
  protected async pushNow(): Promise<void> {
    const d = this.full();
    if (!d) return;
    this.busy.set('push');
    try {
      const r = await this.git.push(d);
      this.pushed.set(r);
      this.confirming.set(false);
      if (r.preview) this.pv.set(r.preview);
    } finally { this.busy.set(''); }
  }

  // ── Clone sheet: paste an address first; the lists are second ──
  protected readonly hosts = signal<Hosts | null>(null);
  protected readonly address = signal('');
  protected readonly found = signal<Resolved | null>(null);
  protected readonly resolving = signal(false);
  protected readonly listOpen = signal(false);
  protected readonly host = signal<'github' | 'company'>('company');
  protected readonly q = signal('');
  protected readonly repos = signal<RepoChoice[]>([]);
  protected readonly reposMsg = signal('');
  protected readonly reposLoading = signal(false);
  protected readonly picked = signal<{ url: string; name: string } | null>(null);
  protected readonly already = signal<string[]>([]);
  protected readonly parent = signal('~/Downloads');
  protected readonly folderName = signal('');
  protected readonly clRes = signal<Result | null>(null);
  protected readonly copied = signal('');
  private clSeq = 0;
  private resolveSeq = 0;
  private resolveTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly openClone = effect(() => {
    if (this.sheet() !== 'clone') return;
    untracked(() => {
      if (!this.hosts()) void this.checkHosts();
      setTimeout(() => (document.querySelector('[data-clone-address]') as HTMLInputElement | null)?.focus(), 60);
    });
  });
  protected async checkHosts(): Promise<void> {
    const h = await this.git.hosts();
    this.hosts.set(h);
    if (!h.company && h.github) this.host.set('github');
    if (this.found()?.needs) this.lookUp();
  }
  /** Which host a connection step is needed for, now: the address needs it, or the open list does. */
  protected readonly needHost = computed<'github' | 'company' | null>(() => {
    const h = this.hosts();
    if (!h) return null;
    const f = this.found();
    if (f && !f.ok && f.needs) return f.needs;
    if (this.listOpen() && !h[this.host()]) return this.host();
    return null;
  });
  protected setAddress(v: string): void {
    this.address.set(v);
    if (this.resolveTimer) clearTimeout(this.resolveTimer);
    this.resolveTimer = setTimeout(() => this.lookUp(), 450);
  }
  protected lookUp(): void {
    const v = this.address().trim();
    if (!v) { this.found.set(null); this.picked.set(null); return; }
    const seq = ++this.resolveSeq;
    this.resolving.set(true);
    void this.git.resolve(v).then((r) => {
      if (seq !== this.resolveSeq) return;
      this.resolving.set(false);
      this.found.set(r);
      if (r.ok && r.url && r.name) void this.pick(r.url, r.name);
      else this.picked.set(null);
    });
  }
  protected setHost(h: 'github' | 'company'): void { this.host.set(h); this.loadRepos(); }
  protected toggleList(): void { this.listOpen.set(!this.listOpen()); if (this.listOpen()) this.loadRepos(); }
  protected setQ(v: string): void { this.q.set(v); this.loadRepos(); }
  private loadRepos(): void {
    const h = this.host();
    const seq = ++this.clSeq;
    this.reposLoading.set(true);
    void this.git.repos(h, this.q()).then((r) => {
      if (seq !== this.clSeq) return;
      this.repos.set(r.repos);
      this.reposMsg.set(r.ok ? '' : r.message ?? '');
      this.reposLoading.set(false);
    });
  }
  protected async pick(url: string, name: string): Promise<void> {
    const n = name.split('/').pop()?.replace(/\.git$/, '') ?? '';
    this.picked.set({ url, name });
    this.folderName.set(n);
    this.clRes.set(null);
    this.already.set(await this.git.find(url));
  }
  protected pickFromList(r: RepoChoice): void {
    this.address.set(r.url);
    this.found.set({ ok: true, host: this.host(), name: r.name, url: r.url, visibility: r.visibility, description: r.description, defaultBranch: '' });
    void this.pick(r.url, r.name);
    void this.git.resolve(r.url).then((x) => { if (x.ok && this.picked()?.url === r.url) this.found.set(x); });
  }
  protected async chooseParent(): Promise<void> { const p = await this.git.pickParent(); if (p) this.parent.set(p); }
  protected async cloneNow(): Promise<void> {
    const p = this.picked();
    if (!p) return;
    this.busy.set('clone');
    try {
      const r = await this.git.clone({ url: p.url, parent: this.parent(), name: this.folderName() });
      this.clRes.set(r);
      if (r.ok && r.dest) {
        // The new project's first steps show on Sync after Loom opens it.
        localStorage.setItem('loom.firstRun', r.dest);
        setTimeout(() => { location.hash = '#/sync'; location.reload(); }, 900);
      }
    } finally { this.busy.set(''); }
  }
  protected openExisting(dir: string): void { void this.git.useProject(dir); }
  protected async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.copied.set(text);
    setTimeout(() => this.copied.set(''), 1200);
  }
  protected runInTerminal(cmd: string): void { this.terminal.run(cmd); }
  /** The commands for connecting a host, never with a token in them. */
  protected readonly ghCommand = computed(() => (this.hosts()?.githubState === 'no-gh' ? 'brew install gh && gh auth login' : 'gh auth login'));
  protected readonly tokenCommand = 'pbpaste > ~/.github_enterprise_pat && chmod 600 ~/.github_enterprise_pat';
  protected readonly tokenPage = 'https://github.developer.allianz.io/settings/tokens';

  // ── First steps of a project that was just cloned ──
  protected readonly first = signal<FirstRun | null>(null);
  protected readonly firstConfirm = signal('');
  private readonly loadFirst = effect(() => {
    const snap = this.s();
    untracked(() => {
      if (!snap?.ok || this.first() || localStorage.getItem('loom.firstRun') !== snap.repo) return;
      void this.git.firstRun().then((f) => this.first.set(f));
    });
  });
  protected runFirst(cmd: string): void { this.firstConfirm.set(''); this.terminal.run(cmd); }
  protected doneFirst(): void { localStorage.removeItem('loom.firstRun'); this.first.set(null); }
  protected readonly clonePath = computed(() => `${this.parent().replace(/\/+$/, '')}/${this.folderName()}`);
  /** ~/Downloads/... with the middle cut when long; the full path goes in the title. */
  protected shortPath(p: string): string { return shortPath(p); }
  protected readonly projectName = computed(() => this.s()?.repo?.split('/').filter(Boolean).pop() ?? '');
  protected since(iso: string): string {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    return ago(iso);
  }
  protected shortDate(iso: string): string { return iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''; }
}
