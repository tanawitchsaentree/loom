import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { DevTicket, TicketAc, TicketIndexEntry } from '../models/ticket.model';
import { MockStateService } from '../mock/state/mock-state.service';
import { ScenarioStageService } from '../scenario/scenario-stage.service';

const LAST_KEY = 'dev-banner:ticket';

/**
 * Tickets as runnable specs (PROJECT.md). Reads public/tickets/index.json and the ticket files
 * it lists; an empty or missing index is normal in a fresh project. Apply = reset the mock
 * state, apply the AC's stateOverrides, go to its route, run its post-land hooks.
 */
@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly router = inject(Router);
  private readonly state = inject(MockStateService);
  private readonly stages = inject(ScenarioStageService);

  readonly index = signal<TicketIndexEntry[]>([]);
  readonly current = signal<DevTicket | null>(null);

  async load(): Promise<void> {
    this.index.set(await this.fetchJson<TicketIndexEntry[]>('tickets/index.json', []));
  }

  async open(entry: TicketIndexEntry | undefined): Promise<void> {
    this.current.set(entry ? await this.fetchJson<DevTicket | null>(`tickets/${entry.file}`, null) : null);
    if (entry) localStorage.setItem(LAST_KEY, entry.ticketId);
  }

  /** The ticket picked last time, so a reload or a new tab keeps the reviewer's place. */
  async reopenLast(): Promise<void> {
    const id = localStorage.getItem(LAST_KEY);
    if (id && !this.current()) await this.open(this.index().find(t => t.ticketId === id));
  }

  /**
   * `?pt=<ticket>&ac=<AC>` on the landing URL means "a link to one scenario": load that ticket and
   * apply that AC before the first page renders, so review-shots and shared links land right.
   */
  async applyFromUrl(): Promise<void> {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt');
    const acId = q.get('ac');
    if (!pt) return;
    await this.load();
    await this.open(this.index().find(t => t.ticketId.toLowerCase() === pt.toLowerCase()));
    const ac = this.current()?.acceptanceCriteria.find(a => a.id === acId);
    if (ac) this.state.apply(ac.setup.stateOverrides);
  }

  async apply(ac: TicketAc): Promise<void> {
    this.state.apply(ac.setup.stateOverrides);
    await this.router.navigateByUrl(ac.howToTest.route);
    const recordId = ac.howToTest.route.match(/records\/([^/?#]+)/)?.[1];
    await this.stages.run(ac.postLand, recordId);
  }

  private async fetchJson<T>(path: string, fallback: T): Promise<T> {
    try {
      const res = await fetch(path);
      return res.ok ? ((await res.json()) as T) : fallback;
    } catch {
      return fallback;
    }
  }
}
