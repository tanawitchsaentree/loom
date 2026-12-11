import { Injectable, NgZone, inject, signal } from '@angular/core';
import type { Graph } from './flowgraph';

// User flow v2 (docs/user-flow-v2.md): the map of the work (docs/ux/flows/domain.json) and one
// analysis per ticket (docs/ux/flows/<KEY>.json), both in the prototype repo, made by
// electron/flow-analysis.cjs. What the designer changes is kept in `overrides`, apart from Claude's answer.

export type Kind = 'flow' | 'content' | 'rule' | 'visual' | 'data' | 'research';
export type Change = 'new' | 'changed' | 'rule' | 'state' | 'visual' | 'same' | 'removed';
export type Confidence = 'stated' | 'assumed';
export interface DStep { id: string; title: string; roles?: string[]; route?: string; domain?: string }
export interface DStage { id: string; title: string; steps: DStep[] }
export interface Domain { title?: string; roles?: string[]; stages: DStage[]; builtAt?: string; costUsd?: number; sources?: string[] }
export interface Anchor { step: string; change: Change; what: string; source: string; confidence: Confidence }
export interface FNode { id: string; text: string; shape?: 'step' | 'decision' | 'terminal'; role?: string; route?: string; change?: Change; acs?: string[]; source?: string; confidence?: Confidence }
export interface FFlow { type: 'task' | 'roles' | 'state' | 'decision' | 'navigation'; title: string; where?: string; nodes: FNode[]; edges: { from: string; to: string; label?: string }[] }
export interface Overrides { kind?: Kind; anchors?: Anchor[] }
export interface Analysis {
  key: string; kind: Kind; kindWhy?: string; summary: string; anchors: Anchor[]; flows: FFlow[];
  beforeAfter?: { summary?: string; before?: string[]; after?: string[] };
  gaps?: { text: string; step?: string; question: string }[];
  questions?: { text: string; step?: string; changesFlow?: boolean }[];
  analysedAt: string; model: string; costUsd: number; overrides?: Overrides;
}
export type FlowState = 'no-repo' | 'needs-domain' | 'not-analysed' | 'analysed' | 'stale' | 'no-flow' | 'needs-answers';
export interface FlowStatus { state: FlowState; domain: Domain | null; analysis: Analysis | null; changed: string[]; hasUx?: boolean; hasTicket?: boolean }
export interface FlowEvent { t: 'step' | 'done' | 'failed' | 'cost'; key: string; id?: string; text?: string; code?: string; message?: string; spent?: number }

interface Bridge {
  status(key: string): Promise<FlowStatus | null>;
  all(): Promise<{ domain: Domain | null; analyses: Record<string, Analysis> }>;
  buildDomain(): Promise<{ ok: boolean; message?: string }>;
  analyse(key: string): Promise<{ ok: boolean; message?: string }>;
  stop(): Promise<boolean>;
  overrides(key: string, o: Overrides): Promise<boolean>;
  onEvent(cb: (e: FlowEvent) => void): () => void;
}
const bridge = (): Bridge | undefined => (window as unknown as { loom?: { flow?: Bridge } }).loom?.flow;

export const CHANGE_LABEL: Record<Change, string> = { new: 'New', changed: 'Changed', rule: 'Rule', state: 'State', visual: 'Visual only', same: 'Same', removed: 'Removed' };
export const KIND_LABEL: Record<Kind, string> = { flow: 'Has a user flow', content: 'Content or document', rule: 'Rule or setting', visual: 'Visual only', data: 'Data or integration', research: 'Research' };
export const KIND_WHERE: Record<Kind, string> = {
  flow: '', content: 'Who gets it, and when in the work', rule: 'The decision this rule changes', visual: 'The screens it touches',
  data: 'Where the data shows up for people', research: 'The step waiting for the answer',
};
export const TYPE_LABEL: Record<FFlow['type'], string> = { task: 'Task', roles: 'Roles', state: 'State', decision: 'Decision', navigation: 'Navigation' };
/** Colour means the kind of change, never decoration. */
export const CHANGE_TONE: Record<Change, string> = { new: 'loom-tone-ok', changed: 'loom-tone-live', rule: 'loom-tone-need', state: 'loom-tone-need', visual: 'loom-tone-quiet', same: 'loom-tone-quiet', removed: 'loom-tone-bad' };

/** Claude's answer with the designer's changes on top. */
export function merged(a: Analysis): Analysis {
  const o = a.overrides ?? {};
  return { ...a, kind: o.kind ?? a.kind, anchors: o.anchors ?? a.anchors };
}

/** One ticket flow as the board's graph (electron draws nothing: flow-canvas does). */
export function toGraph(f: FFlow): Graph {
  return {
    dir: 'LR', groups: [], source: 'mermaid',
    nodes: f.nodes.map((n) => ({ id: n.id, text: n.text, shape: n.shape ?? 'step', group: null, acs: n.acs ?? [], change: n.change, assumed: n.confidence === 'assumed', role: n.role })),
    edges: f.edges.map((e) => ({ from: e.from, to: e.to, label: e.label ?? '', dotted: false })),
  };
}

/**
 * All of a ticket's flows on one board: each flow is a group (A, B, C...) titled with its kind, so the
 * board's own list is the one way to move between them (Big picture first, then open a flow).
 */
export function toBoard(flows: FFlow[]): Graph | null {
  if (!flows.length) return null;
  const letter = (i: number) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '');
  const g: Graph = { dir: 'LR', groups: [], nodes: [], edges: [], source: 'mermaid' };
  flows.forEach((f, i) => {
    const id = letter(i);
    g.groups.push({ id, title: `${TYPE_LABEL[f.type]}: ${f.title}`, where: f.where ?? null });
    for (const n of f.nodes) g.nodes.push({ id: `${id}_${n.id}`, text: n.text, shape: n.shape ?? 'step', group: id, acs: n.acs ?? [], change: n.change, assumed: n.confidence === 'assumed', role: n.role });
    for (const e of f.edges) g.edges.push({ from: `${id}_${e.from}`, to: `${id}_${e.to}`, label: e.label ?? '', dotted: false });
  });
  return g;
}

/** Everything the analysis says it took from somewhere, and how much of it Claude assumed. */
export function confidence(a: Analysis): { stated: number; assumed: number } {
  const all = [...a.anchors, ...a.flows.flatMap((f) => f.nodes)];
  const assumed = all.filter((x) => x.confidence === 'assumed').length;
  return { stated: all.length - assumed, assumed };
}

@Injectable({ providedIn: 'root' })
export class FlowV2Service {
  private readonly zone = inject(NgZone);
  readonly available = !!bridge();
  /** What is running now, by key ('domain' for the map), and the lines it has shown. */
  readonly running = signal<{ key: string; lines: { id: string; text: string }[] } | null>(null);
  readonly failure = signal<{ key: string; message: string } | null>(null);
  /** Bumped when any file changed, so open views read again. */
  readonly version = signal(0);

  constructor() {
    bridge()?.onEvent((e) => this.zone.run(() => {
      if (e.t === 'step') {
        const r = this.running();
        const lines = r?.key === e.key ? r.lines.filter((l) => l.id !== e.id) : [];
        this.running.set({ key: e.key, lines: [...lines, { id: e.id ?? '', text: e.text ?? '' }] });
      } else if (e.t === 'done') { this.running.set(null); this.version.update((v) => v + 1); }
      else if (e.t === 'failed') { this.running.set(null); this.failure.set({ key: e.key, message: e.message ?? 'It did not work.' }); }
    }));
  }

  status(key: string): Promise<FlowStatus | null> { return bridge()?.status(key) ?? Promise.resolve(null); }
  all(): Promise<{ domain: Domain | null; analyses: Record<string, Analysis> }> { return bridge()?.all() ?? Promise.resolve({ domain: null, analyses: {} }); }
  async buildDomain(): Promise<void> { await this.run('domain', () => bridge()!.buildDomain()); }
  async analyse(key: string): Promise<void> { await this.run(key, () => bridge()!.analyse(key)); }
  stop(): void { void bridge()?.stop(); }
  async saveOverrides(key: string, o: Overrides): Promise<void> { await bridge()?.overrides(key, o); this.version.update((v) => v + 1); }

  private async run(key: string, go: () => Promise<{ ok: boolean; message?: string }>): Promise<void> {
    if (!bridge() || this.running()) return;
    this.failure.set(null);
    this.running.set({ key, lines: [{ id: 'start', text: 'Starting' }] });
    const r = await go();
    if (!r.ok) { this.running.set(null); this.failure.set({ key, message: r.message ?? 'It did not work.' }); }
  }
}
