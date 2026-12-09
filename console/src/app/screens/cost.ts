import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowDown, lucideArrowUp, lucideLoaderCircle, lucideMessageSquare, lucideRotateCw } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { CAT_COLOR, CostService, type CostRow, catLabel, kindLabel, parts, sumBy, took, usd } from '../cost';
import { T } from '../content';
import { SetupService } from '../setup';
import { LoomStore } from '../store';
import { CostStrip } from './cost-strip';

// Cost: what Claude spent, by period, by kind of work, on Figma, by ticket and model, and every command.
// A reading page (docs/space-rules.md): one column, Claude may sit beside it.

type Period = 'today' | 'week' | 'month';
type Source = 'all' | 'loom' | 'outside';
type Sort = 'at' | 'usd' | 'time';
const DAY = 864e5;
const total = (rs: CostRow[]) => rs.reduce((a, r) => a + r.usd, 0);
function group<K extends string>(rs: CostRow[], key: (r: CostRow) => K) {
  const m = new Map<K, CostRow[]>();
  for (const r of rs) { const k = key(r); m.set(k, [...(m.get(k) ?? []), r]); }
  return [...m].map(([k, xs]) => ({ key: k, rows: xs, usd: total(xs), n: xs.length })).sort((a, b) => b.usd - a.usd);
}

@Component({
  selector: 'loom-cost',
  imports: [HlmButtonImports, NgIcon, CostStrip],
  providers: [provideIcons({ lucideArrowDown, lucideArrowUp, lucideLoaderCircle, lucideMessageSquare, lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cost.html',
})
export class Cost {
  protected readonly T = T;
  protected readonly cost = inject(CostService);
  private readonly setup = inject(SetupService);
  private readonly store = inject(LoomStore);
  protected readonly usd = usd;
  protected readonly took = took;
  protected readonly color = CAT_COLOR;
  protected readonly catLabel = catLabel;
  protected readonly kindLabel = kindLabel;
  protected readonly Math = Math;

  protected readonly period = signal<Period>('week');
  protected readonly source = signal<Source>('all');
  protected readonly scope = signal<'project' | 'all'>('all');
  protected readonly sort = signal<Sort>('at');
  protected readonly shown = signal(50);
  protected readonly openRow = signal<string | null>(null);
  protected readonly periods: Period[] = ['today', 'week', 'month'];
  protected readonly sources: Source[] = ['all', 'loom', 'outside'];

  private readonly project = computed(() => this.setup.state()?.repo?.split('/').filter(Boolean).pop() ?? '');
  /** Every command the filters keep, any time. */
  private readonly base = computed(() => {
    const src = this.source(), proj = this.scope() === 'project' ? this.project() : '';
    return this.cost.rows().filter((r) => (src === 'all' || r.src === src) && (!proj || r.project === proj));
  });
  private readonly bounds = computed(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    return { now: now.getTime(), midnight, month, lastMonth, lastMonthSameDay: lastMonth + (now.getTime() - month) };
  });
  private between(a: number, b: number): CostRow[] { return this.base().filter((r) => { const t = Date.parse(r.at); return t >= a && t < b; }); }

  /** The three tiles: today, 7 days, this month, each against the same length before it. */
  protected readonly tiles = computed(() => {
    const b = this.bounds();
    const tile = (key: Period, now: number, before: number, word: (d: string) => string) => {
      const diff = now - before;
      const pct = before > 0 ? Math.round((Math.abs(diff) / before) * 100) : 0;
      return { key, usd: now, note: before <= 0 && now <= 0 ? '' : Math.abs(diff) < 0.005 ? T.cost.same : word(`${before > 0 ? pct + '% ' : usd(Math.abs(diff)) + ' '}${diff > 0 ? T.cost.more : T.cost.less}`), up: diff > 0 };
    };
    return [
      tile('today', total(this.between(b.midnight, b.now + 1)), total(this.between(b.midnight - DAY, b.midnight)), T.cost.vsYesterday),
      tile('week', total(this.between(b.now - 7 * DAY, b.now + 1)), total(this.between(b.now - 14 * DAY, b.now - 7 * DAY)), T.cost.vsWeek),
      tile('month', total(this.between(b.month, b.now + 1)), total(this.between(b.lastMonth, b.lastMonthSameDay)), T.cost.vsMonth),
    ];
  });

  /** The commands of the period picked. */
  protected readonly rows = computed(() => {
    const b = this.bounds();
    const from = this.period() === 'today' ? b.midnight : this.period() === 'week' ? b.now - 7 * DAY : b.month;
    return this.between(from, b.now + 1);
  });
  protected readonly spent = computed(() => total(this.rows()));

  protected readonly kinds = computed(() => {
    const g = group(this.rows(), (r) => r.kind);
    const max = g[0]?.usd || 1;
    return g.map((x) => ({ ...x, pct: (x.usd / max) * 100 }));
  });
  protected readonly where = computed(() => parts(sumBy(this.rows())));

  protected readonly figma = computed(() => {
    const fr = this.rows().filter((r) => r.kind.startsWith('figma'));
    const all = this.rows();
    const direct = all.reduce((a, r) => a + (r.figma?.usd ?? 0), 0);
    const shots = all.reduce((a, r) => a + (r.figma?.shotsUsd ?? 0), 0);
    const redraws = all.reduce((a, r) => a + (r.figma ? r.redraws?.usd ?? 0 : 0), 0);
    const subjects = group(all.filter((r) => r.figma), (r) => r.figma?.subject || r.ticket || T.cost.notNamed).slice(0, 8)
      .map((x) => ({ ...x, direct: x.rows.reduce((a, r) => a + (r.figma?.usd ?? 0), 0) }));
    return { usd: total(fr), n: fr.length, direct, shots, redraws, subjects, shotPct: direct ? Math.round((shots / direct) * 100) : 0, redrawPct: direct ? Math.round((redraws / direct) * 100) : 0 };
  });

  /** Is the context kept small? Base, per turn, turns, and what one Figma screen costs (docs/cheap-runs.md §8). */
  protected readonly context = computed(() => {
    const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    const side = (src: 'loom' | 'outside') => {
      const rs = this.rows().filter((r) => r.src === src && r.ctx);
      return {
        n: rs.length,
        base: med(rs.filter((r) => r.ctx!.fresh).map((r) => r.ctx!.first)),
        perTurn: med(rs.map((r) => r.ctx!.median)),
        max: rs.reduce((a, r) => Math.max(a, r.ctx!.max), 0),
        turns: med(rs.map((r) => r.turns ?? 0)),
      };
    };
    const screens = this.rows().filter((r) => r.kind === 'figma-build' && r.figma?.screen);
    return { loom: side('loom'), outside: side('outside'), screens: screens.length, perScreen: med(screens.map((r) => r.usd)), loomOnly: screens.filter((r) => r.figma?.loomOnly).length };
  });
  protected k(n: number): string { return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n); }

  protected readonly tickets = computed(() => {
    const g = group(this.rows(), (r) => r.ticket || '');
    const named = g.filter((x) => x.key), none = g.filter((x) => !x.key);
    return [...named.slice(0, 12), ...none];
  });
  protected readonly models = computed(() => {
    const m = new Map<string, number>();
    for (const r of this.rows()) {
      const ms = r.models && Object.keys(r.models).length ? r.models : { [r.model || 'unknown']: r.usd };
      for (const [k, v] of Object.entries(ms)) { const name = k.replace(/^.*?claude-/, ''); m.set(name, (m.get(name) ?? 0) + v); }
    }
    const list = [...m].sort((a, b) => b[1] - a[1]);
    const max = list[0]?.[1] || 1;
    return list.map(([name, v]) => ({ name, usd: v, pct: (v / max) * 100 }));
  });

  protected readonly table = computed(() => {
    const s = this.sort();
    const rs = [...this.rows()];
    if (s === 'usd') rs.sort((a, b) => b.usd - a.usd);
    else if (s === 'time') rs.sort((a, b) => (b.durationMs ?? 0) - (a.durationMs ?? 0));
    return rs;
  });

  protected when(at: string): string {
    const d = new Date(at);
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (new Date().toDateString() === d.toDateString()) return hm;
    return `${d.getDate()} ${d.toLocaleDateString('en', { month: 'short' })} ${hm}`;
  }
  protected toggle(id: string): void { this.openRow.set(this.openRow() === id ? null : id); }
  protected openRoom(r: CostRow): void { if (r.roomId) this.store.showRoom(r.roomId); }
  protected setSort(s: Sort): void { this.sort.set(s); this.shown.set(50); }
}
