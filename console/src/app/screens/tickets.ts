import { VersionActions } from './version-actions';
import { copyText } from '../clipboard';
import { decideTask, feedbackTask, provisional, questionsText, undecided } from '../decisions';
import { RefreshChip } from './refresh-chip';
import { TicketDocs } from './ticket-docs';
import { RefreshService } from '../refresh';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Brand } from '../brand';
import { NavState } from '../nav-state';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBot, lucideChevronDown, lucideChevronRight, lucideCircleAlert, lucideCircleCheck, lucideClock, lucideCopy, lucideFileText, lucideFlag, lucideFolder, lucideGitBranch, lucideHistory, lucideHourglass, lucideKanban, lucideLayoutGrid, lucideList, lucideLock, lucideMessageSquare, lucidePlay, lucideRotateCw, lucideSearch, lucideTicket, lucideTriangleAlert, lucideFileStack, lucideShield, lucideLandmark, lucideGauge, lucideCircleDashed, lucideSend, lucideBadgeCheck, lucideTarget, lucideExternalLink, lucideRoute, lucideEye, lucideCircleDollarSign, lucideLayoutDashboard, lucideCheck, lucideEllipsis } from '@ng-icons/lucide';
import { type Flow, flowCase, parseJourney } from '../flows';
import { type Graph, fromJourney, mermaidBlock, parseMermaid } from '../flowgraph';
import { FlowV2 } from './flow-v2';
import { FlowMap } from './flow-map';
import { type Domain, FlowV2Service, merged } from '../flow-v2';
import { IdeasService } from '../ideas';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { toast } from 'ngx-sonner';
import { T } from '../content';
import { CostService, kindLabel, usd } from '../cost';
import { CostStrip } from './cost-strip';
import { LoomStore } from '../store';
import { COMMANDS, type PlanPoint, type TicketView, WorkspaceService, cleanTitle, standing } from '../workspace';

type Filter = 'all' | 'decide' | 'none' | 'final';
type Tab = 'flow' | 'decide' | 'versions' | 'ideas' | 'changes' | 'docs' | 'cost';
const FILTERS: Record<Filter, (t: TicketView) => boolean> = {
  all: () => true,
  decide: (t) => t.blocking.length > 0 || t.ideasOpen.length > 0,
  none: (t) => !t.latest,
  final: (t) => !!t.final,
};

@Component({
  selector: 'loom-tickets',
  imports: [
    HlmAlertImports, HlmBadgeImports, HlmButtonImports, HlmDialogImports, HlmEmptyImports, HlmInputImports,
    HlmPopoverImports, HlmToggleGroupImports, NgIcon, FlowV2, FlowMap, Brand, CostStrip, RefreshChip, TicketDocs, VersionActions,
  ],
  providers: [provideIcons({ lucideBot, lucideChevronDown, lucideChevronRight, lucideCircleAlert, lucideCircleCheck, lucideClock, lucideCopy, lucideFileText, lucideFlag, lucideFolder, lucideGitBranch, lucideHistory, lucideHourglass, lucideKanban, lucideLayoutGrid, lucideList, lucideLock, lucideMessageSquare, lucidePlay, lucideRotateCw, lucideSearch, lucideTicket, lucideTriangleAlert, lucideFileStack, lucideShield, lucideLandmark, lucideGauge, lucideCircleDashed, lucideSend, lucideBadgeCheck, lucideTarget, lucideExternalLink, lucideRoute, lucideEye, lucideCircleDollarSign, lucideLayoutDashboard, lucideCheck, lucideEllipsis })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  templateUrl: './tickets.html',
})
export class Tickets {
  protected readonly cost = inject(CostService);
  protected readonly refresh = inject(RefreshService);
  protected readonly usd = usd;
  protected readonly kindLabel = kindLabel;
  protected readonly sumUsd = (a: number, r: { usd: number }) => a + r.usd;
  readonly id = input<string>();
  protected readonly ws = inject(WorkspaceService);
  protected readonly store = inject(LoomStore);
  protected readonly T = T;
  protected readonly C = COMMANDS;
  protected readonly filters = Object.entries(T.tickets.f) as [Filter, string][];
  protected readonly show = signal<Filter>('all');
  protected readonly q = signal('');
  protected readonly freezeAs = signal<'Presented' | 'Final'>('Presented');
  protected readonly view = signal<'list' | 'board'>((localStorage.getItem('loom:tickets-view') as 'list' | 'board') ?? 'list');
  protected readonly tab = signal<Tab | null>(null);
  protected readonly tabs: Tab[] = ['flow', 'decide', 'versions', 'ideas', 'changes', 'docs', 'cost'];
  private readonly nav = inject(NavState);

  protected readonly list = computed(() => {
    const term = this.q().trim().toLowerCase();
    return this.ws.tickets().filter(FILTERS[this.show()]).filter((t) => !term || t.key.toLowerCase().includes(term) || t.title.toLowerCase().includes(term));
  });
  protected readonly picked = computed(() => {
    const all = this.ws.tickets();
    return all.find((t) => t.key === this.id());
  });
  /** The plan by sprint, in sprint order; points without a sprint last. */
  protected readonly sprints = computed(() => {
    const term = this.q().trim().toLowerCase();
    const pts = (this.ws.plan()?.points ?? []).filter((p) => !term || p.topic.toLowerCase().includes(term) || p.ux.some((u) => u.key.toLowerCase().includes(term) || u.title.toLowerCase().includes(term)));
    const m = new Map<string, PlanPoint[]>();
    for (const p of pts) { const k = p.sprint?.trim() || T.tickets.noSprint; m.set(k, [...(m.get(k) ?? []), p]); }
    const order = (k: string) => (k === T.tickets.noSprint ? 99 : parseInt(k, 10) || 50);
    const rank = (p: PlanPoint) => (p.priority === 'High' ? 0 : p.priority === 'Medium' ? 1 : 2);
    return [...m.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([sprint, points]) => ({ sprint, points: points.sort((a, b) => rank(a) - rank(b)) }));
  });
  protected readonly others = computed(() => this.list().filter((t) => !this.ws.planKeys().has(t.key)));
  protected readonly otherGroups = computed(() => {
    const m = new Map<string, TicketView[]>();
    for (const t of this.others()) m.set(t.module || 'Other', [...(m.get(t.module || 'Other') ?? []), t]);
    return [...m.entries()].map(([module, items]) => ({ module, items }));
  });
  protected readonly othersOpen = signal(false);
  protected readonly highCount = computed(() => (this.ws.plan()?.points ?? []).filter((p) => p.priority === 'High').length);
  protected readonly withoutUx = computed(() => (this.ws.plan()?.points ?? []).filter((p) => !p.ux.length).length);
  /** The panel: grouped by module, the ones that need a decision first inside each group. */
  protected readonly groups = computed(() => {
    const m = new Map<string, TicketView[]>();
    for (const t of this.list()) m.set(t.module || 'Other', [...(m.get(t.module || 'Other') ?? []), t]);
    return [...m.entries()].map(([module, items]) => ({ module, items: items.sort((a, b) => b.blocking.length - a.blocking.length) }));
  });
  protected readonly recentList = computed(() => this.nav.recent().map((k) => this.ws.tickets().find((t) => t.key === k)).filter((t): t is TicketView => !!t).slice(0, 3));
  /** The board: one column per where a ticket stands. */
  protected readonly board = computed(() => {
    const col = (id: string, label: string, icon: string, f: (t: TicketView) => boolean) => ({ id, label, icon, items: this.list().filter(f) });
    return [
      col('none', T.tickets.col.none, 'lucideCircleDashed', (t) => !t.latest),
      col('draft', T.tickets.col.draft, 'lucideHistory', (t) => !!t.latest && !t.final && t.latest.status !== 'Presented'),
      col('presented', T.tickets.col.presented, 'lucideSend', (t) => !!t.latest && !t.final && t.latest.status === 'Presented'),
      col('final', T.tickets.col.final, 'lucideBadgeCheck', (t) => !!t.final),
    ];
  });

  constructor() {
    if (!this.ws.data()) void this.ws.load();
    effect(() => {
      const key = this.id();
      this.flows.set(null);
      this.uxMd.set(null);
      this.openStep.set(null);
      const b = (window as unknown as { loom?: { uxDoc?: (k: string) => Promise<string | null> } }).loom;
      if (key && /^[A-Z]+-\d+$/i.test(key) && b?.uxDoc) void b.uxDoc(key).then((md) => { if (this.id() === key) { this.uxMd.set(md); this.flows.set(parseJourney(md)); } });
    });
    effect(() => {
      const key = this.id();
      if (key && this.ws.tickets().some((t) => t.key === key)) this.nav.visitTicket(key);
    });
    // A new ticket opens on its first useful tab; a plan point without a ticket is scrolled to.
    effect(() => {
      const id = this.id();
      this.tab.set(null);
      if (id?.startsWith('point-')) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    });
  }

  protected standing = standing;
  protected readonly folded = signal<Set<string>>(new Set());
  protected toggleGroup(m: string): void { this.folded.update((f) => { const n = new Set(f); if (n.has(m)) n.delete(m); else n.add(m); return n; }); }
  protected filterLabel(): string { return T.tickets.f[this.show()]; }
  protected readonly tabIcon: Record<string, string> = { flow: 'lucideRoute', decide: 'lucideLock', versions: 'lucideHistory', ideas: 'lucideGitBranch', changes: 'lucideClock', docs: 'lucideFileText', cost: 'lucideCircleDollarSign' };
  /** One mark per module, the same everywhere a ticket shows. */
  protected moduleIcon(m: string): string { return ({ Claims: 'lucideFileStack', FNOL: 'lucideSend', Dashboard: 'lucideGauge', Portfolio: 'lucideLandmark' } as Record<string, string>)[m] ?? 'lucideFileText'; }
  protected moduleColor(m: string): string { return ({ Claims: 'bg-indigo-600', FNOL: 'bg-teal-600', Dashboard: 'bg-primary', Portfolio: 'bg-orange-600' } as Record<string, string>)[m] ?? 'bg-zinc-500'; }
  protected clean = cleanTitle;
  protected pointHref(p: PlanPoint): string { return p.ux[0]?.ticket ? `#/tickets/${p.ux[0].key}` : `#/tickets/point-${p.index}`; }
  protected isPointCurrent(p: PlanPoint): boolean { const id = this.id(); return !!id && (id === `point-${p.index}` || (!!p.ux[0] && id === p.ux[0].key)); }
  protected openOut(url: string): void { window.open(url, '_blank'); }
  /** The BA view of the same ticket, in the prototype's own workspace (local run: it has the plan data). */
  /** The ticket in the prototype's workspace, inside Loom (#/workspace/<key>), never a browser tab. */
  protected openWorkspace(key: string): void { window.location.hash = `#/workspace/${encodeURIComponent(key)}`; }
  protected setView(v: 'list' | 'board'): void { this.view.set(v); localStorage.setItem('loom:tickets-view', v); }
  protected countOf(f: Filter): number { return this.ws.tickets().filter(FILTERS[f]).length; }
  protected dot(t: TicketView): string { return t.final ? 'bg-emerald-500' : t.blocking.length ? 'bg-amber-500' : t.latest ? 'bg-indigo-500' : 'bg-zinc-300'; }
  protected short(t: TicketView): string { return t.final ? `v${t.final.version} Final` : t.latest ? `v${t.latest.version} ${t.latest.status}` : T.tickets.noVersion; }
  protected tabOf(t: TicketView): Tab { return this.tab() ?? (this.flows()?.length ? 'flow' : t.notesWaiting.length ? 'decide' : 'versions'); }
  // User flow: the Journey of docs/ux/<key>.md, read when a ticket opens.
  protected readonly flows = signal<Flow[] | null>(null);
  private readonly uxMd = signal<string | null>(null);
  /** The board: the doc's mermaid Flow map when there is one, else the Journey as straight lines. */
  protected readonly graph = computed<Graph | null>(() => {
    const md = this.uxMd();
    const block = mermaidBlock(md);
    if (block) return parseMermaid(block);
    const f = this.flows();
    return f?.length ? fromJourney(f) : null;
  });
  private readonly flowSvc = inject(FlowV2Service);
  protected readonly portfolio = signal<{ domain: Domain; others: Record<string, string[]>; count: number } | null>(null);
  private readonly loadPortfolio = effect(() => {
    this.flowSvc.version();
    void this.flowSvc.all().then(({ domain, analyses }) => {
      if (!domain) { this.portfolio.set(null); return; }
      const others: Record<string, string[]> = {};
      for (const a of Object.values(analyses)) for (const an of merged(a).anchors) (others[an.step] ??= []).includes(a.key) || others[an.step].push(a.key);
      this.portfolio.set({ domain, others, count: Object.keys(analyses).length });
    });
  });
  /** A ticket key without its tracker prefix (BMPCC-, PROJ-), for tight places. */
  protected readonly keyPrefix = /^[A-Z][A-Z0-9]*-/;
  /** The ticket has a User flow analysis: its board is the flow, the UX doc's Journey cards stay out. */
  protected readonly hasAnalysis = signal(false);
  protected goTicket(key: string): void { location.hash = `#/tickets/${key}`; }
  protected openAc(t: TicketView, ac: string): void { location.hash = `#/preview/${t.key}:${ac}`; }
  protected readonly openStep = signal<string | null>(null);
  private readonly ideas = inject(IdeasService);
  protected uxFile(t: TicketView): string { return `docs/ux/${t.key.toLowerCase()}.md`; }
  protected flowAc(f: Flow, t: TicketView): string | null { return flowCase(f, t.acs); }
  protected flowHref(f: Flow, t: TicketView): string { const ac = this.flowAc(f, t); return `#/preview/${t.key}${ac ? ':' + ac : ''}`; }
  protected toggleStep(k: string): void { this.openStep.set(this.openStep() === k ? null : k); }
  /** Open Preview on the idea server with this idea in place, at the ticket's first built case. */
  protected showIdea(branch: string, t: TicketView): void {
    this.ideas.wanted.set(branch);
    location.hash = this.tryHref(t);
  }
  protected tabCount(t: TicketView, k: Tab): number {
    if (k === 'flow') return this.flows()?.length ?? 0;
    if (k === 'cost') return this.cost.ticketRows(t.key).length;
    if (k === 'docs') return this.refresh.docs()[t.key]?.docs.length ?? 0;
    return k === 'decide' ? t.notesWaiting.length : k === 'versions' ? t.versions.length : k === 'ideas' ? t.ideasOpen.length + t.ideasDecided.length : t.commits.length;
  }
  protected setShow(v: unknown): void {
    this.view.set(this.view());
    if (typeof v === 'string' && v in FILTERS) this.show.set(v as Filter);
  }
  protected setFreeze(v: unknown): void {
    if (v === 'Presented' || v === 'Final') this.freezeAs.set(v);
  }
  protected nextN = (t: TicketView) => (t.latest?.version ?? 0) + 1;
  protected copy(text: string): void {
    void navigator.clipboard?.writeText(text);
    toast.success(T.doc_copied);
  }
  /** The first case Preview opens for this ticket: the same rule Preview uses (first one not to do). */
  protected firstAc(t: TicketView): string | null { return t.acs.find((a) => a.buildStatus !== 'todo')?.id ?? null; }
  protected tryHref(t: TicketView): string { const ac = this.firstAc(t); return `#/preview/${t.key}${ac ? ':' + ac : ''}`; }
  /** The one next step, by where the ticket stands: plan when nothing is built, decide when notes block Final, else try it. */
  protected nextStep(t: TicketView): 'plan' | 'decide' | 'try' {
    if (!t.acsDone && !t.acs.some((a) => a.buildStatus === 'partial')) return 'plan';
    if (t.blocking.length) return 'decide';
    return 'try';
  }
  protected openDecisions(): void {
    this.tab.set('decide');
    setTimeout(() => document.querySelector('.loom-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  protected planFirst(t: TicketView): void { this.askClaude(t, T.tickets.nextPlanSend); }
  protected readonly undecided = undecided;
  protected readonly provisional = provisional;
  protected readonly copiedQs = signal(false);
  /** One room per ticket for its decisions, so a fresh session does the job (cheap-runs). */
  private decisionsRoom(t: TicketView, extra: { send?: string; task?: string; draft?: string }): void {
    this.store.ask({
      key: `decide:${t.key}`, title: `${t.key} decisions`,
      context: [`Page: Tickets, Decisions`, `Ticket: ${t.key} ${t.title} (ticket file public/tickets/${t.file})`, `Design notes waiting: ${t.notesWaiting.length}, of them decided by Claude: ${provisional(t).length}`].join('\n'),
      ...extra,
    });
  }
  /** Claude decides every waiting note without a call yet and builds on it; one Go card with the price. */
  protected decideAll(t: TicketView): void {
    const n = undecided(t).length;
    if (!n) return;
    this.decisionsRoom(t, { send: `Decide the ${n} waiting note${n === 1 ? '' : 's'} and build the prototype on the choices.`, task: decideTask(t) });
  }
  /** The BA's answer comes in: open the room with the job ready; the designer pastes and sends. */
  protected pasteFeedback(t: TicketView): void { this.decisionsRoom(t, { draft: '', task: feedbackTask(t) }); }
  protected async copyQuestions(t: TicketView): Promise<void> {
    if (!(await copyText(questionsText(t)))) return;
    this.copiedQs.set(true);
    setTimeout(() => this.copiedQs.set(false), 1400);
  }
  protected askClaude(t: TicketView, send?: string): void {
    const s = standing(t);
    this.store.ask({
      ...(send ? { send } : {}),
      key: `ticket:${t.key}`, title: `${t.key} ${t.title}`,
      context: [
        'Page: Tickets', `Ticket: ${t.key} ${t.title} (ticket file public/tickets/${t.file})`, `Where it stands: ${s.text}`,
        `Cases built: ${t.acsDone} of ${t.acsTotal}`,
        `Design notes waiting: ${t.notesWaiting.map((n) => `${n.id} (${n.kind})`).join(', ') || 'none'}; ${t.blocking.length} of them block Final`,
        `Open ideas: ${t.ideasOpen.map((i) => `${i.id} ${i.title}`).join('; ') || 'none'}`,
        'Versions and ideas are managed only through npm run proto:version (see docs/ux/prototype-versions.md).',
      ].join('\n'),
    });
  }
  protected when(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(+d) ? iso : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
}
