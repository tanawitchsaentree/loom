import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBot, lucideChevronDown, lucideChevronRight, lucideCircleAlert, lucideCloudDownload, lucideExternalLink, lucideKeyRound, lucidePlay, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { T } from '../content';
import { ProtoServerService } from '../proto-server';
import { RefreshService } from '../refresh';
import { RouteService } from '../route';
import { PrototypeService } from '../prototype';
import { ago } from '../streams';
import { type TicketView, WorkspaceService, cleanTitle } from '../workspace';
import { provisional, undecided } from '../decisions';
import { RefreshChip } from './refresh-chip';

/** A Jira issue as the snapshot keeps it (jira.json); Loom reads only these fields, never people. */
interface Issue { key: string; type: string; title: string; status: string | null; statusCategory?: string; epic?: string | null; parent?: string | null; team?: string | null; pis?: string[]; sprints: { name: string | null; state: string | null }[] }
type Stage = 'epic' | 'design' | 'prototype' | 'decisions' | 'dev';
type Tone = 'ok' | 'wait' | 'break' | 'none';
interface Break { stage: Stage; text: string }
interface Row {
  t: TicketView; title: string; epic: { key: string; title: string } | null; sprint: string; teams: string[];
  proto: { label: string; tone: Tone }; decisions: { label: string; tone: Tone }; dev: { done: number; total: number; started: number; byTeam: { team: string; done: number; total: number }[]; list: Issue[] };
  breaks: Break[]; needsYou: boolean;
}
type Slice = 'needs' | 'breaks' | 'ok' | 'all';

/**
 * Workspace (#/workspace, #/workspace/<key>): one card per design ticket, its chain left to right
 * (epic, design ticket, prototype, decisions, dev tickets) and where that chain breaks. Drawn by Loom
 * from the prototype's workspace data and the Jira snapshot; no dev server is needed for this page.
 */
@Component({
  selector: 'loom-workspace-view',
  imports: [HlmButtonImports, HlmPopoverImports, NgIcon, RefreshChip],
  providers: [provideIcons({ lucideBot, lucideChevronDown, lucideChevronRight, lucideCircleAlert, lucideCloudDownload, lucideExternalLink, lucideKeyRound, lucidePlay, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-h-full' },
  templateUrl: './workspace-view.html',
})
export class WorkspaceView {
  protected readonly T = T;
  protected readonly ws = inject(WorkspaceService);
  protected readonly proto = inject(ProtoServerService);
  private readonly refresh = inject(RefreshService);
  private readonly router = inject(RouteService);
  private readonly prototype = inject(PrototypeService);
  /** The ticket from the Loom address: the board scrolls to it and marks it. */
  readonly ticket = input<string | undefined>(undefined);

  protected readonly slice = signal<Slice>('all');
  protected readonly by = signal<'sprint' | 'epic'>('sprint');
  protected readonly team = signal<string>('');
  protected readonly open = signal<Record<string, boolean>>({});
  protected readonly hideData = signal(false);
  protected readonly data = this.proto.data;
  protected readonly syncing = this.refresh.running;
  protected readonly stages: { id: Stage; name: string }[] = [
    { id: 'epic', name: 'Epic' }, { id: 'design', name: 'Design ticket' }, { id: 'prototype', name: 'Prototype' }, { id: 'decisions', name: 'Decisions' }, { id: 'dev', name: 'Dev tickets' },
  ];

  private readonly issues = computed(() => (this.ws.jira()?.issues ?? []) as unknown as Issue[]);
  private readonly byKey = computed(() => new Map(this.issues().map((i) => [i.key, i])));
  /** Build work under each epic: stories and tasks, not the design ticket itself, not UX sub-tasks. */
  private readonly devByEpic = computed(() => {
    const m = new Map<string, Issue[]>();
    for (const i of this.issues()) if (i.epic && (i.type === 'Story' || i.type === 'Task')) m.set(i.epic, [...(m.get(i.epic) ?? []), i]);
    return m;
  });
  protected readonly pi = computed(() => {
    const planned = this.ws.plan()?.pi;
    if (planned) return `PI ${planned.replace(/^PI\s*/i, '')}`;
    const c = new Map<string, number>();
    for (const t of this.ws.tickets()) for (const p of this.issueOf(t)?.pis ?? []) c.set(p, (c.get(p) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  });

  protected readonly rows = computed<Row[]>(() => this.ws.tickets().map((t) => this.row(t)));
  protected readonly teams = computed(() => [...new Set(this.rows().flatMap((r) => r.teams))].sort());
  private readonly visible = computed(() => this.rows().filter((r) => !this.team() || r.teams.includes(this.team())));
  protected readonly counts = computed(() => {
    const r = this.visible();
    return { needs: r.filter((x) => x.needsYou).length, breaks: r.filter((x) => x.breaks.length).length, ok: r.filter((x) => !x.breaks.length && !x.needsYou).length, all: r.length } as Record<Slice, number>;
  });
  protected readonly groups = computed(() => {
    const s = this.slice();
    const keep = (x: Row) => s === 'all' || (s === 'needs' && x.needsYou) || (s === 'breaks' && x.breaks.length > 0) || (s === 'ok' && !x.breaks.length && !x.needsYou);
    const m = new Map<string, Row[]>();
    for (const x of this.visible().filter(keep)) {
      const g = this.by() === 'sprint' ? x.sprint : x.epic ? `${x.epic.title}` : 'No epic';
      m.set(g, [...(m.get(g) ?? []), x]);
    }
    const last = (n: string) => n === 'No sprint yet' || n === 'No epic';
    return [...m.entries()].sort((a, b) => (last(a[0]) ? 1 : last(b[0]) ? -1 : a[0].localeCompare(b[0])))
      .map(([name, rows]) => ({ name, rows: rows.sort((a, b) => b.breaks.length - a.breaks.length || Number(b.needsYou) - Number(a.needsYou) || a.t.key.localeCompare(b.t.key)) }));
  });
  /** The Confluence PI plan, reduced to what matters here: design tickets and their priority. */
  protected readonly plan = computed(() => {
    const p = this.ws.plan();
    if (!p) return null;
    const order = { High: 0, Medium: 1, Low: 2 } as Record<string, number>;
    const seen = new Set<string>();
    const items = p.points.flatMap((pt) => pt.ux.map((u) => ({ key: u.key, title: cleanTitle(u.title), priority: pt.priority, has: !!u.ticket })))
      .filter((x) => (seen.has(x.key) ? false : (seen.add(x.key), true)))
      .sort((a, b) => (order[a.priority ?? ''] ?? 3) - (order[b.priority ?? ''] ?? 3));
    return { pi: p.pi, url: p.url, items };
  });
  protected readonly dataText = computed(() => {
    const d = this.data();
    if (!d) return '';
    if (d.why === 'missing') return T.ws.dataMissing;
    if (d.why === 'changed') return T.ws.dataChanged(d.changedFile.replace(/^tickets\//, '').replace(/\.json$/, '').toUpperCase());
    return `${T.ws.dataFrom(ago(d.at))}. ${T.ws.dataOld}`;
  });

  constructor() {
    void this.proto.refreshData();
    if (!this.ws.tickets().length) void this.ws.load();
    effect(() => {
      const k = this.ticket();
      const n = this.groups().length;
      if (!k || !n) return;
      untracked(() => setTimeout(() => document.querySelector(`[data-ws-row="${CSS.escape(k)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80));
    });
  }

  private issueOf(t: TicketView): Issue | null { return this.byKey().get(t.key) ?? null; }
  private row(t: TicketView): Row {
    const issue = this.issueOf(t);
    const epicIssue = issue?.epic ? this.byKey().get(issue.epic) : null;
    const dev = (issue?.epic ? this.devByEpic().get(issue.epic) ?? [] : []).filter((i) => i.key !== t.key);
    const doneOf = (i: Issue) => i.statusCategory === 'done' || /^(done|closed|resolved)$/i.test(i.status ?? '');
    const startedOf = (i: Issue) => doneOf(i) || i.statusCategory === 'indeterminate';
    const teamMap = new Map<string, { team: string; done: number; total: number }>();
    for (const i of dev) { const k = i.team ?? 'No team'; const e = teamMap.get(k) ?? { team: k, done: 0, total: 0 }; e.total++; if (doneOf(i)) e.done++; teamMap.set(k, e); }
    const done = dev.filter(doneOf).length;
    const started = dev.filter(startedOf).length;
    const v = t.final ?? t.latest;
    const since = t.final?.changesSince?.length ?? 0;
    const proto = !v
      ? { label: t.acsDone ? `Draft, ${t.acsDone} of ${t.acsTotal} cases` : 'None', tone: (t.acsDone ? 'wait' : 'none') as Tone }
      : { label: `v${v.version} ${v.status}`, tone: (t.final ? 'ok' : 'wait') as Tone };
    const claude = provisional(t).length;
    const waiting = t.blocking.length;
    const decisions = waiting
      ? { label: claude ? `${waiting} waiting, ${claude} Claude's calls` : `${waiting} waiting`, tone: 'wait' as Tone }
      : { label: t.notesDecided.length ? 'All decided' : 'None', tone: (t.notesDecided.length ? 'ok' : 'none') as Tone };
    // Only real breaks are loud. An [accepted-deviation] was agreed, so it is not one; a design ticket
    // that Jira already has as done counts as agreed even without a Final version in the prototype.
    const designDone = /^(done|closed|resolved)$/i.test(issue?.status ?? '') || issue?.statusCategory === 'done';
    const breaks: Break[] = [];
    if (started && !t.final && !designDone) breaks.push({ stage: 'dev', text: 'Dev started, design not agreed' });
    if (since) breaks.push({ stage: 'prototype', text: `Changed after Final (${since})` });
    if (!t.acsDone && !v && (dev.length > 0 || !designDone)) breaks.push({ stage: 'prototype', text: 'No prototype yet' });
    const sprints = issue?.sprints ?? [];
    return {
      t, title: cleanTitle(issue?.title ?? t.title),
      epic: issue?.epic ? { key: issue.epic, title: cleanTitle(epicIssue?.title ?? issue.epic) } : null,
      sprint: this.sprintName(sprints.find((s) => s.state === 'ACTIVE')?.name ?? sprints.at(-1)?.name ?? t.openPoints[0]?.sprint ?? ''),
      teams: [...teamMap.keys()].filter((k) => k !== 'No team'),
      proto, decisions, dev: { done, total: dev.length, started, byTeam: [...teamMap.values()], list: dev },
      breaks, needsYou: undecided(t).length > 0 || t.ideasOpen.length > 0,
    };
  }

  /** Jira sprint names as they are; the PI plan's bare numbers ("1") as "Sprint 1". */
  private sprintName(n: string): string { return !n ? 'No sprint yet' : /^\d+$/.test(n.trim()) ? `Sprint ${n.trim()}` : n; }
  protected breakAt(r: Row, s: Stage): Break | undefined { return r.breaks.find((b) => b.stage === s); }
  protected toggle(key: string, e: Event): void { e.stopPropagation(); this.open.update((o) => ({ ...o, [key]: !o[key] })); }
  protected openTicket(t: TicketView): void { this.router.go(`#/tickets/${t.key}`); }
  protected tryIt(t: TicketView, e: Event): void { e.stopPropagation(); this.router.go(`#/preview/${t.key}`); }
  /** The rare case: the prototype's own workspace page, in Preview (unlocked), started if needed. */
  protected openPrototypePage(): void { this.prototype.wantedPath.set('/workspace'); this.router.go('#/preview'); }
  protected sync(): void { this.refresh.run(); }
  protected short(name: string): string { return name.replace(/^.*?(Sprint\s*\d+|\d+(st|nd|rd|th) Sprint).*$/i, '$1'); }
}
