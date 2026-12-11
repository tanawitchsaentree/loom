import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Brand, brandIn } from '../brand';
import { NgTemplateOutlet } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft, lucideArrowUp, lucideBot, lucideCheck, lucideChevronDown, lucideChevronsUpDown, lucideCpu, lucideSquarePen, lucideArrowDown, lucideSparkles, lucideScanEye, lucideRefreshCw, lucideUserPlus, lucideCopy, lucideCircleCheck, lucideImagePlus, lucideInfo, lucideLoaderCircle, lucideOctagonX,
  lucidePlus, lucideCircleDollarSign, lucideSend, lucideSendHorizontal, lucideSquare, lucideTrash2, lucideX, lucideEye, lucideEyeOff, lucideCircle,
} from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { FigmaJobCard } from './figma-job';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { AgentService, SELF_ROUNDS, type Item, type Question, type Room } from '../agent';
import { SetupService } from '../setup';
import { onboardPrompt } from '../onboard';
import { T } from '../content';
import { RouteService } from '../route';
import { LoomStore } from '../store';
import { ago } from '../streams';
import { ChatAnswer } from './chat-answer';
import { CostStrip } from './cost-strip';
import { CostService, kindLabel, usd } from '../cost';
import { segments } from './chat-text';

const LAST = 'loom:last-room';

@Component({
  selector: 'loom-chat-panel',
  imports: [HlmBadgeImports, HlmButtonImports, HlmPopoverImports, HlmTextareaImports, NgIcon, NgTemplateOutlet, ChatAnswer, Brand, CostStrip, FigmaJobCard],
  providers: [provideIcons({ lucideArrowLeft, lucideArrowUp, lucideBot, lucideCheck, lucideChevronDown, lucideChevronsUpDown, lucideCpu, lucideSquarePen, lucideArrowDown, lucideSparkles, lucideScanEye, lucideRefreshCw, lucideUserPlus, lucideCopy, lucideCircleCheck, lucideImagePlus, lucideInfo, lucideLoaderCircle, lucideOctagonX, lucidePlus, lucideCircleDollarSign, lucideSend, lucideSendHorizontal, lucideSquare, lucideTrash2, lucideX, lucideEye, lucideEyeOff, lucideCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative flex h-full w-[440px] shrink-0 flex-col border-l bg-background' },
  templateUrl: './chat-panel.html',
})
export class ChatPanel {
  /** Which tool a step or a card is about (Figma, GitHub, Jira, Confluence): its logo goes beside the words. */
  protected readonly brandIn = brandIn;
  protected readonly T = T;
  protected readonly store = inject(LoomStore);
  protected readonly agent = inject(AgentService);
  private readonly route = inject(RouteService).route;
  protected readonly ago = ago;
  protected readonly segments = segments;
  protected readonly cost = inject(CostService);
  protected readonly usd = usd;
  /** The limits a room can pick from; null is no limit. */
  protected readonly caps: (number | null)[] = [0.5, 1, 2, 5, 10, null];
  protected readonly roomSpent = computed(() => { const r = this.room(); return r ? this.cost.roomTotal(r.id) : 0; });
  /** The meter in the header: what the running command has spent, against its limit. */
  protected readonly meter = computed(() => {
    const r = this.room();
    if (!r) return null;
    const cap = r.liveCap ?? this.agent.capOf(r);
    const live = r.live ?? 0;
    return { live, cap, near: !!cap && live >= cap * 0.8 };
  });
  protected capLabel(c: number | null): string { return c === null ? T.cost.noLimit : usd(c); }
  /** "Figma build, usually $0.80 to $2.50 (from 6 similar runs)". */
  protected estimateLine(i: Extract<Item, { k: 'permission' }>): string {
    const e = i.estimate;
    if (!e) return '';
    const k = kindLabel(e.kind);
    return e.median != null && e.p90 != null ? T.cost.usually(k, usd(e.median), usd(e.p90), e.n) : T.cost.noHistory(k);
  }
  /** The next limit up after a budget stop. */
  protected nextCap(c: number | null): number | null { return this.caps.find((x) => x !== null && c !== null && x > c) ?? null; }
  protected raiseAndGo(r: Room, cap: number | null): void {
    this.agent.setCap(r.id, cap);
    void this.agent.send(r.id, T.cost.goOn);
  }

  protected readonly tab = signal<'waiting' | 'rooms'>('rooms');
  protected readonly roomId = signal<string | null>(null);
  protected readonly room = computed(() => this.agent.rooms().find((r) => r.id === this.roomId()) ?? null);
  protected readonly draft = signal('');
  /** A task's instructions waiting in front of the designer's next message, per room (Paste feedback). */
  private readonly prefixes = new Map<string, string>();
  protected readonly hasPrefix = signal(false);
  protected readonly shots = signal<string[]>([]);
  protected readonly openSteps = signal<Set<number>>(new Set());
  protected readonly picks = signal<Record<string, string>>({});
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');

  protected readonly pending = computed(() => {
    const r = this.room();
    return r ? [...r.items].reverse().find((i) => ((i.k === 'permission' || i.k === 'plan') && !i.decided) || (i.k === 'question' && !i.answers)) ?? null : null;
  });
  protected readonly busy = computed(() => ['starting', 'working'].includes(this.room()?.state ?? ''));
  protected readonly canSend = computed(() => !!this.draft().trim() || this.shots().length > 0);
  protected readonly suggestions = computed(() => {
    const k = this.room()?.key ?? 'general';
    const kind = k.split(':')[0];
    return T.chat.suggest[kind] ?? T.chat.suggest['general'];
  });

  constructor() {
    // Opening Claude goes back to where you were: the room waiting on you first, else the last room.
    const w = this.agent.waiting()[0]?.room;
    const last = localStorage.getItem(LAST);
    const back = w ?? this.agent.rooms().find((x) => x.id === last);
    if (back) this.roomId.set(back.id);
    effect(() => { const id = this.roomId(); if (id) localStorage.setItem(LAST, id); });
    // Opening Claude from a ticket, a screen or a part of the screen goes straight to its room.
    effect(() => {
      const c = this.store.chatContext();
      if (!c) return;
      untracked(() => {
        // Busy: stay in it. A new job (send) on a ticket whose last conversation is finished, or a ticket
        // last talked about more than six hours ago, starts a fresh conversation; the old one is listed in it.
        const last = this.agent.roomsFor(c.key)[0];
        const busy = !!last && ['starting', 'working', 'waiting'].includes(last.state);
        const stale = !!last && last.items.length > 0 && Date.now() - (last.updatedAt ?? 0) > 6 * 3600 * 1000;
        const r = !last || busy ? this.agent.roomFor(c.key, c.title, c.context)
          : (c.send && last.items.length) || stale ? this.agent.freshRoom(c.key, c.title, c.context)
          : this.agent.roomFor(c.key, c.title, c.context);
        this.tab.set('rooms');
        this.roomId.set(r.id);
        this.store.chatContext.set(null);
        if (c.draft !== undefined) this.draft.set(c.draft);
        if (c.send && !['starting', 'working', 'waiting'].includes(r.state)) void this.agent.send(r.id, c.send, [], undefined, c.task);
        else if (c.task) { this.prefixes.set(r.id, c.task); this.hasPrefix.set(true); }
        setTimeout(() => this.box()?.nativeElement.focus(), 50);
      });
    });
    effect(() => {
      const id = this.store.openRoom();
      if (!id) return;
      untracked(() => { this.tab.set('rooms'); this.roomId.set(id); this.store.openRoom.set(null); });
    });
    // Follow the newest words only while the designer is at the bottom; reading above is left alone.
    effect(() => {
      this.room()?.items.length;
      this.room()?.items.at(-1);
      untracked(() => setTimeout(() => {
        const el = this.thread()?.nativeElement;
        if (!el) return;
        if (this.stick) el.scrollTop = el.scrollHeight; else this.below.set(true);
      }));
    });
    // A new room starts at its newest message.
    effect(() => { this.roomId(); untracked(() => { this.stick = true; this.below.set(false); }); });
    // Seconds since the last message, while Claude works.
    effect((onCleanup) => {
      if (!this.busy()) { this.elapsed.set(0); return; }
      const t0 = Date.now();
      const h = setInterval(() => this.elapsed.set(Math.floor((Date.now() - t0) / 1000)), 1000);
      onCleanup(() => clearInterval(h));
    });
  }

  protected removeRoom(x: Room): void {
    this.agent.remove(x.id);
    if (x.id === this.roomId()) this.roomId.set(this.agent.rooms()[0]?.id ?? null);
  }
  protected dot(s: string): string {
    return s === 'waiting' ? 'bg-amber-500' : s === 'error' ? 'bg-red-500' : s === 'working' || s === 'starting' ? 'bg-sky-500 animate-pulse' : s === 'done' ? 'bg-emerald-500' : 'bg-muted-foreground/40';
  }
  protected setTab(v: unknown): void { if (v === 'waiting' || v === 'rooms') this.tab.set(v); }
  protected open(r: Room): void { this.tab.set('rooms'); this.roomId.set(r.id); this.draft.set(''); this.shots.set([]); }
  /** Earlier conversations on the open room's ticket or screen, newest first. */
  protected readonly siblings = computed(() => { const r = this.room(); return r && !r.key.startsWith('general:') ? this.agent.roomsFor(r.key).filter((x) => x.id !== r.id && x.items.length) : []; });
  /** Which conversation on its key this room is (1 = the first), for the room list. */
  protected nth(x: Room): number { const all = this.agent.roomsFor(x.key).slice().reverse(); return x.key.startsWith('general:') ? 0 : all.findIndex((y) => y.id === x.id) + 1; }
  /** A new conversation: on the open room's ticket or screen when there is one, else a general one. Empty ones are reused. */
  protected newRoom(): void {
    const cur = this.room();
    if (cur && !cur.key.startsWith('general:') && cur.items.length) { this.open(this.agent.freshRoom(cur.key, cur.title, cur.context)); setTimeout(() => this.box()?.nativeElement.focus(), 50); return; }
    const page = this.route().page;
    const context = `Page: ${(T.nav as Record<string, string>)[page] ?? page}`;
    const empty = this.agent.rooms().find((x) => x.key.startsWith('general:') && !x.items.length);
    const r = empty ?? this.agent.roomFor(`general:${Date.now()}`, T.chat.newRoom, context);
    if (empty && empty.context !== context) this.agent.roomFor(empty.key, empty.title, context);
    this.open(r);
    setTimeout(() => this.box()?.nativeElement.focus(), 50);
  }
  protected pickModel(value: string, close: () => void): void { const r = this.room(); if (r) this.agent.setModel(r.id, value); close(); }

  protected async send(): Promise<void> {
    const r = this.room();
    if (!r || !this.canSend()) return;
    const text = this.draft().trim() || 'Look at the screenshot.';
    const task = this.prefixes.get(r.id);
    if (task) { this.prefixes.delete(r.id); this.hasPrefix.set(false); }
    const shots = this.shots();
    this.draft.set('');
    this.shots.set([]);
    await this.agent.send(r.id, text, shots, undefined, task);
  }
  protected key(e: KeyboardEvent): void {
    // Cmd+Enter answers a waiting change with Allow. Never for what leaves the machine: that needs a click.
    const open = this.pending();
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && open && open.k === 'permission' && !open.outward) { e.preventDefault(); this.decide(open, true); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void this.send(); }
  }
  protected use(s: string): void { this.draft.set(s); this.box()?.nativeElement.focus(); }

  /** Screenshots: paste or drop into the box, or pick a file. */
  protected async paste(e: ClipboardEvent): Promise<void> {
    const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter((f): f is File => !!f);
    if (files.length) { e.preventDefault(); await this.addFiles(files); }
  }
  protected async drop(e: DragEvent): Promise<void> {
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); await this.addFiles(files); }
  }
  protected async pick(input: HTMLInputElement): Promise<void> {
    await this.addFiles([...(input.files ?? [])]);
    input.value = '';
  }
  private async addFiles(files: File[]): Promise<void> {
    for (const f of files) {
      const p = await this.agent.saveImage(f);
      if (p) this.shots.update((s) => [...s, p]);
    }
  }
  protected dropShot(p: string): void { this.shots.update((s) => s.filter((x) => x !== p)); }
  protected shotName(p: string): string { return p.split('/').pop() ?? p; }

  protected decide(item: Item, allow: boolean): void {
    const r = this.room();
    if (r && (item.k === 'permission' || item.k === 'plan')) void this.agent.decide(r.id, item.reqId, allow);
  }
  protected choose(q: Question, label: string): void {
    this.picks.update((p) => {
      if (!q.multiSelect) return { ...p, [q.question]: label };
      const now = new Set((p[q.question] ?? '').split(', ').filter(Boolean));
      if (now.has(label)) now.delete(label); else now.add(label);
      return { ...p, [q.question]: [...now].join(', ') };
    });
  }
  protected picked(q: Question, label: string): boolean { return (this.picks()[q.question] ?? '').split(', ').includes(label); }
  protected sendAnswers(item: Item): void {
    const r = this.room();
    if (!r || item.k !== 'question') return;
    const answers = Object.fromEntries(item.questions.map((q) => [q.question, this.picks()[q.question] ?? '']));
    void this.agent.answerQuestion(r.id, item.reqId, answers);
    this.picks.set({});
  }
  protected allPicked(item: Item): boolean {
    return item.k === 'question' && item.questions.every((q) => !!this.picks()[q.question]);
  }
  protected retry(): void {
    const r = this.room();
    const last = r && [...r.items].reverse().find((i) => i.k === 'you');
    if (r && last && last.k === 'you') void this.agent.send(r.id, last.text, last.shots ?? []);
  }
  protected toggleSteps(i: number): void {
    this.openSteps.update((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  }
  protected waitText(i: Item): string {
    if (i.k === 'permission') return i.outward ? `${T.chat.leaves}: ${i.summary}` : `${T.chat.wantsTo}: ${i.summary}`;
    if (i.k === 'plan') return T.chat.planReady;
    if (i.k === 'question') return i.questions[0]?.question ?? T.chat.hasQuestion;
    return '';
  }
  protected stateTone(s: string): string {
    return s === 'waiting' ? 'border-amber-300 bg-amber-50 text-amber-900' : s === 'error' ? 'border-red-300 bg-red-50 text-red-800' : s === 'working' || s === 'starting' ? 'border-sky-300 bg-sky-50 text-sky-900' : '';
  }
  /** Hand the failed checks back to Claude, with what each one printed. */
  protected fixGate(i: Item): void {
    const r = this.room();
    if (!r || i.k !== 'gate') return;
    const lines = (i.failed ?? []).map((f) => `${f.name}:\n${f.lines.join('\n')}`).join('\n\n');
    void this.agent.send(r.id, T.chat.gate.fixMessage(lines));
  }
  protected readonly levels = ['large', 'medium', 'small'] as const;
  protected readonly elapsed = signal(0);
  protected readonly below = signal(false);
  private stick = true;
  /** Claude is on it but has not written yet: the empty space shows where the answer will come. */
  protected readonly pendingAnswer = computed(() => {
    const r = this.room();
    if (!r || !this.busy()) return false;
    const last = r.items.at(-1);
    return !last || last.k === 'you' || last.k === 'steps' || (last.k === 'permission' && !!last.decided) || (last.k === 'plan' && !!last.decided) || (last.k === 'question' && !!last.answers);
  });
  /** The newest answer keeps its tools in view; older ones show them on hover. */
  protected readonly lastAnswer = computed(() => { const it = this.room()?.items ?? []; for (let n = it.length - 1; n >= 0; n--) if (it[n].k === 'text') return n; return -1; });
  protected onScroll(): void {
    const el = this.thread()?.nativeElement;
    if (!el) return;
    this.stick = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (this.stick) this.below.set(false);
  }
  protected toBottom(): void {
    const el = this.thread()?.nativeElement;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    this.stick = true;
    this.below.set(false);
  }
  protected readonly rounds = SELF_ROUNDS;
  protected count(i: Item, lv: string): number { return i.k === 'review' ? (i.findings ?? []).filter((f) => f.level === lv).length : 0; }
  protected sendFindings(i: Item): void {
    const r = this.room();
    if (r && i.k === 'review') void this.agent.send(r.id, this.agent.fixText((i.findings ?? []).filter((f) => f.level !== 'large')));
  }
  private readonly setup = inject(SetupService);
  protected readonly onboardOpen = signal(false);
  protected readonly onboardCopied = signal(false);
  protected readonly onboardText = computed(() => onboardPrompt(this.setup.state()));
  protected async copyOnboard(): Promise<void> {
    await navigator.clipboard.writeText(this.onboardText());
    this.onboardCopied.set(true);
    setTimeout(() => this.onboardCopied.set(false), 1500);
  }
  protected undo(undoId: string): void {
    const r = this.room();
    if (r) void this.agent.undo(r.id, undoId);
  }
  protected matchAgain(name: string): void { void this.agent.matchScreen(name); }
  protected goPreview(): void { window.location.hash = '#/preview'; }
  protected updated(r: Room): string { return new Date(r.updatedAt).toISOString(); }
}
