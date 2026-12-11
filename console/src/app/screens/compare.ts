import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCopy, lucideX } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmSwitchImports } from '@spartan-ng/helm/switch';
import { toast } from 'ngx-sonner';
import { T } from '../content';
import { COMMANDS, type WsProposal, WorkspaceService } from '../workspace';

/** One case picture, loaded through the app. */
@Component({
  selector: 'loom-shot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (url()) { <img [src]="url()" [alt]="alt()" class="bg-muted w-full rounded-md border object-cover object-top" [class]="tall() ? 'aspect-auto' : 'aspect-[16/10]'" /> }
    @else { <div class="bg-muted/50 text-muted-foreground grid aspect-[16/10] place-items-center rounded-md border border-dashed text-xs">{{ loading() ? '' : T.compare.missing }}</div> }
  `,
})
export class Shot {
  readonly ticket = input.required<string>();
  readonly set = input.required<string>();
  readonly file = input<string | null>(null);
  readonly alt = input('');
  readonly tall = input(false);
  protected readonly T = T;
  protected readonly url = signal<string | null>(null);
  protected readonly loading = signal(true);
  private readonly ws = inject(WorkspaceService);
  constructor() {
    effect(() => {
      const [t, s, f] = [this.ticket(), this.set(), this.file()];
      this.url.set(null);
      if (!f) { this.loading.set(false); return; }
      this.loading.set(true);
      void this.ws.picture(t, s, f).then((u) => { this.url.set(u); this.loading.set(false); });
    });
  }
}

interface Column { set: string; label: string; sub: string; idea: WsProposal | null }

@Component({
  selector: 'loom-compare',
  imports: [
    HlmBadgeImports, HlmButtonImports, HlmDialogImports, HlmEmptyImports, HlmLabelImports, HlmNativeSelectImports, HlmSwitchImports,
    NgIcon, NgTemplateOutlet, Shot,
  ],
  providers: [provideIcons({ lucideCopy, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './compare.html',
})
export class Compare {
  readonly id = input<string>();
  protected readonly ws = inject(WorkspaceService);
  protected readonly T = T;
  protected readonly C = COMMANDS;
  protected readonly onlyChanged = signal(false);
  protected readonly picked = signal<string>('');
  protected readonly big = signal<{ ac: string; set: string } | null>(null);

  protected readonly withShots = computed(() => this.ws.tickets().filter((t) => Object.keys(t.shots).length));
  protected readonly ticket = computed(() => this.withShots().find((t) => t.key === (this.picked() || this.id())) ?? this.withShots()[0] ?? null);
  /**
   * The baseline: the agreed version when it has pictures, otherwise the working copy when it has
   * pictures, otherwise the first saved set. Before 2026-12-11 it fell back to the working copy even
   * without its pictures, so the Base column was all "No picture" and every other picture said Changed.
   */
  protected readonly baseline = computed(() => {
    const t = this.ticket();
    if (!t) return 'working';
    const agreed = t.final ? `v${t.final.version}` : null;
    if (agreed && t.shots[agreed]) return agreed;
    if (t.shots['working']) return 'working';
    return Object.keys(t.shots).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0] ?? 'working';
  });
  protected readonly columns = computed<Column[]>(() => {
    const t = this.ticket();
    if (!t) return [];
    const ideas = [...t.ideasOpen, ...t.ideasDecided];
    const label = (set: string): Column => {
      if (set === 'working') return { set, label: T.compare.working, sub: '', idea: null };
      const idea = ideas.find((i) => i.id.toLowerCase() === set);
      if (idea) return { set, label: T.compare.idea(set.split('-').pop() ?? ''), sub: idea.title, idea };
      return { set, label: set, sub: t.versions.find((v) => `v${v.version}` === set)?.status ?? '', idea: null };
    };
    const base = this.baseline();
    return [base, ...Object.keys(t.shots).filter((s) => s !== base)].map(label);
  });
  protected readonly rows = computed(() => {
    const t = this.ticket();
    if (!t) return [];
    const base = new Map((t.shots[this.baseline()]?.acs ?? []).map((a) => [a.ac, a]));
    return t.acs
      .map((ac) => {
        const cells = this.columns().map((c) => {
          const shot = t.shots[c.set]?.acs.find((a) => a.ac === ac.id) ?? null;
          const b = base.get(ac.id);
          return { col: c, shot, same: !!shot && !!b && shot.md5 === b.md5, compared: !!shot && !!b };
        });
        return { ac, cells, differs: cells.some((x, i) => i > 0 && x.compared && !x.same) };
      })
      .filter((r) => !this.onlyChanged() || r.differs);
  });

  constructor() {
    if (!this.ws.data()) void this.ws.load();
  }
  protected pick(v: string | null | undefined): void {
    this.picked.set(v ?? '');
    window.location.hash = `#/compare/${v}`;
  }
  protected copy(text: string): void {
    void navigator.clipboard?.writeText(text);
    toast.success(T.doc_copied);
  }
  protected when(iso: string | undefined): string {
    return iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  }
  protected colName(set: string): string {
    const c = this.columns().find((x) => x.set === set);
    return c ? (c.sub ? `${c.label}: ${c.sub}` : c.label) : set;
  }
  protected fileOf(set: string, ac: string): string | null {
    return this.ticket()?.shots[set]?.acs.find((a) => a.ac === ac)?.file ?? null;
  }
}
