import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBot, lucideCheck, lucideCopy, lucideMap, lucideRotateCw, lucideSquare, lucideTriangleAlert, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { NgTemplateOutlet } from '@angular/common';
import { copyText } from '../clipboard';
import { type Estimate, usd } from '../cost';
import { type Anchor, type Analysis, CHANGE_LABEL, type Change, type FlowStatus, FlowV2Service, KIND_LABEL, KIND_WHERE, type Kind, TYPE_LABEL, confidence, merged, toBoard } from '../flow-v2';
import type { Graph } from '../flowgraph';
import { FlowCanvas } from './flow-canvas';
import { FlowMap } from './flow-map';

/**
 * The User flow tab, v2 (docs/user-flow-v2.md): where the ticket sits in the real work, what it
 * changes there, its own flows, before and after, gaps and open questions. Every state of section 5
 * has its own face; nothing is guessed on screen without saying it was assumed.
 */
@Component({
  selector: 'loom-flow-v2',
  imports: [HlmButtonImports, NgIcon, FlowCanvas, FlowMap, NgTemplateOutlet],
  providers: [provideIcons({ lucideBot, lucideCheck, lucideCopy, lucideMap, lucideRotateCw, lucideSquare, lucideTriangleAlert, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './flow-v2.html',
})
export class FlowV2 {
  readonly ticket = input.required<string>();
  /** The flow drawn from the UX doc (v1), shown until the ticket is analysed. */
  readonly fallback = input<Graph | null>(null);
  readonly uxFile = input('');
  readonly tryAc = output<string>();
  readonly openTicket = output<string>();
  /** Ask Claude in a room, with this text ready to send. */
  readonly ask = output<string>();
  /** Tells the page whether an analysis exists, so the UX doc's Journey is not shown as a second flow beside it. */
  readonly analysed = output<boolean>();

  protected readonly svc = inject(FlowV2Service);
  protected readonly st = signal<FlowStatus | null>(null);
  protected readonly others = signal<Record<string, string[]>>({});
  protected readonly editing = signal(false);
  protected readonly copied = signal<string | null>(null);
  protected readonly side = signal<'before' | 'after'>('after');
  protected readonly KIND_LABEL = KIND_LABEL;
  protected readonly KIND_WHERE = KIND_WHERE;
  protected readonly TYPE_LABEL = TYPE_LABEL;
  protected readonly CHANGE_LABEL = CHANGE_LABEL;
  protected readonly kinds = Object.keys(KIND_LABEL) as Kind[];
  protected readonly changes = Object.keys(CHANGE_LABEL) as Change[];
  protected readonly usd = usd;

  constructor() {
    effect(() => { this.svc.version(); void this.load(this.ticket()); });
  }

  private async load(key: string): Promise<void> {
    const est = (window as unknown as { loom?: { cost?: { estimate(k: string): Promise<Estimate> } } }).loom?.cost?.estimate('flow');
    const [s, all] = await Promise.all([this.svc.status(key), this.svc.all()]);
    void est?.then((e) => this.estimate.set(e));
    if (key !== this.ticket()) return;
    this.st.set(s);
    this.analysed.emit(!!s?.analysis);
    const others: Record<string, string[]> = {};
    for (const a of Object.values(all.analyses)) {
      if (a.key === key) continue;
      for (const an of merged(a).anchors) { const l = (others[an.step] ??= []); if (!l.includes(a.key)) l.push(a.key); }
    }
    this.others.set(others);
  }

  protected readonly a = computed<Analysis | null>(() => { const x = this.st()?.analysis; return x ? merged(x) : null; });
  protected readonly running = computed(() => { const r = this.svc.running(); return r && (r.key === this.ticket() || r.key === 'domain') ? r : null; });
  protected readonly busyElsewhere = computed(() => { const r = this.svc.running(); return !!r && !this.running(); });
  protected readonly failed = computed(() => { const f = this.svc.failure(); return f && (f.key === this.ticket() || f.key === 'domain') ? f.message : null; });
  /** Every flow of the analysis on one board (the board's list moves between them). */
  protected readonly graph = computed(() => toBoard(this.a()?.flows ?? []));
  protected readonly conf = computed(() => (this.a() ? confidence(this.a()!) : { stated: 0, assumed: 0 }));
  /** Other tickets on the steps this one touches. */
  protected readonly overlaps = computed(() => {
    const a = this.a();
    if (!a) return [];
    const steps = new Map(this.st()?.domain?.stages.flatMap((s) => s.steps.map((x) => [x.id, x.title] as const)) ?? []);
    // One line per step, each other ticket once.
    const seen = new Set<string>();
    return a.anchors.filter((x) => this.others()[x.step]?.length && !seen.has(x.step) && seen.add(x.step)).map((x) => ({ step: steps.get(x.step) ?? x.step, keys: this.others()[x.step] }));
  });
  protected readonly stepTitle = computed(() => {
    const m = new Map<string, string>(this.st()?.domain?.stages.flatMap((s) => s.steps.map((x) => [x.id, x.title] as [string, string])) ?? []);
    for (const f of this.a()?.flows ?? []) for (const n of f.nodes) m.set(n.id, n.text);
    return (id?: string) => (id ? m.get(id) ?? id : '');
  });
  protected readonly allSteps = computed(() => this.st()?.domain?.stages.flatMap((s) => s.steps.map((x) => ({ id: x.id, title: `${s.title}: ${x.title}` }))) ?? []);
  /** What one analysis usually costs here, from the ledger; the plan's guess until there is one. */
  protected readonly estimate = signal<Estimate | null>(null);

  protected analyse(): void { void this.svc.analyse(this.ticket()); }
  protected buildDomain(): void { void this.svc.buildDomain(); }
  protected stop(): void { this.svc.stop(); }

  protected async copy(id: string, text: string): Promise<void> {
    if (!(await copyText(text))) return;
    this.copied.set(id);
    setTimeout(() => this.copied() === id && this.copied.set(null), 1500);
  }
  protected allQuestions(): string {
    const a = this.a();
    if (!a) return '';
    const qs = [...(a.questions ?? []).map((q) => q.text), ...(a.gaps ?? []).map((g) => g.question)];
    return `Questions on ${this.ticket()}:\n${qs.map((q, i) => `${i + 1}. ${q}`).join('\n')}`;
  }

  // What the designer changes (overrides): kept apart, a new analysis never overwrites it.
  private saveAnchors(next: Anchor[]): void {
    const raw = this.st()?.analysis;
    if (raw) void this.svc.saveOverrides(this.ticket(), { ...raw.overrides, anchors: next });
  }
  protected setKind(k: string): void {
    const raw = this.st()?.analysis;
    if (raw) void this.svc.saveOverrides(this.ticket(), { ...raw.overrides, kind: k as Kind });
  }
  protected moveAnchor(i: number, step: string): void { this.saveAnchors(this.a()!.anchors.map((x, j) => (j === i ? { ...x, step, source: `${x.source}; moved by the designer` } : x))); }
  protected changeAnchor(i: number, change: string): void { this.saveAnchors(this.a()!.anchors.map((x, j) => (j === i ? { ...x, change: change as Change } : x))); }
  protected removeAnchor(i: number): void { this.saveAnchors(this.a()!.anchors.filter((_, j) => j !== i)); }
  protected addAnchor(step: string): void {
    if (!step) return;
    this.saveAnchors([...this.a()!.anchors, { step, change: 'changed', what: 'Added by the designer', source: 'the designer', confidence: 'stated' }]);
  }
  protected resetEdits(): void {
    const raw = this.st()?.analysis;
    if (raw) void this.svc.saveOverrides(this.ticket(), {});
  }
  protected readonly edited = computed(() => { const o = this.st()?.analysis?.overrides; return !!o && (!!o.kind || !!o.anchors); });

  protected changeMap(): void {
    this.ask.emit('Look at docs/ux/flows/domain.json, the map of the work Loom uses for User flow. Tell me in plain words what looks wrong or missing for this project, then change it only after I say go. Keep step ids that tickets already use (docs/ux/flows/*.json).');
  }
  protected when(at?: string): string { return at ? new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; }
}
