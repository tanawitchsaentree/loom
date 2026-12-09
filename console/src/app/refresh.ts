import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { WorkspaceService } from './workspace';
import { ProtoServerService } from './proto-server';
import { ago } from './streams';

/** One shared refresh for tickets (Jira) and the PI plan (Confluence), and a ticket's Confluence docs (electron/refresh.cjs). */
export interface Problem { source: string; kind: 'token' | 'network' | 'first' | 'missing' | 'other'; why: string; fix: string; step: string }
export interface RefreshState {
  status: 'idle' | 'running' | 'done' | 'failed'; key: string; startedAt: number; finishedAt: number; ms: number; problems: Problem[]; auto: boolean;
  jiraAt: string | null; refreshed: Record<string, string>; tokens: { jira: boolean; confluence: boolean };
}
export interface Doc { id: string | null; url: string; from: string; title: string; space: string; editedAt: string | null; version: number | null; opened: number | null; changed: boolean; problem: string | null }
export interface DocList { key: string; checkedAt: string | null; docs: Doc[]; problems: Problem[] }
interface Bridge {
  state(): Promise<RefreshState>;
  run(key?: string): Promise<RefreshState>;
  auto(): Promise<RefreshState>;
  docs(key: string): Promise<DocList>;
  refreshDocs(key: string): Promise<DocList>;
  openDoc(id: string): Promise<boolean>;
  onState(cb: (s: RefreshState) => void): () => void;
}
const bridge = (): Bridge | undefined => (window as unknown as { loom?: { refresh?: Bridge } }).loom?.refresh;

@Injectable({ providedIn: 'root' })
export class RefreshService {
  private readonly zone = inject(NgZone);
  private readonly ws = inject(WorkspaceService);
  private readonly proto = inject(ProtoServerService);
  readonly available = !!bridge();
  readonly state = signal<RefreshState | null>(null);
  /** The ticket whose own refresh is running (the list's Refresh is key ''). */
  readonly busyKey = computed(() => (this.state()?.status === 'running' ? this.state()!.key : null));
  readonly running = computed(() => this.state()?.status === 'running');
  /** A failure the designer should see: a quiet auto run only shows when it failed. */
  readonly failure = computed(() => (this.state()?.status === 'failed' ? this.state()!.problems[0] ?? null : null));
  readonly dismissed = signal(0);
  readonly docs = signal<Record<string, DocList>>({});
  readonly docsBusy = signal<string | null>(null);

  constructor() {
    const b = bridge();
    if (!b) return;
    b.onState((s) => this.zone.run(() => {
      const was = this.state()?.status;
      this.state.set(s);
      if (was === 'running' && s.status !== 'running') { void this.ws.load(); void this.proto.refreshData(); }
    }));
    void b.state().then((s) => this.state.set(s));
    // Once on start, quietly, when the tickets are older than six hours.
    setTimeout(() => void b.auto().then((s) => this.state.set(s)), 4000);
  }

  /** "Updated 3 h ago" for the list, or for one ticket when it was refreshed on its own since. */
  updated(key?: string): string {
    const s = this.state();
    if (!s) return '';
    const one = key ? s.refreshed?.[key] : null;
    const at = one && (!s.jiraAt || one > s.jiraAt) ? one : s.jiraAt;
    return at ? `Updated ${ago(at)}` : 'Not updated yet';
  }
  run(key?: string): void {
    const b = bridge();
    if (!b || this.running()) return;
    this.dismissed.set(0);
    void b.run(key).then((s) => this.zone.run(() => this.state.set(s)));
  }

  async loadDocs(key: string): Promise<void> {
    const b = bridge();
    if (!b) return;
    const list = await b.docs(key);
    this.docs.update((d) => ({ ...d, [key]: list }));
    if (!list.checkedAt) await this.refreshDocs(key);
  }
  async refreshDocs(key: string): Promise<void> {
    const b = bridge();
    if (!b || this.docsBusy()) return;
    this.docsBusy.set(key);
    try {
      const list = await b.refreshDocs(key);
      this.docs.update((d) => ({ ...d, [key]: list }));
    } finally { this.docsBusy.set(null); }
  }
  async openDoc(key: string, id: string): Promise<void> {
    const b = bridge();
    if (!b) return;
    await b.openDoc(id);
    const list = await b.docs(key);
    this.docs.update((d) => ({ ...d, [key]: list }));
  }
}
