import { Injectable, computed, signal } from '@angular/core';

// What a new machine still needs before Loom can work: Claude Code, the prototype folder, its data.
// Read from the main process (loom:setup); nothing here changes the machine except picking a folder.

export interface Setup { repo: string; fromEnv: boolean; exists: boolean; isGit: boolean; prototype: boolean; workspace: boolean; pipeline: boolean; claude: boolean; remote?: string }
type Bridge = { setup(): Promise<Setup>; pickRepo(): Promise<Setup> };
const bridge = (): Bridge | undefined => (window as unknown as { loom?: Bridge }).loom;

@Injectable({ providedIn: 'root' })
export class SetupService {
  readonly state = signal<Setup | null>(null);
  /** The repo is there and is a prototype: pages built from it can show. */
  readonly repoOk = computed(() => { const s = this.state(); return !!s && s.exists && s.isGit && s.prototype; });
  /** Everything Loom needs to work. Until then Today leads with setup. */
  readonly ready = computed(() => { const s = this.state(); return !!s && this.repoOk() && s.claude && s.workspace; });
  readonly missing = computed(() => {
    const s = this.state();
    if (!s) return 0;
    return [s.claude, this.repoOk(), s.workspace].filter((x) => !x).length;
  });

  constructor() { void this.load(); }
  async load(): Promise<void> { const b = bridge(); if (b) this.state.set(await b.setup()); }
  /** Pick the folder; the pages read it again, so the window starts fresh. */
  async pick(): Promise<void> {
    const b = bridge();
    if (!b) return;
    const before = this.state()?.repo;
    const s = await b.pickRepo();
    this.state.set(s);
    if (s.repo && s.repo !== before) location.reload();
  }
}
