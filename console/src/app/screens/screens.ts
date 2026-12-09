import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBot, lucideFileSearch, lucideLayoutGrid, lucideLock, lucidePencil, lucideShield, lucideUsers } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { T } from '../content';
import { buildScreens } from '../screen-list';
import { LoomStore } from '../store';
import { WorkspaceService } from '../workspace';

type Filter = 'all' | 'ours' | 'locked' | 'unknown';
const AREA: Record<string, string> = { claims: 'Claims', fnol: 'New claim (FNOL)', dashboard: 'Dashboard', portfolio: 'Portfolio', workspace: 'Workspace', tasks: 'Tasks' };

/** Screens from the real prototype: built from the routes every ticket's cases open. */
@Component({
  selector: 'loom-screens',
  imports: [HlmBadgeImports, HlmButtonImports, HlmEmptyImports, HlmToggleGroupImports, NgIcon],
  providers: [provideIcons({ lucideBot, lucideFileSearch, lucideLayoutGrid, lucideLock, lucidePencil, lucideShield, lucideUsers })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  templateUrl: './screens.html',
})
export class Screens {
  readonly id = input<string>();
  protected readonly ws = inject(WorkspaceService);
  private readonly store = inject(LoomStore);
  protected readonly T = T;
  protected readonly filters = Object.entries(T.screens.f) as [Filter, string][];
  protected readonly show = signal<Filter>('all');

  protected readonly all = computed(() => buildScreens(this.ws.tickets()));
  protected readonly list = computed(() => this.all().filter((s) =>
    this.show() === 'all' ? true : this.show() === 'ours' ? s.layer.id === 'ours' : this.show() === 'locked' ? s.layer.locked : s.layer.id === 'unknown'));
  protected readonly picked = computed(() => this.all().find((s) => s.id === this.id()) ?? this.list()[0]);
  /** The app's own map: the first part of the route is the area (claims, fnol, dashboard). */
  protected readonly areas = computed(() => {
    const m = new Map<string, ReturnType<typeof buildScreens>>();
    for (const s of this.list()) { const a = AREA[s.pattern.split('/').filter(Boolean)[0] ?? ''] ?? T.screens.areaOther; m.set(a, [...(m.get(a) ?? []), s]); }
    return [...m.entries()].map(([area, items]) => ({ area, items }));
  });

  constructor() {
    if (!this.ws.data()) void this.ws.load();
  }
  protected readonly layersShown = computed(() => {
    const seen = new Map<string, { id: string; code: string; chip: string; short: string }>();
    for (const sc of this.all()) seen.set(sc.layer.id, { id: sc.layer.id, code: sc.layer.code, chip: sc.layer.chip, short: sc.layer.name.replace(/ \(copy\)$/, '') });
    return [...seen.values()];
  });
  protected layerDot(id: string): string { return id === 'ours' ? 'bg-indigo-500' : id === 'unknown' ? 'bg-amber-500' : 'bg-zinc-400'; }
  protected setShow(v: unknown): void {
    if (v === 'all' || v === 'ours' || v === 'locked' || v === 'unknown') this.show.set(v);
  }
  protected ask(s: ReturnType<typeof buildScreens>[number]): void {
    this.store.ask({
      key: `screen:${s.id}`, title: `Screen: ${s.name}`,
      context: [
        'Page: Screens', `Screen: ${s.name}, route ${s.pattern}`, `Owner: ${s.layer.code} ${s.layer.name}, ${s.owner.owner} (from: ${s.owner.source})`,
        `Tickets with cases on it: ${s.tickets.map((t) => `${t.key} (${t.cases})`).join(', ')}`,
      ].join('\n'),
    });
  }
}
