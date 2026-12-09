import { Injectable, NgZone, inject, signal } from '@angular/core';

/** The prototype's dev server on this machine (electron/proto-server.cjs), for the Workspace page. */
export interface ProtoState { status: 'off' | 'checking' | 'starting' | 'up' | 'failed'; url: string; ours: boolean; note: string; log: string; startedAt: number }
export interface WsData { at: string | null; stale: boolean; why: '' | 'missing' | 'old' | 'changed'; changedFile: string; jiraToken: boolean }
interface Bridge {
  state(): Promise<ProtoState>;
  look(): Promise<ProtoState>;
  ensure(): Promise<ProtoState>;
  stop(): Promise<ProtoState>;
  data(): Promise<WsData>;
  open(url: string): Promise<boolean>;
  onState(cb: (s: ProtoState) => void): () => void;
}
const bridge = (): Bridge | undefined => (window as unknown as { loom?: { proto?: Bridge } }).loom?.proto;

@Injectable({ providedIn: 'root' })
export class ProtoServerService {
  private readonly zone = inject(NgZone);
  readonly state = signal<ProtoState>({ status: 'off', url: '', ours: false, note: '', log: '', startedAt: 0 });
  readonly data = signal<WsData | null>(null);
  readonly available = !!bridge();

  constructor() {
    const b = bridge();
    if (!b) return;
    b.onState((s) => this.zone.run(() => this.state.set(s)));
    void b.state().then((s) => this.state.set(s));
  }
  /** Find a dev server that already runs, on any port, without starting one. */
  async look(): Promise<ProtoState> {
    const b = bridge();
    if (!b) return this.state();
    const s = await b.look();
    this.state.set(s);
    return s;
  }
  async ensure(): Promise<ProtoState> {
    const b = bridge();
    if (!b) return this.state();
    const s = await b.ensure();
    this.state.set(s);
    return s;
  }
  async refreshData(): Promise<void> { const b = bridge(); if (b) this.data.set(await b.data()); }
  open(url: string): void { void bridge()?.open(url); }
  stop(): void { void bridge()?.stop(); }
}
