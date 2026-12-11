import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { ThemeService } from './theme';
import { type Page, ProjectService } from './project';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSun, lucideMoon, lucideAppWindow, lucideBot, lucideChartLine, lucideCheck, lucideCircleDollarSign, lucideChevronDown, lucideCloudDownload, lucideFolderGit2, lucideGitBranch, lucideFolderOpen, lucideColumns2, lucideHouse, lucideLayers, lucideLayoutDashboard, lucideLayoutGrid, lucideMonitor, lucidePanelLeft, lucidePanelLeftClose, lucidePenTool, lucideRotateCw, lucideSearch, lucideShare2, lucideSquareTerminal, lucideWaypoints } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { SetupService } from './setup';
import { HlmBreadcrumbImports } from '@spartan-ng/helm/breadcrumb';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSeparatorImports } from '@spartan-ng/helm/separator';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { AgentService } from './agent';
import { T } from './content';
import { RouteService } from './route';
import { ChatPanel } from './screens/chat-panel';
import { Figma } from './screens/figma';
import { Learn } from './screens/learn';
import { Cost } from './screens/cost';
import { Sync } from './screens/sync';
import { GitService } from './git';
import { G, shortPath } from './git-content';
import { Compare } from './screens/compare';
import { Doctor } from './screens/doctor';
import { Preview } from './screens/preview';
import { Screens } from './screens/screens';
import { TerminalDock } from './screens/terminal-dock';
import { TerminalService } from './terminal';
import { Tickets } from './screens/tickets';
import { Today } from './screens/today';
import { WorkspaceView } from './screens/workspace-view';
import { RefreshBar } from './screens/refresh-bar';
import { RefreshService } from './refresh';
import { LoomStore } from './store';
import { NewFigma } from './new-figma';
import { NavState } from './nav-state';
import { buildScreens } from './screen-list';
import { RepoService, type StreamView, ago } from './streams';
import { WorkspaceService } from './workspace';
import { InsightsService } from './insights';

@Component({
  selector: 'loom-root',
  imports: [
    HlmBadgeImports, HlmBreadcrumbImports, HlmButtonImports, HlmPopoverImports, HlmSeparatorImports, HlmToasterImports, NgIcon,
    Today, Tickets, Screens, Preview, Compare, Doctor, Figma, Learn, Cost, Sync, WorkspaceView, RefreshBar, ChatPanel, TerminalDock, NewFigma],
  providers: [provideIcons({ lucideSun, lucideMoon, lucideAppWindow, lucideBot, lucideChartLine, lucideCheck, lucideCircleDollarSign, lucideChevronDown, lucideCloudDownload, lucideFolderGit2, lucideGitBranch, lucideFolderOpen, lucideColumns2, lucideHouse, lucideLayers, lucideLayoutDashboard, lucideLayoutGrid, lucideMonitor, lucidePanelLeft, lucidePanelLeftClose, lucidePenTool, lucideRotateCw, lucideSearch, lucideShare2, lucideSquareTerminal, lucideWaypoints })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  protected readonly T = T;
  protected readonly store = inject(LoomStore);
  protected readonly terminal = inject(TerminalService);
  protected readonly refresh = inject(RefreshService);
  protected readonly route = inject(RouteService).route;
  protected readonly agent = inject(AgentService);
  protected readonly claudeWaits = computed(() => this.agent.waiting().length);
  /** In the order work really goes: what is on, the tickets, the screens, look at it, compare and pick. */
  protected readonly nav = [
    { page: 'today', label: T.nav.today, short: T.rail.today, icon: 'lucideHouse' },
    { page: 'tickets', label: T.nav.tickets, short: T.rail.tickets, icon: 'lucideLayers' },
    { page: 'screens', label: T.nav.screens, short: T.rail.screens, icon: 'lucideLayoutGrid' },
    { page: 'preview', label: T.nav.preview, short: T.rail.preview, icon: 'lucideAppWindow' },
    { page: 'compare', label: T.nav.compare, short: T.rail.compare, icon: 'lucideColumns2' },
    { page: 'workspace', label: T.nav.workspace, short: T.rail.workspace, icon: 'lucideLayoutDashboard' },
    { page: 'sync', label: T.nav.sync, short: T.rail.sync, icon: 'lucideGitBranch' },
    { page: 'figma', label: T.nav.figma, short: T.rail.figma, icon: 'lucidePenTool' },
    { page: 'learn', label: T.nav.learn, short: T.rail.learn, icon: 'lucideChartLine' },
    { page: 'cost', label: T.nav.cost, short: T.rail.cost, icon: 'lucideCircleDollarSign' },
  ] as const;
  /** The menu in three sections: the work, the Kit, and what Loom learns and costs. */
  // The menu is the project's (loom.project.json ui.pages): a section with no page left is not drawn.
  protected readonly projectSvc = inject(ProjectService);
  protected readonly theme = inject(ThemeService);
  protected readonly sections = computed(() => {
    const has = this.projectSvc.pages();
    const pick = (pages: string[]) => this.nav.filter((n) => pages.includes(n.page) && has.has(n.page as Page));
    return [
      { label: T.shell.work, items: pick(['today', 'tickets', 'screens', 'preview', 'compare', 'workspace', 'sync']) },
      { label: T.shell.kit, items: pick(['figma']) },
      { label: T.shell.insight, items: pick(['learn', 'cost']) },
    ].filter((g) => g.items.length);
  });
  protected readonly ws = inject(WorkspaceService);
  protected readonly repo = inject(RepoService);
  protected readonly navState = inject(NavState);
  protected readonly git = inject(GitService);
  protected readonly G = G;
  protected readonly shortPath = shortPath;
  protected readonly otherProjects = computed(() => this.git.projects().filter((p) => p.path !== this.setup.state()?.repo));
  protected readonly ago = ago;
  private readonly insights = inject(InsightsService);

  /** Counts on the menu: each says what waits behind that page. */
  protected readonly counts = computed<Record<string, number>>(() => ({
    today: this.claudeWaits(),
    tickets: this.ws.tickets().filter((t) => t.blocking.length).length,
    compare: this.ws.tickets().reduce((n, t) => n + t.ideasOpen.length, 0),
    sync: this.git.brief()?.ahead ?? 0,
  }));
  protected readonly recent = computed(() =>
    this.navState.recent().map((k) => this.ws.tickets().find((t) => t.key === k)).filter((t) => !!t).slice(0, 5));
  protected readonly deployedAgo = computed(() => ago(this.repo.status()?.deployedAt));

  // Find: tickets by key or title, screens by name or address.
  protected readonly q = signal('');
  private readonly resetActive = effect(() => { this.q(); untracked(() => this.active.set(0)); });
  private readonly screens = computed(() => buildScreens(this.ws.tickets()));
  protected readonly found = computed(() => {
    const term = this.q().trim().toLowerCase();
    if (!term) return null;
    const tickets = this.ws.tickets().filter((t) => t.key.toLowerCase().includes(term) || t.title.toLowerCase().includes(term)).slice(0, 6)
      .map((t) => ({ href: `#/tickets/${t.key}`, title: `${t.key} ${t.title}`, kind: T.nav.tickets }));
    const screens = this.screens().filter((s) => s.name.toLowerCase().includes(term) || s.pattern.toLowerCase().includes(term)).slice(0, 4)
      .map((s) => ({ href: `#/screens/${s.id}`, title: s.name, kind: T.nav.screens }));
    return [...tickets, ...screens];
  });

  // Space rules (docs/space-rules.md): pages where the content is the point get the room.
  protected readonly contentFirst = computed(() => ['preview', 'compare'].includes(this.route().page));
  private readonly width = signal(window.innerWidth);
  /** Claude lies over the page where the content is the point, or when the window is too narrow to share. */
  protected readonly chatOverlay = computed(() => this.contentFirst() || this.width() < 1500 || this.store.focus());
  /** The menu folds to icons when the window is narrow or the page is content first (Preview, Compare),
   *  unless the designer chose; the choice is kept. */
  private readonly sidePick = signal<'open' | 'folded' | null>((localStorage.getItem('loom.side') as 'open' | 'folded' | null) ?? null);
  protected readonly folded = computed(() => (this.sidePick() ?? (this.width() < 1200 || this.contentFirst() ? 'folded' : 'open')) === 'folded');
  protected toggleSide(): void {
    const next = this.folded() ? 'open' : 'folded';
    this.sidePick.set(next);
    localStorage.setItem('loom.side', next);
  }
  protected unfoldAndFind(): void {
    this.sidePick.set('open');
    localStorage.setItem('loom.side', 'open');
    setTimeout(() => (document.getElementById('loom-find') as HTMLInputElement | null)?.focus());
  }

  constructor() {
    const onResize = () => this.width.set(window.innerWidth);
    window.addEventListener('resize', onResize);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', onResize));
    // "/" jumps to Find from anywhere, unless someone is typing.
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || el?.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      const box = document.getElementById('loom-find') as HTMLInputElement | null;
      if (box) box.focus(); else this.unfoldAndFind();
    };
    window.addEventListener('keydown', onKey);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('keydown', onKey));
    // Control + ` opens and hides the terminal from anywhere, also while typing in it (the terminal leaves this key to us).
    const onTerm = (e: KeyboardEvent) => { if (e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '`' || e.code === 'Backquote')) { e.preventDefault(); this.terminal.toggle(); } };
    window.addEventListener('keydown', onTerm);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('keydown', onTerm));
    // Every page opened, kept on this machine for the Learn page.
    effect(() => { const r = this.route(); untracked(() => this.insights.log('page', { page: r.page, id: !!r.id })); });
    // A little after start, when nothing else is loading, get the first terminal ready.
    const warmTimer = setTimeout(() => this.terminal.warm(), 2500);
    inject(DestroyRef).onDestroy(() => clearTimeout(warmTimer));
    void this.ws.load();
    void this.repo.load();
    void this.navState.checkMachine();
  }

  protected go(href: string): void {
    this.q.set('');
    window.location.hash = href;
    this.closeOnMobile();
  }
  /** Up and down move through the results, Enter opens the one lit, Escape leaves. */
  protected readonly active = signal(0);
  protected findKey(e: KeyboardEvent, input: HTMLInputElement): void {
    const list = this.found() ?? [];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.length) this.active.set((this.active() + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
    } else if (e.key === 'Enter') {
      const pick = list[this.active()] ?? list[0];
      if (pick) this.go(pick.href);
    } else if (e.key === 'Escape') {
      this.q.set('');
      input.blur();
    }
  }
  protected openStream(s: StreamView): void {
    this.store.ask({
      key: `stream:${s.id}`, title: s.name,
      context: [`Stream: ${s.name} (${s.where})`, s.session ? `Another Claude session works on it: ${s.session}` : 'No session works on it now',
        s.last ? `Last change: ${s.last.subject.slice(0, 200)}` : ''].filter(Boolean).join('\n'),
    });
  }

  protected readonly setup = inject(SetupService);
  protected readonly projectName = computed(() => this.setup.state()?.repo?.split('/').filter(Boolean).pop() ?? T.rail.noProject);
  protected readonly pageIcon = computed(() => this.nav.find((n) => n.page === this.route().page)?.icon ?? 'lucideMonitor');
  protected readonly title = computed(() => (T.nav as Record<string, string>)[this.route().page] ?? T.nav.today);
  protected readonly sub = computed(() => this.route().id);

  protected closeOnMobile(): void {}
}
