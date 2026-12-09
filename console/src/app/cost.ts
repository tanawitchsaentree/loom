import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { T } from './content';

// Cost (docs/cost.md): the ledger Loom writes for every command, plus history read from Claude Code's
// own transcripts. All numbers are estimates in US dollars; nothing leaves this machine.

export interface CostStep { label: string; cat: string; tool?: string; usd: number }
export interface CostRow {
  v: number; id: string; at: string; src: 'loom' | 'outside'; roomId?: string; room?: string; sessionId?: string;
  project?: string; prompt: string; kind: string; ticket?: string; model?: string; usd: number;
  by: Record<string, number>; tokens?: { in: number; out: number; cacheRead: number; cacheWrite: number };
  models?: Record<string, number>; durationMs?: number; turns?: number; steps?: CostStep[];
  redraws?: { count: number; usd: number }; figma?: { usd: number; subject?: string; shotsUsd?: number; files?: string[]; screen?: string; count?: number; baseline?: number; pass?: boolean; loomOnly?: boolean; via?: string };
  outcome?: string; cap?: number | null; estimated?: boolean; scaled?: number; reconciled?: number;
  /** Context size per main turn (docs/cheap-runs.md §8); first is the base when the session was fresh. */
  ctx?: { first: number; median: number; max: number; fresh: boolean };
}
export interface Estimate { kind: string; n: number; median?: number; p90?: number }
interface HistoryState { state: 'idle' | 'loading' | 'ready' | 'error'; done: number; total: number; error: string; count: number; at: number }
interface Bridge {
  rows(): Promise<{ ledger: CostRow[]; history: CostRow[]; state: HistoryState }>;
  refresh(): Promise<boolean>;
  estimate(kind: string): Promise<Estimate>;
  onState(cb: (s: HistoryState) => void): () => void;
}
const bridge = (): Bridge | undefined => (window as unknown as { loom?: { cost?: Bridge } }).loom?.cost;

/** Colours of the categories: Figma in violet, code in blue, the rest quieter. One place, used by every bar. */
export const CAT_COLOR: Record<string, string> = {
  'figma-write': 'oklch(0.55 0.2 295)', 'figma-read': 'oklch(0.75 0.12 295)', code: 'oklch(0.58 0.17 258)', read: 'oklch(0.72 0.11 230)',
  checks: 'oklch(0.66 0.13 165)', jira: 'oklch(0.75 0.14 70)', web: 'oklch(0.72 0.1 195)', helpers: 'oklch(0.68 0.15 15)',
  prompt: 'oklch(0.8 0.02 260)', answer: 'oklch(0.7 0.08 275)', context: 'oklch(0.88 0.01 260)', other: 'oklch(0.62 0.02 260)',
  unallocated: 'oklch(0.94 0.005 260)',
};
export const CAT_ORDER = ['figma-write', 'figma-read', 'code', 'checks', 'read', 'jira', 'web', 'helpers', 'answer', 'prompt', 'context', 'other', 'unallocated'];

/** "$0.84", "$12.40", "under $0.01". */
export function usd(v: number | undefined | null): string {
  const x = v ?? 0;
  if (x > 0 && x < 0.01) return 'under $0.01';
  return `$${x >= 100 ? x.toFixed(0) : x.toFixed(2)}`;
}
/** "4 min", "38 s", "1 h 12 min". */
export function took(ms: number | undefined): string {
  const s = Math.round((ms ?? 0) / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
export function tokens(n: number): string { return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n); }
export const catLabel = (c: string): string => T.cost.cats[c] ?? c;
export const kindLabel = (k: string): string => T.cost.kinds[k] ?? k;
/** The parts of a split in the order every bar uses, with their share. */
export function parts(by: Record<string, number>): { cat: string; usd: number; pct: number }[] {
  const total = Object.values(by).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(by).filter(([, v]) => v > 0)
    .sort((a, b) => (CAT_ORDER.indexOf(a[0]) - CAT_ORDER.indexOf(b[0])) || b[1] - a[1])
    .map(([cat, v]) => ({ cat, usd: v, pct: (v / total) * 100 }));
}
const figmaGroup = (c: string) => (c.startsWith('figma') ? 'figma' : c);
/** "Carrying context 70% · Figma 22%": the biggest part, and Figma whenever there is any (both Figma parts together). */
export function topLine(by: Record<string, number>): string {
  const g: Record<string, number> = {};
  for (const [k, v] of Object.entries(by)) if (k !== 'unallocated') g[figmaGroup(k)] = (g[figmaGroup(k)] ?? 0) + v;
  const total = Object.values(by).reduce((a, b) => a + b, 0) || 1;
  const name = (k: string) => (k === 'figma' ? T.cost.figma : catLabel(k));
  const pct = (v: number) => Math.round((v / total) * 100);
  const best = Object.entries(g).sort((a, b) => b[1] - a[1])[0];
  if (!best) return '';
  const first = T.cost.top(name(best[0]), pct(best[1]));
  return best[0] !== 'figma' && g['figma'] ? `${first} · ${T.cost.top(T.cost.figma, Math.max(1, pct(g['figma'])))}` : first;
}
export function sumBy(rows: CostRow[]): Record<string, number> {
  const by: Record<string, number> = {};
  for (const r of rows) for (const [k, v] of Object.entries(r.by ?? {})) by[k] = (by[k] ?? 0) + v;
  return by;
}

@Injectable({ providedIn: 'root' })
export class CostService {
  private readonly zone = inject(NgZone);
  readonly ledger = signal<CostRow[]>([]);
  readonly history = signal<CostRow[]>([]);
  readonly state = signal<HistoryState>({ state: 'idle', done: 0, total: 0, error: '', count: 0, at: 0 });
  readonly connected = !!bridge();
  /** Everything, newest first. */
  readonly rows = computed(() => [...this.ledger(), ...this.history()].sort((a, b) => (a.at < b.at ? 1 : -1)));

  constructor() {
    const b = bridge();
    if (!b) return;
    let lastAt = 0;
    b.onState((s) => this.zone.run(() => {
      this.state.set(s);
      // History finished (or was read again): take the new rows.
      if (s.state === 'ready' && s.at !== lastAt) { lastAt = s.at; void this.load(); }
    }));
    void this.load();
  }

  async load(): Promise<void> {
    const r = await bridge()?.rows();
    if (!r) return;
    this.zone.run(() => { this.ledger.set(r.ledger ?? []); this.history.set(r.history ?? []); this.state.set(r.state); });
  }
  refresh(): void { void bridge()?.refresh(); }
  /** A command just finished: its row is shown everywhere at once. */
  add(row: CostRow): void {
    if (!row?.id || this.ledger().some((x) => x.id === row.id)) return;
    this.ledger.update((l) => [...l, row]);
  }
  roomTotal(roomId: string): number { return this.ledger().filter((r) => r.roomId === roomId).reduce((a, r) => a + r.usd, 0); }
  ticketRows(key: string): CostRow[] { return this.rows().filter((r) => r.ticket === key); }
  /** Spent since a moment. */
  since(ms: number, rows = this.rows()): CostRow[] { return rows.filter((r) => Date.parse(r.at) >= ms); }
  readonly week = computed(() => this.since(Date.now() - 7 * 864e5).reduce((a, r) => a + r.usd, 0));
}
