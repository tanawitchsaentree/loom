import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBookOpen, lucideHeart, lucideCheck, lucideLightbulb, lucidePlus, lucideRotateCw, lucideUsers, lucideX } from '@ng-icons/lucide';
import { toast } from 'ngx-sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { T } from '../content';
import { InsightsService, type LoomEvent } from '../insights';

// Learn: what goes wrong again and again, and what the designer keeps correcting. Everything here is
// counted from this machine's own log and the repo's git history; a suggestion becomes a rule for
// Claude only when the designer presses Add.

interface Suggestion { id: string; rule: string; why: string; seen: number }
const count = <T,>(xs: T[], key: (x: T) => string) => [...xs.reduce((m, x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

@Component({
  selector: 'loom-learn',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({ lucideBookOpen, lucideHeart, lucideCheck, lucideLightbulb, lucidePlus, lucideRotateCw, lucideUsers, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './learn.html',
})
export class Learn {
  protected readonly T = T;
  protected readonly ins = inject(InsightsService);
  private readonly of = (t: string) => computed(() => this.ins.events().filter((e) => e.t === t));

  private readonly adjusts = this.of('adjust');
  private readonly decides = this.of('decide');
  private readonly gates = this.of('gate');
  private readonly errors = this.of('error');
  private readonly stops = this.of('stop');
  private readonly pages = this.of('page');
  private readonly sends = this.of('send');

  protected readonly days = computed(() => {
    const e = this.ins.events();
    return e.length ? Math.max(1, Math.round((Date.now() - new Date(e[0].at).getTime()) / 86400000)) : 0;
  });
  protected readonly totals = computed(() => ({ sends: this.sends().length, adjusts: this.adjusts().length, denied: this.decides().filter((d) => !d['allow']).length, gates: this.gates().length }));

  /** The repo: share of fix commits per month, the most recent first. */
  protected readonly months = computed(() => {
    const m = new Map<string, { fix: number; all: number }>();
    for (const c of this.ins.history()) {
      const k = c.date.slice(0, 7);
      const v = m.get(k) ?? { fix: 0, all: 0 };
      v.all++; if (/^fix(\(|:)/i.test(c.subject)) v.fix++;
      m.set(k, v);
    }
    return [...m.entries()].sort().map(([month, v]) => ({ month, ...v, share: v.all ? Math.round((v.fix / v.all) * 100) : 0 }));
  });
  protected readonly lastFixes = computed(() => this.ins.history().filter((c) => /^fix(\(|:)/i.test(c.subject)).slice(0, 5));

  /** Checks after work: which audits fail most. */
  protected readonly gateFails = computed(() => count(this.gates().flatMap((g) => (g['failed'] as string[]) ?? []), (x) => x));
  protected readonly gatePass = computed(() => { const g = this.gates(); return g.length ? Math.round((g.filter((x) => x['ok']).length / g.length) * 100) : null; });

  /** What the designer corrects. */
  protected readonly adjustHow = computed(() => count(this.adjusts(), (e) => String(e['how'])));
  protected readonly deniedTools = computed(() => count(this.decides().filter((d) => !d['allow']), (e) => String(e['tool'] ?? e['kind'] ?? 'plan')));
  protected readonly errorCodes = computed(() => count(this.errors(), (e) => String(e['code'])));

  /** How Loom is used: pages opened, and pages nobody opens. */
  protected readonly pageUse = computed(() => {
    const c = new Map(count(this.pages(), (e) => String(e['page'])));
    return (['today', 'tickets', 'screens', 'preview', 'compare', 'figma', 'learn', 'doctor'] as const).map((p) => ({ page: p, n: c.get(p) ?? 0 }));
  });
  protected readonly maxPage = computed(() => Math.max(1, ...this.pageUse().map((p) => p.n)));

  /** From what repeats, rules Claude could follow. Each one says what it saw. */
  protected readonly suggestions = computed<Suggestion[]>(() => {
    const out: Suggestion[] = [];
    const how = new Map(this.adjustHow());
    const S = T.learn.s;
    const add = (id: string, seen: number, min: number, rule: string, why: string) => { if (seen >= min) out.push({ id, rule, why, seen }); };
    add('short', how.get('Shorter') ?? 0, 3, S.short, S.shortWhy(how.get('Shorter') ?? 0));
    add('simple', how.get('Simpler words') ?? 0, 3, S.simple, S.simpleWhy(how.get('Simpler words') ?? 0));
    add('thai', how.get('In Thai') ?? 0, 2, S.thai, S.thaiWhy(how.get('In Thai') ?? 0));
    add('decision', how.get('Only the decision') ?? 0, 2, S.decision, S.decisionWhy(how.get('Only the decision') ?? 0));
    const deniedEdits = this.decides().filter((d) => !d['allow'] && ['Edit', 'Write', 'MultiEdit'].includes(String(d['tool']))).length;
    add('edits', deniedEdits, 3, S.edits, S.editsWhy(deniedEdits));
    add('stops', this.stops().length, 3, S.stops, S.stopsWhy(this.stops().length));
    for (const [audit, n] of this.gateFails()) add(`gate:${audit}`, n, 2, S.gate(audit), S.gateWhy(audit, n));
    return out.filter((s) => !this.ins.rules().includes(s.rule));
  });

  constructor() { void this.ins.load(); }
  protected async shareTaste(c: { text: string; from: string }): Promise<void> {
    const r = await this.ins.shareTaste(c.text, c.from);
    if (r.ok) toast.success(T.learn.shared(r.file ?? 'docs/design-taste.md')); else toast.error(r.message ?? '');
  }
  protected async share(c: { text: string; from: string }): Promise<void> {
    const r = await this.ins.share(c.text, c.from);
    if (r.ok) toast.success(T.learn.shared(r.file ?? 'docs/lessons.md')); else toast.error(r.message ?? '');
  }
  protected width(n: number, max: number): string { return `${Math.max(2, Math.round((n / max) * 100))}%`; }
  protected pageName(p: string): string { return (T.nav as Record<string, string>)[p] ?? p; }
  protected ago(e: LoomEvent | undefined): string { return e ? new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''; }
}
