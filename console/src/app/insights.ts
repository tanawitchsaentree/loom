import { Injectable, signal } from '@angular/core';

// What happened while working, kept on this machine only (Loom's data folder). Nothing is sent anywhere.
// The Learn page reads it to find what goes wrong again and again, and what the designer corrects.

export interface LoomEvent { at: string; t: string; [k: string]: unknown }
export interface Commit { date: string; subject: string }
type Bridge = { log(e: unknown): Promise<void>; events(): Promise<LoomEvent[]>; history(): Promise<Commit[]> };
const bridge = (): Bridge | undefined => (window as unknown as { loom?: Bridge }).loom;

const RULES = 'loom:learned-rules';
/** Words that mean a taste: like, hate, ugly, pretty, slop, do not want, in Thai and English. */
const TASTE = /(ชอบ|เกลียด|ไม่เอา|อยากได้แบบ|สวย|น่าเกลียด|กาก|slop|\blove\b|\bhate\b|don'?t like|\bprefer\b|\bugly\b|\bpretty\b|\bclean(er)?\b look)/i;

@Injectable({ providedIn: 'root' })
export class InsightsService {
  readonly events = signal<LoomEvent[]>([]);
  readonly history = signal<Commit[]>([]);
  /** Rules the designer accepted from what Loom learned; added to Claude's instructions in every room. */
  readonly rules = signal<string[]>(this.readRules());

  /** What the designer said they like or hate, caught from what they write to Claude. */
  readonly tastes = signal<{ text: string; from: string; at: string }[]>(this.readList('loom:taste-candidates'));
  catchTaste(text: string, from: string): void {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length < 6 || !TASTE.test(t) || this.tastes().some((x) => x.text === t)) return;
    this.tastes.update((c) => [...c, { text: t.slice(0, 400), from, at: new Date().toISOString() }]);
    localStorage.setItem('loom:taste-candidates', JSON.stringify(this.tastes()));
  }
  dropTaste(text: string): void {
    this.tastes.update((c) => c.filter((x) => x.text !== text));
    localStorage.setItem('loom:taste-candidates', JSON.stringify(this.tastes()));
  }
  async shareTaste(text: string, from: string): Promise<{ ok: boolean; message?: string; file?: string }> {
    const b = bridge() as unknown as { shareLesson?: (l: unknown) => Promise<{ ok: boolean; message?: string; file?: string }> } | undefined;
    const r = (await b?.shareLesson?.({ text, from, kind: 'taste' })) ?? { ok: false, message: 'Not in the Loom app.' };
    if (r.ok) { this.dropTaste(text); this.log('taste-shared', {}); }
    return r;
  }
  /** Lessons the reviewer thought worth keeping, waiting for the designer: share, keep for me, or drop. */
  readonly candidates = signal<{ text: string; from: string; at: string }[]>(this.readList('loom:lesson-candidates'));
  addCandidate(text: string, from: string): void {
    const t = text.trim();
    if (!t || this.candidates().some((c) => c.text === t)) return;
    this.candidates.update((c) => [...c, { text: t, from, at: new Date().toISOString() }]);
    localStorage.setItem('loom:lesson-candidates', JSON.stringify(this.candidates()));
  }
  dropCandidate(text: string): void {
    this.candidates.update((c) => c.filter((x) => x.text !== text));
    localStorage.setItem('loom:lesson-candidates', JSON.stringify(this.candidates()));
  }
  /** Into docs/lessons.md in the prototype repo, so every Claude session and every teammate gets it. */
  async share(text: string, from: string): Promise<{ ok: boolean; message?: string; file?: string }> {
    const b = bridge() as unknown as { shareLesson?: (l: unknown) => Promise<{ ok: boolean; message?: string; file?: string }> } | undefined;
    const r = (await b?.shareLesson?.({ text, from })) ?? { ok: false, message: 'Not in the Loom app.' };
    if (r.ok) { this.dropCandidate(text); this.log('lesson-shared', {}); }
    return r;
  }
  private readList<T>(key: string): T[] { try { return JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { return []; } }
  log(t: string, data: Record<string, unknown> = {}): void { void bridge()?.log({ t, ...data }); }
  async load(): Promise<void> {
    const b = bridge();
    if (!b) return;
    const [e, h] = await Promise.all([b.events(), b.history()]);
    this.events.set(e);
    this.history.set(h);
  }
  private readRules(): string[] { try { return JSON.parse(localStorage.getItem(RULES) ?? '[]'); } catch { return []; } }
  addRule(rule: string): void {
    if (this.rules().includes(rule)) return;
    this.rules.update((r) => [...r, rule]);
    localStorage.setItem(RULES, JSON.stringify(this.rules()));
    this.log('rule-added', { rule });
  }
  removeRule(rule: string): void {
    this.rules.update((r) => r.filter((x) => x !== rule));
    localStorage.setItem(RULES, JSON.stringify(this.rules()));
    this.log('rule-removed', { rule });
  }
}
