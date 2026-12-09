import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Brand } from '../brand';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCode, lucidePenTool, lucideRefreshCw, lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AgentService } from '../agent';
import { T } from '../content';
import { LoomStore } from '../store';

// The figma-pipeline skill's output (scripts/figma-pipeline, schema v1) as something to read and act on.

export interface FigmaPlan {
  v: 1;
  kind: string;
  request?: string;
  decision?: { rule: string; why: string };
  owner?: { layer: string; team: string };
  figma?: { file: string; fileKey?: string; page: string; section?: string; name: string; action: string }[];
  code?: { path: string; action: string; note?: string }[];
  steps?: { id: string; run: string; writes: string; page?: string }[];
  stale?: { name: string; page: string; because: string; regenerate?: string }[];
  checks?: string[];
  blocked?: { what: string; why: string }[];
  assumptions?: string[];
  checked?: number;
  drift?: { name: string; page: string; kind: string; proposal: string; side?: string; value?: string; tag?: string }[];
  /** Parts the audit could not compare with code; never a silent pass. */
  unchecked?: string[];
  uncheckedWhy?: Record<string, string>;
  /** What part of the code was read for a component, so a partial check never reads as a full one. */
  codeNotes?: Record<string, string>;
}

/** Finds a plan or audit in an answer and splits the words around it. */
export function findPlan(text: string): { before: string; plan: FigmaPlan; after: string } | null {
  const fenced = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/g;
  for (let m = fenced.exec(text); m; m = fenced.exec(text)) {
    const plan = parse(m[1]);
    if (plan) return { before: text.slice(0, m.index).trim(), plan, after: text.slice(m.index + m[0].length).trim() };
  }
  // A bare JSON object on its own.
  const start = text.indexOf('{"v"') >= 0 ? text.indexOf('{"v"') : text.search(/\{\s*\n?\s*"v"\s*:/);
  if (start >= 0) {
    for (let end = text.lastIndexOf('}'); end > start; end = text.lastIndexOf('}', end - 1)) {
      const plan = parse(text.slice(start, end + 1));
      if (plan) return { before: text.slice(0, start).trim(), plan, after: text.slice(end + 1).trim() };
    }
  }
  return null;
}
function parse(raw: string): FigmaPlan | null {
  try {
    const p = JSON.parse(raw) as FigmaPlan;
    return p && p.v === 1 && typeof p.kind === 'string' && (Array.isArray(p.steps) || Array.isArray(p.drift)) ? p : null;
  } catch { return null; }
}

interface Mismatch { value: string; tag: string; proposal: string }

/** The value and a short tag out of the audit's sentence, for both kinds it writes today. */
function mismatchItem(proposal: string): Mismatch {
  // "code has Reopened (claim.reopened), Figma does not: ..." / "Figma has Status=Rejection requested, code does not (file#sym): ..."
  const has = /has\s+(?:[A-Za-z ]+=)?(.+?)(?:\s+\(([^)]*)\))?,\s+(?:Figma|code) does not/.exec(proposal);
  if (has) return { value: has[1], tag: has[2] && !has[2].includes('/') ? has[2].split('.')[0] : '', proposal };
  // "code opens it as acknowledgeOnly (2 call sites, e.g. path:65) and no Tone matches: ..."
  const flags = /opens it as\s+(.+?)\s+\((\d+ call sites?)/.exec(proposal);
  if (flags) return { value: flags[1], tag: flags[2], proposal };
  return { value: proposal.split(':')[0], tag: '', proposal };
}

@Component({
  selector: 'loom-figma-plan',
  imports: [HlmButtonImports, NgIcon, Brand],
  providers: [provideIcons({ lucideCircleCheck, lucideCode, lucidePenTool, lucideRefreshCw, lucideTriangleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './figma-plan.html',
})
export class FigmaPlanCard {
  protected readonly T = T;
  private readonly agent = inject(AgentService);
  private readonly store = inject(LoomStore);
  readonly plan = input.required<FigmaPlan>();
  readonly roomId = input.required<string>();

  protected readonly audit = computed(() => this.plan().kind === 'audit');
  /** Drift that is not about code, one row each. */
  protected readonly plainDrift = computed(() => (this.plan().drift ?? []).filter((d) => d.kind !== 'code-mismatch'));
  /**
   * Code against Figma, one block per component: what only the code has, what only Figma has.
   * Some of it may be on purpose (another product's statuses), so nothing is planned until the designer picks.
   */
  protected readonly mismatch = computed(() => {
    const out = new Map<string, { name: string; page: string; code: Mismatch[]; figma: Mismatch[] }>();
    for (const d of this.plan().drift ?? []) {
      if (d.kind !== 'code-mismatch') continue;
      const g = out.get(d.name) ?? { name: d.name, page: d.page, code: [], figma: [] };
      const item = d.value ? { value: d.value, tag: d.tag ?? '', proposal: d.proposal } : mismatchItem(d.proposal);
      (d.side === 'figma' ? g.figma : g.code).push(item);
      out.set(d.name, g);
    }
    return [...out.values()];
  });
  /** Why each part was not compared with code, grouped so the same reason shows once. */
  protected readonly why = computed(() => {
    const p = this.plan();
    const out = new Map<string, string[]>();
    for (const id of p.unchecked ?? []) {
      const r = p.uncheckedWhy?.[id] ?? T.figma.noReason;
      out.set(r, [...(out.get(r) ?? []), id]);
    }
    return [...out.entries()].map(([reason, ids]) => ({ reason, ids, code: /no shared|not one list|one copy|each write/i.test(reason) }));
  });
  protected readonly showWhy = signal(false);
  protected readonly notes = computed(() => Object.entries(this.plan().codeNotes ?? {}).map(([id, note]) => ({ id, note })));
  protected codeRoom(w: { reason: string; ids: string[] }): void {
    this.store.ask({
      key: `code:shared:${w.ids.join(',')}`,
      title: `${T.figma.codeTitle}: ${w.ids.join(', ')}`,
      context: `Code step from the Figma check. The Kit has one master for ${w.ids.join(', ')}, but the code has no shared component to compare it with.\nReason from the audit: ${w.reason}\nFollow the repo's pre-build rules (CLAUDE.md RULE 0): answer the checklist and wait for go before writing code.`,
      send: T.figma.sharedMessage(w.ids.join(', ')),
    });
  }
  protected readonly picked = signal<Set<string>>(new Set());
  protected readonly settled = signal<Record<string, string>>({});
  protected readonly decided = signal<'go' | 'later' | null>(null);
  protected readonly regenerating = signal<Set<string>>(new Set());
  protected readonly busy = computed(() => ['starting', 'working', 'waiting'].includes(this.agent.rooms().find((r) => r.id === this.roomId())?.state ?? ''));
  protected readonly figmaSteps = computed(() => (this.plan().steps ?? []).filter((s) => s.writes === 'figma').length);
  protected readonly pages = computed(() => [...new Set((this.plan().steps ?? []).map((s) => s.page).filter(Boolean))]);

  protected pick(name: string, value: string): void {
    const k = `${name}|${value}`;
    this.picked.update((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  }
  protected isPicked(name: string, value: string): boolean { return this.picked().has(`${name}|${value}`); }
  protected pickedFor(name: string): string[] { return [...this.picked()].filter((k) => k.startsWith(name + '|')).map((k) => k.slice(name.length + 1)); }
  /** Add the picked code-only values to Figma: a plan first, nothing built. */
  protected planAdd(g: { name: string; page: string }): void {
    const v = this.pickedFor(g.name);
    if (!v.length) return;
    this.settled.update((s) => ({ ...s, [g.name]: T.figma.mm.planned(v.length) }));
    void this.agent.send(this.roomId(), T.figma.mm.addMessage(g.name, g.page, v));
  }
  protected ask(g: { name: string; code: Mismatch[]; figma: Mismatch[] }): void {
    void this.agent.send(this.roomId(), T.figma.mm.askMessage(g.name, g.code.map((c) => c.proposal), g.figma.map((f) => f.proposal)));
  }
  protected keep(name: string): void { this.settled.update((s) => ({ ...s, [name]: T.figma.mm.kept })); }
  protected action(a: string): string { return T.figma.actions[a] ?? a; }
  protected writes(w: string): string { return T.figma.writes[w] ?? w; }

  /** Go: the room switches to Build and runs the plan as approved, one Figma call per page. */
  protected go(): void {
    this.decided.set('go');
    this.agent.setMode(this.roomId(), 'build');
    void this.agent.send(this.roomId(), T.figma.goMessage);
  }
  protected later(): void { this.decided.set('later'); }
  protected regenerate(s: { name: string; page: string; regenerate?: string }): void {
    this.regenerating.update((x) => new Set(x).add(s.name));
    this.agent.setMode(this.roomId(), 'build');
    void this.agent.send(this.roomId(), T.figma.regenMessage(s.name, s.page, s.regenerate ?? ''));
  }
  protected fix(d: { name: string; page: string; kind: string; proposal: string }): void {
    void this.agent.send(this.roomId(), T.figma.fixMessage(d.name, d.page, d.kind, d.proposal));
  }
  /** Code is not built by the Figma plan: it gets its own room under the repo's pre-build rules. */
  protected codeStep(): void {
    const p = this.plan();
    this.store.ask({
      key: `code:${p.request ?? p.figma?.[0]?.name ?? Date.now()}`,
      title: `${T.figma.codeTitle}: ${p.request ?? p.figma?.[0]?.name ?? ''}`,
      context: `Code step for a Figma plan. Follow the repo's pre-build rules (CLAUDE.md RULE 0) before writing code.\nPlan:\n${JSON.stringify({ request: p.request, figma: p.figma, code: p.code }, null, 1)}`,
    });
  }
}
