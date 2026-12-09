import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideEye, lucideGitBranch, lucideGitMerge, lucideLock, lucideRocket, lucideTriangleAlert, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { T } from '../content';
import { LoomStore } from '../store';
import { type TicketView, type WsProposal, WorkspaceService } from '../workspace';

interface Result { ok: boolean; message: string; commit?: string; version?: number; tag?: string; status?: string; id?: string; branch?: string }
interface Preview { ok: boolean; message?: string; id: string; title?: string; branch: string | null; commits: string[]; files: string[]; conflicts: string[]; blocked: string }
interface Bridge {
  freeze(a: { key: string; summary: string; status: 'Presented' | 'Final'; decidedBy?: string }): Promise<Result>;
  propose(a: { key: string; title: string; source?: string }): Promise<Result>;
  preview(id: string): Promise<Preview>;
  merge(a: { id: string; decidedBy?: string }): Promise<Result>;
  reject(a: { id: string; reason: string }): Promise<Result>;
}
const bridge = (): Bridge | undefined => (window as unknown as { loom?: { versions?: Bridge } }).loom?.versions;
type Form = null | 'presented' | 'final' | 'propose' | { reject: string } | { merge: string };

/**
 * A ticket's versions and ideas, done from Loom: freeze, propose, merge (after seeing what it brings),
 * reject. Each runs the prototype's own proto:version command and is committed. Publishing a frozen
 * link or deploying the main link leaves the machine, so those go to the Claude room and its card.
 */
@Component({
  selector: 'loom-version-actions',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({ lucideCheck, lucideEye, lucideGitBranch, lucideGitMerge, lucideLock, lucideRocket, lucideTriangleAlert, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-actions.html',
})
export class VersionActions {
  protected readonly T = T;
  private readonly ws = inject(WorkspaceService);
  private readonly store = inject(LoomStore);
  readonly t = input.required<TicketView>();
  readonly mode = input.required<'versions' | 'ideas'>();
  readonly showIdea = output<string>();

  protected readonly form = signal<Form>(null);
  protected readonly busy = signal(false);
  protected readonly result = signal<Result | null>(null);
  protected readonly preview = signal<Preview | null>(null);
  protected readonly summary = signal('');
  protected readonly decidedBy = signal('');
  protected readonly title = signal('');
  protected readonly source = signal('');
  protected readonly reason = signal('');
  /** Final waits for every assumed and open note; Claude's calls do not count as decided. */
  protected readonly finalWhy = computed(() => {
    const b = this.t().blocking;
    return b.length ? `Waiting for the BA: ${b.map((n) => n.id).join(', ')}` : '';
  });
  protected readonly latest = computed(() => this.t().versions.at(-1) ?? null);
  protected readonly ideas = computed(() => [...this.t().ideasOpen, ...this.t().ideasDecided]);
  protected readonly available = !!bridge();

  protected isForm(kind: string, id?: string): boolean {
    const f = this.form();
    if (typeof f === 'string' || f === null) return f === kind;
    return kind === 'reject' ? 'reject' in f && f.reject === id : 'merge' in f && f.merge === id;
  }
  protected openForm(f: Form): void { this.form.set(f); this.result.set(null); this.preview.set(null); }
  private async done(r: Result | undefined): Promise<void> {
    this.busy.set(false);
    if (!r) return;
    this.result.set(r);
    if (r.ok) { this.form.set(null); this.summary.set(''); this.title.set(''); this.source.set(''); this.reason.set(''); await this.ws.load(); }
  }
  protected async freeze(status: 'Presented' | 'Final'): Promise<void> {
    const b = bridge();
    if (!b || this.busy()) return;
    this.busy.set(true);
    await this.done(await b.freeze({ key: this.t().key, summary: this.summary(), status, decidedBy: this.decidedBy() }));
  }
  protected async propose(): Promise<void> {
    const b = bridge();
    if (!b || this.busy()) return;
    this.busy.set(true);
    await this.done(await b.propose({ key: this.t().key, title: this.title(), source: this.source() }));
  }
  protected async askMerge(p: WsProposal): Promise<void> {
    const b = bridge();
    if (!b) return;
    this.openForm({ merge: p.id });
    this.preview.set(await b.preview(p.id));
  }
  protected async merge(p: WsProposal): Promise<void> {
    const b = bridge();
    if (!b || this.busy()) return;
    this.busy.set(true);
    await this.done(await b.merge({ id: p.id, decidedBy: this.decidedBy() }));
  }
  protected async reject(p: WsProposal): Promise<void> {
    const b = bridge();
    if (!b || this.busy()) return;
    this.busy.set(true);
    await this.done(await b.reject({ id: p.id, reason: this.reason() }));
  }
  /** Leaves the machine: Claude runs it and Loom's outward card asks first. Never automatic. */
  protected publish(n: number): void {
    const t = this.t();
    this.store.ask({
      key: `ticket:${t.key}`, title: `${t.key} ${t.title}`, context: `Page: Tickets, Versions\nTicket: ${t.key}`,
      send: `Publish the frozen link for ${t.key} v${n}.`,
      task: `Task from Loom: publish the frozen version link. Run: node scripts/version-build.mjs ${t.key} ${n} --publish (it leaves the machine: Loom shows the outward card first). Then say the link and remind that the BA sees the main link only after npm run deploy and npm run verify:live.`,
    });
  }
  protected deploy(): void {
    const t = this.t();
    this.store.ask({
      key: `ticket:${t.key}`, title: `${t.key} ${t.title}`, context: `Page: Tickets, Versions\nTicket: ${t.key}`,
      send: 'Deploy the main link so the BA sees the latest.',
      task: 'Task from Loom: deploy the main link. In this order: git push origin main, then npm run deploy, then npm run verify:live (never CI). Each push or deploy leaves the machine, so Loom shows the outward card first. Report what verify:live says.',
    });
  }
  protected val(e: Event): string { return (e.target as HTMLInputElement).value; }
}
