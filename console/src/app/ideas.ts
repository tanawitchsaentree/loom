import { Injectable, signal } from '@angular/core';

// Ideas, light: one worktree and one dev server on this machine show every idea (electron/ideas.cjs,
// docs/ideas-light.md). The window only asks "show this one" and listens to what the server is doing.

export interface Idea { branch: string; id: string; ticket: string; title: string; status: string; date: string; files: string[]; behind: number }
export interface IdeaState { status: 'off' | 'starting' | 'switching' | 'ready' | 'failed'; showing: string | null; note: string; url: string }

type Bridge = { ideas?: {
  list: () => Promise<{ ideas: Idea[]; error?: string }>;
  show: (branch: string | null) => Promise<IdeaState>;
  state: () => Promise<IdeaState>;
  stop: () => Promise<boolean>;
  onState: (cb: (s: IdeaState) => void) => () => void;
} };
const bridge = () => (window as unknown as { loom?: Bridge }).loom?.ideas;

export const IDEA_WORDS = {
  source: 'Ideas on this machine',
  sourceNote: 'Every idea is shown on today\'s main by one local server. Only the files an idea changes are swapped.',
  pick: 'Idea',
  main: 'Main today (no idea)',
  mainShort: 'Main today',
  starting: 'Starting the idea server (the first time takes about 10 s)',
  switching: 'Putting the idea in place',
  failed: 'The idea server stopped',
  none: 'No ideas for this ticket yet',
  files: (n: number) => `${n} file${n === 1 ? '' : 's'}`,
  show: 'Show in Preview',
};

@Injectable({ providedIn: 'root' })
export class IdeasService {
  readonly list = signal<Idea[]>([]);
  readonly error = signal<string | null>(null);
  readonly state = signal<IdeaState>({ status: 'off', showing: null, note: '', url: 'http://localhost:4310/' });
  /** An idea a page asked Preview to open (Tickets: Show in Preview). Preview takes it once. */
  readonly wanted = signal<string | null>(null);

  constructor() {
    const b = bridge();
    if (!b) return;
    b.onState((s) => this.state.set(s));
    void b.state().then((s) => this.state.set(s));
  }

  async load(): Promise<void> {
    const b = bridge();
    if (!b) return;
    const r = await b.list();
    this.list.set(r.ideas ?? []);
    this.error.set(r.error ?? null);
  }

  /** Puts main (null) or one idea in place and waits until the server has rebuilt. */
  async show(branch: string | null): Promise<IdeaState> {
    const b = bridge();
    if (!b) return this.state();
    const s = await b.show(branch);
    this.state.set(s);
    return s;
  }

  forTicket(key: string): Idea[] {
    const k = key.toUpperCase();
    return this.list().filter((i) => i.ticket === k);
  }
}
