import { Injectable, signal } from '@angular/core';

// What the menu remembers between visits, kept in this browser profile only (localStorage):
// the tickets you opened last, and the case you were looking at in Preview.

const RECENT = 'loom:recent-tickets';
const CASE = 'loom:last-case';

export interface LastCase { ticket: string; ac: string }
interface Check { id: string; ok: boolean; warn?: boolean }

const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; }
};

@Injectable({ providedIn: 'root' })
export class NavState {
  readonly recent = signal<string[]>(read<string[]>(RECENT, []));
  readonly lastCase = signal<LastCase | null>(read<LastCase | null>(CASE, null));
  /** Machine check in short: how many things need a fix (null until checked). */
  readonly machineProblems = signal<number | null>(null);

  visitTicket(key: string): void {
    const next = [key, ...this.recent().filter((k) => k !== key)].slice(0, 5);
    if (next.join() === this.recent().join()) return;
    this.recent.set(next);
    localStorage.setItem(RECENT, JSON.stringify(next));
  }

  setCase(c: LastCase | null): void {
    this.lastCase.set(c);
    localStorage.setItem(CASE, JSON.stringify(c));
  }

  async checkMachine(): Promise<void> {
    const bridge = (window as unknown as { loom?: { doctor?: () => Promise<Check[]> } }).loom;
    if (!bridge?.doctor) return;
    const checks = await bridge.doctor().catch(() => null);
    this.machineProblems.set(checks ? checks.filter((c) => !c.ok && !c.warn).length : null);
  }
}
