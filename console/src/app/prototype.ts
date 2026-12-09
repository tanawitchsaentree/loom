import { Injectable, computed, signal } from '@angular/core';

// The real claim-management prototype, opened inside Loom's Preview. Cases come from the
// prototype's own ticket files: ?pt=<ticket>&ac=<AC> is how it opens one (PrototypeEntryService).

export interface Source {
  id: 'main' | 'local' | 'ideas';
  name: string;
  base: string;
  note: string;
}

export const SOURCES: Source[] = [
  {
    id: 'main', name: 'Main link', base: 'https://tanawitchsaentree.github.io/claim-management-prototype',
    note: 'The shared link. It changes with every deploy, so it is not a frozen version.',
  },
  {
    id: 'local', name: 'My machine', base: 'http://localhost:4200',
    note: 'Your own copy, from npm start in the prototype repo. Shows changes you have not deployed.',
  },
  {
    id: 'ideas', name: 'Ideas on this machine', base: 'http://localhost:4310',
    note: 'One local server shows every idea on today\'s main. Only the files an idea changes are swapped, so switching takes seconds.',
  },
];

export const PERSONAS = [
  { id: 'usr-mara', name: 'Mara Mustermann', role: 'Claims handler' },
  { id: 'usr-klaus', name: 'Klaus Schmidt', role: 'KCM' },
  { id: 'usr-tobias', name: 'Tobias Grau', role: 'Claims manager' },
];

export const SIZES = [
  { id: 'fill', name: 'Fill the space', width: 0 },
  { id: 'wide', name: 'Wide 1440', width: 1440 },
  { id: 'laptop', name: 'Laptop 1280', width: 1280 },
  { id: 'narrow', name: 'Narrow 1024', width: 1024 },
  { id: 'phone', name: 'Phone 390', width: 390 },
];

export interface TicketRef {
  id: string;
  file: string;
  module: string;
  title: string;
}

export interface AcRef {
  id: string;
  statement: string;
  plainStatement?: string;
  buildStatus: 'done' | 'partial' | 'todo';
  howToTest: { route: string; trigger?: string; expectedResult?: string };
  setup?: { stateOverrides?: { activePersona?: string } };
}

export interface Ticket {
  ticketId: string;
  title: string;
  acceptanceCriteria: AcRef[];
}

type LoomBridge = { fetchJson: (url: string) => Promise<unknown> };
const bridge = (): LoomBridge | undefined => (window as unknown as { loom?: LoomBridge }).loom;

/** True inside the Loom app. In a plain browser there is no webview and no bridge. */
export const inApp = () => !!bridge();

@Injectable({ providedIn: 'root' })
export class PrototypeService {
  readonly sourceId = signal<Source['id']>('main');
  /** With the Ideas source: which idea branch is in place (null = main today). Part of the cache key. */
  readonly idea = signal<string | null>(null);
  readonly source = computed(() => SOURCES.find((s) => s.id === this.sourceId())!);
  readonly tickets = signal<TicketRef[] | null>(null);
  readonly error = signal<string | null>(null);
  private readonly cache = new Map<string, Ticket>();

  async loadTickets(): Promise<void> {
    this.error.set(null);
    this.tickets.set(null);
    try {
      const data = (await bridge()!.fetchJson(`${this.source().base}/tickets/index.json`)) as { tickets: TicketRef[] };
      this.tickets.set(data.tickets);
    } catch (e) {
      this.tickets.set([]);
      this.error.set(this.sourceId() === 'ideas'
        ? 'The idea server is not running yet, or it stopped. Pick the idea again to start it.'
        : this.sourceId() === 'local'
        ? 'Your machine is not running the prototype. Start it with npm start in the prototype repo, or switch to Main link.'
        : /fetch failed|ENOTFOUND|ECONN|network|timed? ?out/i.test(String(e)) ? 'Loom could not reach the shared link. Check the network or the VPN, or switch to My machine if the prototype runs there.'
        : `Could not read the prototype's tickets. ${e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : ''}`);
    }
  }

  async ticket(ref: TicketRef): Promise<Ticket> {
    const key = `${this.sourceId()}:${this.sourceId() === 'ideas' ? this.idea() ?? 'main' : ''}:${ref.file}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const t = (await bridge()!.fetchJson(`${this.source().base}/tickets/${ref.file}`)) as Ticket;
    this.cache.set(key, t);
    return t;
  }

  /** The address that opens one case: the AC's route with the ticket and AC attached. */
  caseUrl(ticketId: string, ac: AcRef): string {
    const route = ac.howToTest.route.startsWith('/') ? ac.howToTest.route : `/${ac.howToTest.route}`;
    const sep = route.includes('?') ? '&' : '?';
    return `${this.source().base}${route}${sep}pt=${encodeURIComponent(ticketId)}&ac=${encodeURIComponent(ac.id)}`;
  }

  pageUrl(path: string): string {
    return `${this.source().base}${path}`;
  }
}

/** AC text is markdown with **Opens:** / **You see:** parts. Plain words for the strip. */
export function plain(md: string | undefined): string {
  return (md ?? '').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
}
