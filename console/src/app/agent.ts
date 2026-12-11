import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { PrototypeService } from './prototype';
import { ProjectService } from './project';
import { InsightsService } from './insights';
import { CostService, type CostRow, type Estimate } from './cost';

// Claude rooms, live: one Agent SDK session per room (electron/agent.cjs). Rooms and their
// transcript are kept on this machine only (localStorage), so a room goes on after a restart.

export type Mode = 'ask' | 'build';
/** Words of an answer that stopped halfway, in Thai and English. */
const HALFWAY = /(ยัง)?ไม่ได้(เปิด|เช็ก|เช็ค|ตรวจ|ลอง|ดู|ทดสอบ|อ่าน)|ถ้า(อยาก|ต้องการ)[^\n]{0,60}(บอก|ให้ผม|ให้ฉัน|ให้ช่วย)|บอก(ผม|ฉัน)(ได้|นะ)|จะลงไป(เช็ก|เช็ค|ดู)ให้|haven'?t (opened|checked|tested|verified|looked)|did ?n[o']?t (open|check|test|verify|look)|if you('d)? (want|like)|let me know|shall i\b|want me to|i can also/i;

export type RoomState = 'idle' | 'starting' | 'working' | 'waiting' | 'done' | 'stopped' | 'error';

export interface Question { question: string; header: string; multiSelect?: boolean; options: { label: string; description?: string }[] }

export type Item =
  | { k: 'you'; text: string; shots?: string[]; mode: Mode; auto?: string }
  | { k: 'text'; text: string; model?: string; versions?: Version[]; v?: number; told?: number }
  | { k: 'steps'; steps: string[] }
  | { k: 'permission'; reqId: string; tool: string; summary: string; detail: string; outward: boolean; change: boolean; figma?: string; go?: boolean; why?: string; decided?: 'allow' | 'deny'; estimate?: Estimate; cap?: number | null }
  | { k: 'plan'; reqId: string; plan: string; decided?: 'allow' | 'deny' }
  | { k: 'question'; reqId: string; questions: Question[]; answers?: Record<string, string> }
  | { k: 'result'; ok: boolean; files: string[]; errors: string[]; undo?: string; undone?: number; cost?: CostRow; looked?: string[]; open?: string[] }
  /** Claude's own checklist for this task (TodoWrite), ticked live. */
  | { k: 'todos'; todos: { text: string; status: string; now: string }[] }
  | { k: 'error'; code: string; message: string; cost?: CostRow }
  /** Stopped by the designer, or by the cost limit (budget). */
  | { k: 'stopped'; cost?: CostRow; budget?: { usd: number; cap: number | null } }
  /** A second Claude that only reads, checking the change from small to large. */
  | { k: 'review'; reviewId: string; state: 'running' | 'done' | 'error' | 'stopped'; round: number; step?: string; findings?: Finding[]; lessons?: string[]; good?: string; text?: string; decided?: 'fix' | 'leave'; handedBack?: boolean }
  /** Loom started a fresh session and carried the room's brief instead of the whole conversation (docs/cheap-runs.md C2). */
  | { k: 'picked'; why: string; brief: string }
  /** A Figma job Loom ran by itself (docs/cheap-runs.md Flow A): its own steps, then the result. */
  | { k: 'figma-job'; screen: string; steps: FigmaStep[]; done?: FigmaDone; cost?: CostRow }
  /** The repo's own checks, run after a Build changed files. */
  | { k: 'gate'; state: 'running' | 'passed' | 'failed' | 'error'; passed?: number; total?: number; failed?: { name: string; lines: string[] }[]; text?: string };

export interface FigmaStep { id: string; text: string; state: 'running' | 'done' | 'failed'; detail?: string }
export interface FigmaDone { ok: boolean; screen: string; count?: number; baseline?: number; mismatches?: string[]; link?: string | null; shot?: string | null; files?: string[]; usd?: number; ms?: number; loomOnly?: boolean; via?: string; needsOwner?: string[]; error?: string }

/** One version of an answer. The first is what Claude wrote; the rest are the designer's adjustments. */
export interface Version { text: string; how: string; part?: string }
export interface Finding { level: 'small' | 'medium' | 'large'; file?: string; line?: number; problem: string; fix?: string }
/** How many times Loom may hand problems back to Claude on its own before it stops and asks. */
export const SELF_ROUNDS = 2;
export interface ModelChoice { value: string; name: string; resolved: string; description: string }
export interface Chunk { id: number; t: string }
export interface Adjusting { roomId: string; index: number; adjId: string; how: string; part?: string; from: string; chunks: Chunk[]; error?: string }

/** What an answer shows now: the version picked, else what Claude wrote. */
export const shown = (i: Extract<Item, { k: 'text' }>): string => (i.versions?.length ? i.versions[i.v ?? 0]?.text ?? i.text : i.text);

export interface Room {
  id: string;
  title: string;
  /** What Loom attaches to every message: page, ticket, case, the part pointed at. */
  context: string;
  key: string;
  mode: Mode;
  /** Self-check: after a change, run the checks and a reviewer, and hand small and medium problems back on its own. */
  selfCheck?: boolean;
  /** Rounds Loom already handed back since the designer last wrote. */
  selfRound?: number;
  /** The model picked for this room; 'default' is whatever Claude Code is set to. */
  model?: string;
  sessionId?: string;
  /** Cost limit per command in dollars; undefined is Loom's default, null is no limit. */
  cap?: number | null;
  /** Spent so far by the command running now (or the last one). */
  live?: number;
  liveCap?: number | null;
  /** A cost row that came before the card it belongs to. */
  pendingCost?: CostRow;
  items: Item[];
  /** What the designer wrote while Claude worked: sent, in order, the moment the run ends. */
  queued?: { text: string; shots: string[] }[];
  state: RoomState;
  now?: string;
  updatedAt: number;
}

type Event = { t: string; [k: string]: unknown };
interface Bridge {
  start(roomId: string, payload: unknown): Promise<boolean>;
  answer(reqId: string, decision: unknown): Promise<void>;
  models(): Promise<{ list: ModelChoice[]; error?: string }>;
  adjust(roomId: string, adjId: string, payload: unknown): Promise<boolean>;
  stopAdjust(adjId: string): Promise<void>;
  review?(roomId: string, reviewId: string, payload: unknown): Promise<boolean>;
  stop(roomId: string): Promise<void>;
  prewarm?(roomId: string, o: { sessionId?: string; model?: string }): Promise<boolean>;
  undo?(undoId: string): Promise<{ restored: number; total?: number; error?: string }>;
  saveImage(base64: string): Promise<string>;
  figmaMatch?(roomId: string, name: string, payload: unknown): Promise<boolean>;
  figmaMatchable?(): Promise<{ name: string; baseline: number }[]>;
  image?(file: string): Promise<string | null>;
  gate?(): Promise<{ ran: boolean; ok?: boolean; passed?: number; total?: number; failed?: { name: string; lines: string[] }[]; text?: string; tail?: string }>;
  onEvent(cb: (roomId: string, event: Event) => void): () => void;
}

const STORE = 'loom:rooms'; // legacy localStorage key: read once, then rooms live in files (electron/rooms-store.cjs)
interface RoomStore { load(): unknown[]; save(r: unknown): void; remove(id: string): void }
const roomStore = (): RoomStore | undefined => (window as unknown as { loom?: { rooms?: RoomStore } }).loom?.rooms;
const YES = /^(เออ|เอา|เอาเลย|ได้|ได้เลย|โอเค|ok|okay|yes|go|ไป|ทำเลย|y)\s*[.!]*$/i;
const NO = /^(ไม่|ไม่เอา|อย่า|no|nope|stop|n)\s*[.!]*$/i;

const bridge = (): Bridge | undefined => (window as unknown as { loom?: { agent?: Bridge } }).loom?.agent;

@Injectable({ providedIn: 'root' })
export class AgentService {
  private readonly zone = inject(NgZone);
  private readonly insights = inject(InsightsService);
  private readonly cost = inject(CostService);
  private readonly proto = inject(PrototypeService);
  private readonly projectSvc = inject(ProjectService);
  readonly rooms = signal<Room[]>(this.restore());
  readonly connected = !!bridge();

  /** Everything a room is waiting on the designer for, newest first. */
  readonly waiting = computed(() =>
    this.rooms().flatMap((r) => r.items.filter((i) => (i.k === 'permission' || i.k === 'plan') ? !i.decided : i.k === 'question' ? !i.answers : false).map((item) => ({ room: r, item }))),
  );
  private readonly stopping = new Set<string>();
  readonly models = signal<ModelChoice[]>([]);
  readonly modelsState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly modelsError = signal('');
  /** Answers being adjusted, by room#index. */
  readonly adjusting = signal<Record<string, Adjusting>>({});
  /** When an answer last got a new version, by room#index: the finish sweep plays once. */
  readonly landed = signal<Record<string, number>>({});
  private chunkSeq = 0;
  readonly busy = computed(() => this.rooms().filter((r) => r.state === 'starting' || r.state === 'working').length);

  constructor() {
    bridge()?.onEvent((roomId, ev) => this.zone.run(() => {
      const t = String(ev.t);
      if (t.startsWith('adjust-')) this.onAdjust(ev);
      else if (t.startsWith('review-')) this.onReview(roomId, ev);
      else this.onEvent(roomId, ev);
    }));
    this.loadModels();
    window.addEventListener('beforeunload', () => this.flushSaves());
  }

  private restore(): Room[] {
    const store = roomStore();
    let rooms: Room[] = [];
    try {
      rooms = store ? (store.load() as Room[]) : [];
      // First start on files: bring the rooms over from localStorage once, then free it.
      const legacy = localStorage.getItem(STORE);
      if (store && !rooms.length && legacy) {
        rooms = JSON.parse(legacy) as Room[];
        for (const r of rooms) store.save(r);
      }
      if (store && legacy) localStorage.removeItem(STORE);
      if (!store) rooms = JSON.parse(legacy ?? '[]') as Room[];
    } catch { /* a broken store starts empty, never blocks the window */ }
    // A room that was working when Loom closed is not working any more.
    return rooms.map((r) => (r.state === 'working' || r.state === 'starting' || r.state === 'waiting' ? { ...r, state: 'stopped', now: undefined, pendingCost: undefined } : r));
  }
  /** Rooms waiting to be written, by id. One write per room per quiet moment, never one per streamed word. */
  private readonly dirty = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private save(id?: string, now = false): void {
    if (id) this.dirty.add(id); else for (const r of this.rooms()) this.dirty.add(r.id);
    if (now) { this.flushSaves(); return; }
    this.saveTimer ??= setTimeout(() => this.flushSaves(), 400);
  }
  private flushSaves(): void {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const store = roomStore();
    const ids = [...this.dirty];
    this.dirty.clear();
    for (const id of ids) {
      const r = this.rooms().find((x) => x.id === id);
      if (!r) { store?.remove(id); continue; }
      if (store) store.save(r);
    }
    if (!store) localStorage.setItem(STORE, JSON.stringify(this.rooms().map((r) => ({ ...r, items: r.items.slice(-300) }))));
  }
  private patch(id: string, fn: (r: Room) => Room): void {
    this.rooms.update((list) => list.map((r) => (r.id === id ? { ...fn(r), updatedAt: Date.now() } : r)));
    // The end of a run is written at once; everything in between waits for a quiet moment.
    const st = this.rooms().find((r) => r.id === id)?.state;
    this.save(id, st === 'done' || st === 'stopped' || st === 'error' || st === 'waiting');
  }

  /** Every conversation on one ticket, screen or part, newest first. */
  roomsFor(key: string): Room[] {
    return this.rooms().filter((r) => r.key === key).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }
  /**
   * A new conversation on the same ticket, screen or part; the earlier ones stay and are listed in it
   * (2026-12-11: one key had one room forever, so a ticket always reopened its old chat). An empty one
   * for the same key is reused instead of piling up blank rooms.
   */
  freshRoom(key: string, title: string, context: string): Room {
    const empty = this.roomsFor(key).find((r) => !r.items.length);
    if (empty) return this.roomFor(key, title, context);
    const room: Room = { id: `room-${Date.now()}`, key, title, context, mode: 'build', items: [], state: 'idle', updatedAt: Date.now() };
    this.rooms.update((l) => [room, ...l]);
    this.save(room.id);
    return room;
  }
  /** The room for a context (a ticket, a screen, a part of a screen): its latest conversation, made when first needed. */
  roomFor(key: string, title: string, context: string): Room {
    const hit = this.roomsFor(key).find((r) => !r.items.length) ?? this.roomsFor(key)[0];
    if (hit) {
      if (hit.context !== context) this.patch(hit.id, (r) => ({ ...r, context }));
      return this.rooms().find((r) => r.id === hit.id)!;
    }
    const room: Room = { id: `room-${Date.now()}`, key, title, context, mode: 'build', items: [], state: 'idle', updatedAt: Date.now() };
    this.rooms.update((l) => [room, ...l]);
    this.save(room.id);
    return room;
  }
  /** "Match the prototype" from the Figma page: Loom runs Flow A in this screen's room. */
  async matchScreen(name: string): Promise<Room | null> {
    const b = bridge();
    if (!b?.figmaMatch) return null;
    const room = this.roomFor(`figma:${name}`, name, `Page: Figma\nScreen: ${name}`);
    this.patch(room.id, (r) => ({ ...r, state: 'starting', now: undefined, selfRound: 0, items: [...r.items, { k: 'you', text: `Match ${name} in ${this.projectSvc.project().figma.kitName || 'the Kit'} to the prototype`, mode: r.mode }] }));
    this.insights.log('send', { room: 'figma', mode: room.mode, model: 'loom', shots: 0, length: 0, first: !room.items.length, auto: false });
    await b.figmaMatch(room.id, name, { title: room.title });
    return room;
  }
  async matchable(): Promise<{ name: string; baseline: number }[]> { return (await bridge()?.figmaMatchable?.()) ?? []; }
  async image(file: string): Promise<string | null> { return (await bridge()?.image?.(file)) ?? null; }
  remove(id: string): void {
    this.rooms.update((l) => l.filter((r) => r.id !== id));
    this.save(id, true); // gone from the list: flushSaves removes its file
  }
  setMode(id: string, mode: Mode): void { this.patch(id, (r) => ({ ...r, mode })); }
  /** Ask Claude Code which models it offers. Asked again whenever the list is opened and still empty. */
  loadModels(): void {
    const b = bridge();
    if (!b) { this.modelsState.set('error'); this.modelsError.set(''); return; }
    if (this.modelsState() === 'ready' && this.models().length) return;
    this.modelsState.set('loading');
    void b.models().then(
      (r) => this.zone.run(() => {
        this.models.set(r?.list ?? []);
        this.modelsError.set(r?.error ?? '');
        this.modelsState.set(r?.list?.length ? 'ready' : 'error');
      }),
      (e) => this.zone.run(() => { this.modelsError.set(String(e)); this.modelsState.set('error'); }),
    );
  }
  setModel(id: string, model: string): void { this.patch(id, (r) => ({ ...r, model })); }
  setCap(id: string, cap: number | null): void { this.patch(id, (r) => ({ ...r, cap })); }
  /** The limit a room uses now, in dollars, or null for none. */
  capOf(r: Room): number | null { return r.cap === undefined ? 2 : r.cap; }
  /** "Opus 5.5" for 'opus'; the default says what it is now. */
  modelName(value?: string): string {
    const m = this.models().find((x) => x.value === (value ?? 'default'));
    if (!m) return value && value !== 'default' ? value : 'Default';
    if (m.value === 'default') { const now = /currently ([^)]+)/.exec(m.description)?.[1]; return now ? `Default (${now})` : 'Default'; }
    return m.description.split(' · ')[0] || m.name;
  }
  /** Short, for the button: the default shows the model it is now. */
  modelShort(value?: string): string {
    const n = this.modelName(value);
    return /^Default \((.+)\)$/.exec(n)?.[1] ?? n;
  }
  modelNote(m: ModelChoice): string {
    return m.value === 'default' ? 'What Claude Code uses unless you pick one' : m.description.split(' · ').slice(1).join(' · ');
  }

  /** Rewrite one answer where it stands. The old versions stay; the thread does not grow. */
  adjust(id: string, index: number, how: string, part?: string): void {
    const room = this.rooms().find((r) => r.id === id);
    const item = room?.items[index];
    const b = bridge();
    if (!room || !b || item?.k !== 'text') return;
    const key = `${id}#${index}`;
    if (this.adjusting()[key]) return;
    const from = shown(item);
    const adjId = `adj-${Date.now()}-${index}`;
    this.insights.log('adjust', { how, part: !!part });
    this.adjusting.update((a) => ({ ...a, [key]: { roomId: id, index, adjId, how, part, from, chunks: [] } }));
    void b.adjust(id, adjId, { original: from, how, part, model: room.model });
  }
  stopAdjust(id: string, index: number): void {
    const a = this.adjusting()[`${id}#${index}`];
    if (a) void bridge()?.stopAdjust(a.adjId);
  }
  clearAdjustError(id: string, index: number): void { this.dropAdjust(`${id}#${index}`); }
  setVersion(id: string, index: number, v: number): void {
    this.patch(id, (r) => ({ ...r, items: r.items.map((i, n) => (n === index && i.k === 'text' && i.versions ? { ...i, v: Math.max(0, Math.min(v, i.versions.length - 1)) } : i)) }));
  }
  private dropAdjust(key: string): void { this.adjusting.update((a) => { const n = { ...a }; delete n[key]; return n; }); }
  private onAdjust(ev: Event): void {
    const entry = Object.entries(this.adjusting()).find(([, a]) => a.adjId === ev['adjId']);
    if (!entry) return;
    const [key, a] = entry;
    if (ev.t === 'adjust-delta') {
      this.adjusting.update((all) => ({ ...all, [key]: { ...a, chunks: [...a.chunks, { id: ++this.chunkSeq, t: String(ev['text']) }] } }));
    } else if (ev.t === 'adjust-done') {
      const text = String(ev['text'] ?? '').trim() || a.chunks.map((c) => c.t).join('').trim();
      this.patch(a.roomId, (r) => ({
        ...r,
        items: r.items.map((i, n) => {
          if (n !== a.index || i.k !== 'text' || !text) return i;
          const versions = [...(i.versions ?? [{ text: i.text, how: 'Original' }]), { text, how: a.how, part: a.part }];
          return { ...i, versions, v: versions.length - 1 };
        }),
      }));
      this.landed.update((l) => ({ ...l, [key]: Date.now() }));
      this.dropAdjust(key);
    } else if (ev.t === 'adjust-error') {
      const code = String(ev['code'] ?? 'other');
      this.adjusting.update((all) => ({ ...all, [key]: { ...a, chunks: [], error: code === 'other' ? String(ev['message'] ?? '') : code } }));
    } else if (ev.t === 'adjust-stopped') {
      this.dropAdjust(key);
    }
  }
  /** Adjusted answers the session has not heard about yet; told with the next message. */
  private takeKept(id: string): string[] {
    const room = this.rooms().find((r) => r.id === id);
    if (!room) return [];
    const kept: string[] = [];
    const items = room.items.map((i) => {
      if (i.k !== 'text' || !i.versions?.length || (i.v ?? 0) === (i.told ?? 0)) return i;
      kept.push(shown(i));
      return { ...i, told: i.v ?? 0 };
    });
    if (kept.length) this.patch(id, (r) => ({ ...r, items }));
    return kept;
  }

  async saveImage(file: Blob): Promise<string | null> {
    const b = bridge();
    if (!b) return null;
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return b.saveImage(btoa(bin));
  }

  /** Send a line. A short yes or no while something waits answers that instead. */
  setSelfCheck(id: string, on: boolean): void { this.patch(id, (r) => ({ ...r, selfCheck: on })); }
  /** task: Loom's instructions for a button's job, sent in front of what the designer wrote; the room shows only their words. */
  async send(id: string, text: string, shots: string[] = [], auto?: string, task?: string): Promise<void> {
    if (!auto) this.finishRounds.delete(id);
    const room = this.rooms().find((r) => r.id === id);
    const b = bridge();
    if (!room || !b) return;
    const open = [...room.items].reverse().find((i) => (i.k === 'permission' || i.k === 'plan') && !i.decided) as Extract<Item, { k: 'permission' | 'plan' }> | undefined;
    if (open && !shots.length) {
      if (YES.test(text.trim()) && !(open.k === 'permission' && open.outward)) return this.decide(id, open.reqId, true);
      // Anything else while it waits is the reason for no, and Claude reads it.
      this.patch(id, (r) => ({ ...r, items: [...r.items, { k: 'you', text, mode: r.mode }] }));
      return this.decide(id, open.reqId, false, NO.test(text.trim()) ? undefined : text);
    }
    if (room.state === 'working' || room.state === 'starting' || room.state === 'waiting') {
      // Never thrown away: it waits above the box and goes as soon as this run ends.
      if (!auto) this.patch(id, (r) => ({ ...r, queued: [...(r.queued ?? []), { text, shots }] }));
      return;
    }
    // A new conversation is named after what was asked first, so it can be found again.
    const title = room.key.startsWith('general:') && !room.items.length ? text.replace(/\s+/g, ' ').trim().slice(0, 60) || room.title : room.title;
    this.patch(id, (r) => ({ ...r, title, state: 'starting', now: undefined, selfRound: auto ? (r.selfRound ?? 0) + 1 : 0, items: [...r.items, { k: 'you', text, shots, mode: r.mode, ...(auto ? { auto } : {}) }] }));
    if (!auto) this.insights.catchTaste(text, room.title);
    const kept = this.takeKept(id);
    this.insights.log('send', { room: room.key.split(':')[0], mode: room.mode, model: room.model ?? 'default', shots: shots.length, length: text.length, first: !room.items.length, auto: !!auto });
    this.patch(id, (r) => ({ ...r, live: 0, liveCap: this.capOf(r), pendingCost: undefined }));
    await b.start(id, { text: task ? `${task}\n\n${text}` : text, mode: 'build', context: room.context, shots, sessionId: room.sessionId, model: room.model, kept, rules: this.insights.rules(), go: !!auto, cap: this.capOf(room), title: room.title, roomKey: room.key });
  }

  async decide(id: string, reqId: string, allow: boolean, message?: string): Promise<void> {
    const it = this.rooms().find((r) => r.id === id)?.items.find((i) => (i.k === 'permission' || i.k === 'plan') && i.reqId === reqId);
    this.insights.log('decide', { allow, kind: it?.k, tool: it?.k === 'permission' ? it.tool : undefined, outward: it?.k === 'permission' ? it.outward : undefined, reason: !!message });
    this.patch(id, (r) => ({
      ...r, state: 'working',
      items: r.items.map((i) => ((i.k === 'permission' || i.k === 'plan') && i.reqId === reqId ? { ...i, decided: allow ? 'allow' : 'deny' } : i)),
    }));
    await bridge()?.answer(reqId, { allow, message });
  }

  /** Put back every file the task changed. The card then says how many came back. */
  async undo(id: string, undoId: string): Promise<void> {
    const out = await bridge()?.undo?.(undoId);
    this.insights.log('undo', { restored: out?.restored ?? 0 });
    this.patch(id, (r) => ({ ...r, items: r.items.map((i) => (i.k === 'result' && i.undo === undoId ? { ...i, undone: out?.restored ?? 0, undo: undefined } : i)) }));
  }

  async answerQuestion(id: string, reqId: string, answers: Record<string, string>): Promise<void> {
    this.patch(id, (r) => ({ ...r, state: 'working', items: r.items.map((i) => (i.k === 'question' && i.reqId === reqId ? { ...i, answers } : i)) }));
    await bridge()?.answer(reqId, { allow: true, answers });
  }

  async stop(id: string): Promise<void> {
    this.insights.log('stop');
    this.stopping.add(id);
    await bridge()?.stop(id);
  }

  /**
   * After a Build changed files: the repo's own gate (npm run pre-commit), the same one the git hook runs.
   * A failure shows what failed and offers to hand it back to Claude; nothing is committed here.
   */
  async runGate(id: string): Promise<void> {
    // The gate lives on window.loom itself, not on window.loom.agent.
    const b = (window as unknown as { loom?: { gate?: Bridge['gate'] } }).loom;
    if (!b?.gate) return;
    this.patch(id, (r) => ({ ...r, items: [...r.items, { k: 'gate', state: 'running' }] }));
    const g = await b.gate();
    this.zone.run(() => {
      const item: Item = !g.ran || !g.total
        ? { k: 'gate', state: 'error', text: g.text ?? g.tail ?? '' }
        : { k: 'gate', state: g.ok ? 'passed' : 'failed', passed: g.passed, total: g.total, failed: g.failed ?? [] };
      this.patch(id, (r) => {
        const items = [...r.items];
        const at = items.map((i) => i.k).lastIndexOf('gate');
        if (at >= 0) items[at] = item; else items.push(item);
        return { ...r, items };
      });
      this.insights.log('gate', { ok: item.k === 'gate' && item.state === 'passed', failed: item.k === 'gate' ? (item.failed ?? []).map((f) => f.name) : [] });
      const room = this.rooms().find((r) => r.id === id);
      if (!room || room.selfCheck === false || item.k !== 'gate') return;
      if (item.state === 'failed' && (room.selfRound ?? 0) < SELF_ROUNDS) {
        const lines = (item.failed ?? []).map((f) => `${f.name}:\n${f.lines.join('\n')}`).join('\n\n');
        void this.send(id, `The prototype's checks failed after your change:\n\n${lines}\n\nFix what they report, without turning a check off or freezing it in a baseline. Then say what you changed.`, [], `checks failed, round ${(room.selfRound ?? 0) + 1} of ${SELF_ROUNDS}`);
      } else if (item.state === 'passed') {
        this.runReview(id);
      }
    });
  }

  /** The reviewer: reads the change from small to large; never edits. */
  runReview(id: string): void {
    const room = this.rooms().find((r) => r.id === id);
    const b = bridge();
    if (!room || !b?.review) return;
    const files = [...new Set(room.items.filter((i): i is Extract<Item, { k: 'result' }> => i.k === 'result').slice(-1).flatMap((i) => i.files))];
    if (!files.length) return;
    const request = [...room.items].reverse().find((i) => i.k === 'you' && !i.auto);
    const reviewId = `rev-${id}-${Date.now()}`;
    this.patch(id, (r) => ({ ...r, items: [...r.items, { k: 'review', reviewId, state: 'running', round: (r.selfRound ?? 0) + 1 }] }));
    void b.review(id, reviewId, { files, request: request?.k === 'you' ? request.text : '', model: room.model });
  }
  private onReview(id: string, ev: Event): void {
    const rid = String(ev['reviewId']);
    let done: Extract<Item, { k: 'review' }> | null = null;
    this.patch(id, (r) => ({
      ...r,
      items: r.items.map((i) => {
        if (i.k !== 'review' || i.reviewId !== rid) return i;
        if (ev.t === 'review-step') return { ...i, step: String(ev['text']) };
        if (ev.t === 'review-done') return (done = { ...i, state: 'done', findings: (ev['findings'] as Finding[]) ?? [], lessons: (ev['lessons'] as string[]) ?? [], good: String(ev['good'] ?? '') });
        if (ev.t === 'review-error') return { ...i, state: 'error', text: String(ev['message'] ?? '') };
        return { ...i, state: 'stopped' };
      }),
    }));
    const d = done as Extract<Item, { k: 'review' }> | null;
    if (!d) return;
    const room = this.rooms().find((r) => r.id === id);
    for (const l of d.lessons ?? []) this.insights.addCandidate(l, room?.title ?? '');
    this.insights.log('review', { small: (d.findings ?? []).filter((f) => f.level === 'small').length, medium: (d.findings ?? []).filter((f) => f.level === 'medium').length, large: (d.findings ?? []).filter((f) => f.level === 'large').length, round: d.round });
    // Small and medium go back on their own (within the rounds); large ones wait for the designer.
    const own = (d.findings ?? []).filter((f) => f.level !== 'large');
    if (room && room.selfCheck !== false && own.length && (room.selfRound ?? 0) < SELF_ROUNDS && !room.queued?.length) {
      // What happened is written on the card, so it still reads right after more rounds.
      this.patch(id, (r) => ({ ...r, items: r.items.map((i) => (i.k === 'review' && i.reviewId === rid ? { ...i, handedBack: true } : i)) }));
      void this.send(id, this.fixText(own), [], `self-review, round ${(room.selfRound ?? 0) + 1} of ${SELF_ROUNDS}`);
    }
  }
  /**
   * An answer that stops halfway ("I have not opened it", "tell me if you want", "shall I") goes back
   * once on its own: the designer handed over work to be done, not an offer (docs/claude-panel.md).
   */
  private readonly finishRounds = new Map<string, number>();
  private finishCheck(id: string, items: Item[]): void {
    const lastYou = items.map((i) => i.k).lastIndexOf('you');
    const said = items.slice(lastYou + 1).filter((i): i is Extract<Item, { k: 'text' }> => i.k === 'text').map((i) => i.text).join('\n');
    if (!HALFWAY.test(said) || (this.finishRounds.get(id) ?? 0) >= 1 || this.rooms().find((r) => r.id === id)?.queued?.length) return;
    this.finishRounds.set(id, (this.finishRounds.get(id) ?? 0) + 1);
    queueMicrotask(() => void this.send(id, 'You stopped halfway: you said you had not checked, or offered more instead of doing it. Do it now: check what you said (open the case or page with shots and read the picture, or read the code), finish the request, and answer with what you saw. No offer at the end.', [], 'finish the job'));
  }
  fixText(fs: Finding[]): string {
    return `A reviewer read your change and found:\n\n${fs.map((f) => `- [${f.level}] ${f.file ?? ''}${f.line ? ':' + f.line : ''} ${f.problem}${f.fix ? ` Fix: ${f.fix}` : ''}`).join('\n')}\n\nFix these if you agree; if one is wrong, say why instead of changing it. Then say what you changed.`;
  }
  decideReview(id: string, reviewId: string, fix: boolean): void {
    const room = this.rooms().find((r) => r.id === id);
    const it = room?.items.find((i) => i.k === 'review' && i.reviewId === reviewId) as Extract<Item, { k: 'review' }> | undefined;
    if (!room || !it) return;
    this.patch(id, (r) => ({ ...r, items: r.items.map((i) => (i.k === 'review' && i.reviewId === reviewId ? { ...i, decided: fix ? 'fix' : 'leave' } : i)) }));
    if (fix) void this.send(id, this.fixText((it.findings ?? []).filter((f) => f.level === 'large')));
  }

  /** The card a late cost row belongs to: the last result, stop or error of the newest message, if it has none yet. */
  private costTarget(items: Item[]): number {
    for (let n = items.length - 1; n >= 0; n--) {
      const i = items[n];
      if (i.k === 'you') return -1;
      if ((i.k === 'result' || i.k === 'stopped' || i.k === 'error' || i.k === 'figma-job') && !i.cost) return n;
    }
    return -1;
  }

  private onEvent(id: string, ev: Event): void {
    this.patch(id, (r) => {
      const items = [...r.items];
      const last = items[items.length - 1];
      switch (ev.t) {
        case 'started': return { ...r, state: 'working', now: 'Starting' };
        case 'cost-live': return { ...r, live: Number(ev['usd'] ?? 0), liveCap: (ev['cap'] as number | null) ?? null };
        case 'cost-side': this.cost.add(ev['row'] as CostRow); return r;
        case 'cost': {
          const row = ev['row'] as CostRow;
          this.cost.add(row);
          // The card it belongs to may already be there (an error comes first); else it waits for it.
          const at = this.costTarget(items);
          if (at >= 0) { items[at] = { ...items[at], cost: row } as Item; return { ...r, items, live: row.usd }; }
          return { ...r, pendingCost: row, live: row.usd };
        }
        case 'budget-stop':
          items.push({ k: 'stopped', budget: { usd: Number(ev['usd'] ?? 0), cap: (ev['cap'] as number | null) ?? null }, cost: r.pendingCost });
          return { ...r, items, state: 'stopped', now: undefined, pendingCost: undefined, sessionId: String(ev['sessionId'] ?? r.sessionId ?? '') || r.sessionId };
        case 'session': return { ...r, sessionId: String(ev['id']) };
        case 'fresh':
          items.push({ k: 'picked', why: String(ev['why'] ?? ''), brief: String(ev['brief'] ?? '') });
          return { ...r, items };
        case 'figma-job':
          items.push({ k: 'figma-job', screen: String(ev['screen']), steps: [] });
          return { ...r, items, state: 'working', now: 'Matching ' + String(ev['screen']) };
        case 'figma-step': {
          const at = items.map((i) => i.k).lastIndexOf('figma-job');
          if (at < 0) return r;
          const job = items[at] as Extract<Item, { k: 'figma-job' }>;
          const st = { id: String(ev['id']), text: String(ev['text']), state: ev['state'] as FigmaStep['state'], ...(ev['detail'] ? { detail: String(ev['detail']) } : {}) };
          const steps = job.steps.some((x) => x.id === st.id) ? job.steps.map((x) => (x.id === st.id ? st : x)) : [...job.steps, st];
          items[at] = { ...job, steps };
          return { ...r, items, now: st.state === 'running' ? st.text : r.now };
        }
        case 'figma-done': {
          const at = items.map((i) => i.k).lastIndexOf('figma-job');
          const done = { ...ev } as unknown as FigmaDone;
          if (at < 0) items.push({ k: 'figma-job', screen: String(ev['screen']), steps: [], done, cost: r.pendingCost });
          else items[at] = { ...(items[at] as Extract<Item, { k: 'figma-job' }>), done, cost: (items[at] as Extract<Item, { k: 'figma-job' }>).cost ?? r.pendingCost };
          return { ...r, items, state: done.ok ? 'done' : 'error', now: undefined, pendingCost: undefined };
        }
        case 'delta': {
          if (last?.k === 'text') items[items.length - 1] = { ...last, text: last.text + String(ev['text']) };
          else items.push({ k: 'text', text: String(ev['text']), model: r.model ?? 'default' });
          return { ...r, items, state: 'working', now: 'Writing' };
        }
        case 'text': {
          // The full block replaces what was streamed of it.
          if (last?.k === 'text') items[items.length - 1] = { ...last, text: String(ev['text']) };
          else items.push({ k: 'text', text: String(ev['text']), model: r.model ?? 'default' });
          return { ...r, items };
        }
        case 'todos': {
          const todos = (ev['todos'] as { text: string; status: string; now: string }[]) ?? [];
          const from = items.map((x) => x.k).lastIndexOf('you') + 1;
          const at = items.findIndex((x, ix) => ix >= from && x.k === 'todos');
          if (at >= 0) items[at] = { k: 'todos', todos }; else items.push({ k: 'todos', todos });
          const doing = todos.find((t) => t.status === 'in_progress');
          return { ...r, items, state: 'working', now: doing?.now || doing?.text || r.now };
        }
        case 'activity': {
          const step = String(ev['text']);
          if (last?.k === 'steps') items[items.length - 1] = { k: 'steps', steps: [...last.steps, step] };
          else items.push({ k: 'steps', steps: [step] });
          return { ...r, items, state: 'working', now: step };
        }
        case 'permission':
          items.push({ k: 'permission', reqId: String(ev['reqId']), tool: String(ev['tool']), summary: String(ev['summary']), detail: String(ev['detail'] ?? ''), outward: !!ev['outward'], change: !!ev['change'], figma: ev['figma'] ? String(ev['figma']) : undefined, go: !!ev['go'], why: ev['why'] ? String(ev['why']) : undefined, estimate: (ev['estimate'] as Estimate) ?? undefined, cap: ev['cap'] === undefined ? undefined : (ev['cap'] as number | null) });
          return { ...r, items, state: 'waiting', now: undefined };
        case 'plan':
          items.push({ k: 'plan', reqId: String(ev['reqId']), plan: String(ev['plan']) });
          return { ...r, items, state: 'waiting', now: undefined };
        case 'question':
          items.push({ k: 'question', reqId: String(ev['reqId']), questions: (ev['questions'] as Question[]) ?? [] });
          return { ...r, items, state: 'waiting', now: undefined };
        case 'result':
          this.insights.log('result', { ok: !!ev['ok'], files: ((ev['files'] as string[]) ?? []).length, mode: r.mode });
          if (ev['ok'] && ((ev['files'] as string[]) ?? []).length && !this.stopping.has(r.id)) { queueMicrotask(() => void this.runGate(r.id)); this.proto.changed.update((n) => n + 1); }
          if (this.stopping.has(r.id)) { this.stopping.delete(r.id); items.push({ k: 'stopped', cost: r.pendingCost }); return { ...r, items, state: 'stopped', now: undefined, pendingCost: undefined }; }
          if (ev['ok']) this.finishCheck(r.id, items);
          const from = items.map((x) => x.k).lastIndexOf('you') + 1;
          const plan = items.slice(from).reverse().find((x): x is Extract<Item, { k: 'todos' }> => x.k === 'todos');
          const open = (plan?.todos ?? []).filter((t) => t.status !== 'completed').map((t) => t.text);
          items.push({ k: 'result', ok: !!ev['ok'], files: (ev['files'] as string[]) ?? [], errors: (ev['errors'] as string[]) ?? [], undo: ev['undo'] ? String(ev['undo']) : undefined, cost: r.pendingCost, looked: (ev['looked'] as string[]) ?? [], open });
          return { ...r, items, state: ev['ok'] ? 'done' : 'error', now: undefined, pendingCost: undefined, sessionId: String(ev['sessionId'] ?? r.sessionId ?? '') || r.sessionId };
        case 'stopped':
          this.stopping.delete(r.id);
          if (last?.k !== 'stopped') items.push({ k: 'stopped', cost: r.pendingCost });
          return { ...r, items, state: 'stopped', now: undefined, pendingCost: undefined };
        case 'error':
          this.insights.log('error', { code: String(ev['code'] ?? 'other') });
          items.push({ k: 'error', code: String(ev['code'] ?? 'other'), message: String(ev['message'] ?? ''), cost: r.pendingCost });
          return { ...r, items, state: 'error', now: undefined, pendingCost: undefined };
        case 'ended':
          return { ...r, state: r.state === 'working' || r.state === 'starting' ? 'done' : r.state, now: undefined };
        default: return r;
      }
    });
    this.flushQueued(id);
  }

  /** The run ended: what the designer queued goes now, as one message, before any automatic round. */
  private flushQueued(id: string): void {
    const r = this.rooms().find((x) => x.id === id);
    if (!r?.queued?.length || !['done', 'stopped', 'error'].includes(r.state)) return;
    const q = r.queued;
    this.patch(id, (x) => ({ ...x, queued: [] }));
    queueMicrotask(() => void this.send(id, q.map((m) => m.text).join('\n\n'), q.flatMap((m) => m.shots)));
  }
  /** The designer started typing in an idle room: open its Claude now, so Enter answers fast. */
  private warmedAt = new Map<string, number>();
  prewarm(id: string): void {
    const r = this.rooms().find((x) => x.id === id);
    if (!r || r.state === 'working' || r.state === 'starting' || r.state === 'waiting') return;
    // At most every 30 s per room; the engine skips a session that is already open.
    if (Date.now() - (this.warmedAt.get(id) ?? 0) < 30000) return;
    this.warmedAt.set(id, Date.now());
    void bridge()?.prewarm?.(id, { sessionId: r.sessionId, model: r.model });
  }
  /** Take one queued message back (the designer changed their mind). */
  unqueue(id: string, index: number): void {
    this.patch(id, (r) => ({ ...r, queued: (r.queued ?? []).filter((_, i) => i !== index) }));
  }
  /** Send the queue now: stop this run; the stop sends it. */
  async sendNow(id: string): Promise<void> { await this.stop(id); }
}
