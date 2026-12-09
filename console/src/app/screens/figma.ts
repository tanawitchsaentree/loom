import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Brand } from '../brand';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight, lucideCircleCheck, lucideLayoutDashboard, lucideLink, lucideLoaderCircle, lucideMessageSquare, lucideOctagonX, lucidePenTool, lucideScanSearch, lucideSparkles } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { T } from '../content';
import { LoomStore } from '../store';
import { AgentService } from '../agent';


// The figma-pipeline (scripts/figma-pipeline in the prototype repo) seen from the designer's seat:
// what is in the Kit, what uses what, where a new thing would go, and one press to check or plan.

interface Artifact { id: string; kind: string; figma: { file: string; page: string; name: string }; spec: string; code: string[]; uses: string[] }
interface Rule { id: string; change: string; kinds: string[]; why: string; blocked?: { what: string; why: string } }
interface Pipe { manifest: { files: Record<string, { fileKey: string; role: string }>; owners: { kit: string }; artifacts: Artifact[] }; router: { rules: Rule[] }; changedAt: string; error?: string }
type Bridge = { figma(): Promise<Pipe>; figmaCheck(): Promise<{ ok: boolean; text: string }> };
const bridge = (): Bridge | undefined => (window as unknown as { loom?: Bridge }).loom;

@Component({
  selector: 'loom-figma',
  imports: [HlmBadgeImports, HlmButtonImports, NgIcon, Brand],
  providers: [provideIcons({ lucideArrowRight, lucideCircleCheck, lucideLayoutDashboard, lucideLink, lucideLoaderCircle, lucideMessageSquare, lucideOctagonX, lucidePenTool, lucideScanSearch, lucideSparkles })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  templateUrl: './figma.html',
})
export class Figma {
  protected readonly T = T;
  private readonly store = inject(LoomStore);
  private readonly agent = inject(AgentService);
  /** Screens Loom can match by itself (a route, fit-run.mjs and a baseline in the repo). */
  protected readonly matchable = signal<string[]>([]);
  protected readonly pipe = signal<Pipe | null>(null);
  protected readonly loading = signal(true);
  protected readonly check = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly checking = signal(false);
  protected readonly selected = signal<string | null>(null);

  protected readonly artifacts = computed(() => this.pipe()?.manifest?.artifacts ?? []);
  protected readonly byId = computed(() => Object.fromEntries(this.artifacts().map((a) => [a.id, a])));
  /** Grouped by the Figma page they sit on, in the Kit's page order. */
  protected readonly groups = computed(() => {
    const out = new Map<string, Artifact[]>();
    for (const a of this.artifacts()) out.set(a.figma.page, [...(out.get(a.figma.page) ?? []), a]);
    return [...out.entries()].map(([page, items]) => ({ page, items }));
  });
  protected readonly current = computed(() => this.byId()[this.selected() ?? ''] ?? null);
  protected readonly usedBy = computed(() => {
    const id = this.selected();
    return id ? this.artifacts().filter((a) => a.uses.includes(id)) : [];
  });
  protected readonly files = computed(() => Object.entries(this.pipe()?.manifest?.files ?? {}).map(([k, f]) => ({ k, ...f })));

  constructor() { void this.load(); void this.agent.matchable().then((l) => this.matchable.set(l.map((x) => x.name))); }
  protected matchName(a: Artifact): string | null {
    const n = a.kind === 'screen' && a.spec.startsWith('figma-doc-screen:') ? a.spec.slice('figma-doc-screen:'.length) : null;
    return n && this.matchable().includes(n) ? n : null;
  }
  protected async match(name: string): Promise<void> {
    const room = await this.agent.matchScreen(name);
    if (room) this.store.showRoom(room.id);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    const b = bridge();
    this.pipe.set(b ? await b.figma() : { error: 'not-in-app' } as Pipe);
    this.loading.set(false);
  }
  protected async checkLinks(): Promise<void> {
    const b = bridge();
    if (!b) return;
    this.checking.set(true);
    this.check.set(await b.figmaCheck());
    this.checking.set(false);
  }
  protected checkFigma(): void {
    this.store.ask({ key: 'figma:audit', title: T.figma.auditTitle, context: this.context('the whole Claims Kit'), send: T.figma.auditPrompt });
  }
  protected planChange(a?: Artifact): void {
    this.store.ask({
      key: a ? `figma:${a.id}` : 'figma:plan',
      title: a ? `Figma · ${a.figma.name}` : `Figma · ${T.figma.planChange}`,
      context: this.context(a ? `${a.figma.name} (${a.kind}, ${a.figma.page}), manifest id ${a.id}, spec ${a.spec}` : 'a change in the Claims Kit'),
    });
  }
  private context(about: string): string {
    return [
      'Page: Figma',
      `About: ${about}`,
      'Use the figma-pipeline skill. Plan first with `node scripts/figma-pipeline/cli.mjs plan ...` and show the plan JSON exactly as printed, in a ```json block, so Loom shows it as a card. Build nothing until the designer presses Go.',
      'Only the Claims Kit (EjNi6o8f17n4Xg9CbKpQ8N) may be written. The team file and the libraries are read-only.',
    ].join('\n');
  }
  protected name(id: string): string { return this.byId()[id]?.figma.name ?? id; }
  protected specLabel(spec: string): string {
    const [type, key] = spec.split(/:(.*)/s);
    return ({ 'figma-doc': 'Doc spec', 'figma-doc-screen': 'Screen spec', recipe: 'Recipe', example: 'Example script', 'recipe-index': 'Recipe index' } as Record<string, string>)[type] + (key ? ` · ${key}` : '');
  }
  protected kind(k: string): string { return T.figma.kinds[k] ?? k; }
}
