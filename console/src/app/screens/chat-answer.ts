import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowUpRight, lucideCheck, lucideChevronLeft, lucideChevronRight, lucideCircle, lucideCircleAlert, lucideCircleCheck, lucideCopy, lucideInfo, lucideLightbulb, lucideOctagonAlert, lucideQuote, lucideSparkles, lucideSquare, lucideTriangleAlert, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AgentService, shown, type Item } from '../agent';
import { T } from '../content';
import { blocks, isLead, segments, settle, words, type Block } from './chat-text';
import { FigmaPlanCard, findPlan } from './figma-plan';

type TextItem = Extract<Item, { k: 'text' }>;

/**
 * One answer from Claude. It can be adjusted where it stands: the new version is written over
 * the old one in the same place, and every version stays, so a good answer never scrolls away.
 */
@Component({
  selector: 'loom-chat-answer',
  imports: [HlmButtonImports, NgIcon, NgTemplateOutlet, FigmaPlanCard],
  providers: [provideIcons({ lucideArrowUpRight, lucideCheck, lucideChevronLeft, lucideChevronRight, lucideCircle, lucideCircleAlert, lucideCircleCheck, lucideCopy, lucideInfo, lucideLightbulb, lucideOctagonAlert, lucideQuote, lucideSparkles, lucideSquare, lucideTriangleAlert, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'group/answer relative block' },
  templateUrl: './chat-answer.html',
  styleUrl: './chat-answer.css',
})
export class ChatAnswer {
  protected readonly T = T;
  protected readonly agent = inject(AgentService);
  readonly roomId = input.required<string>();
  readonly index = input.required<number>();
  readonly item = input.required<TextItem>();
  /** Claude is still writing this answer, so it cannot be adjusted yet. */
  readonly writing = input(false);
  /** The newest answer: its Copy and Adjust stay in view, so they are found without hovering. */
  readonly latest = input(false);

  protected readonly segments = segments;
  protected readonly isLead = isLead;
  protected readonly calloutIcon: Record<string, string> = { note: 'lucideInfo', tip: 'lucideLightbulb', important: 'lucideCircleAlert', warning: 'lucideTriangleAlert', caution: 'lucideOctagonAlert', quote: 'lucideQuote' };
  /** The code block whose Copy was just pressed. */
  protected readonly copiedText = signal('');
  protected readonly words = words;
  private readonly key = computed(() => `${this.roomId()}#${this.index()}`);
  protected readonly adj = computed(() => this.agent.adjusting()[this.key()] ?? null);
  protected readonly text = computed(() => shown(this.item()));
  /** What is drawn: the answer, or while it changes, the new part (glowing in) and the old rest (lit). */
  protected readonly view = computed<{ main: Block[]; ink: boolean; sweep: boolean; tail: Block[] }>(() => {
    const a = this.adj();
    if (a && !a.error) {
      if (!a.chunks.length) return { main: blocks(a.from), ink: false, sweep: true, tail: [] };
      const written = a.chunks.map((c) => c.t).join('');
      // The old rest starts at a whole line, never in the middle of a word.
      const cut = a.from.indexOf('\n', written.length);
      const rest = written.length >= a.from.length || cut < 0 ? '' : a.from.slice(cut + 1);
      return { main: blocks(settle(written)), ink: true, sweep: false, tail: rest.trim() ? blocks(settle(rest)) : [] };
    }
    if (this.writing()) return { main: blocks(settle(this.text())), ink: true, sweep: false, tail: [] };
    return { main: blocks(this.text()), ink: false, sweep: false, tail: [] };
  });
  /** A figma-pipeline plan or audit in the answer becomes a card; the words around it stay words. */
  protected readonly split = computed(() => {
    if (this.writing() || this.adj()) return null;
    const f = findPlan(this.text());
    return f ? { before: blocks(f.before), plan: f.plan, after: blocks(f.after) } : null;
  });
  protected readonly count = computed(() => this.item().versions?.length ?? 1);
  protected readonly v = computed(() => (this.item().versions?.length ? this.item().v ?? 0 : 0));
  protected readonly how = computed(() => this.item().versions?.[this.v()]?.how ?? '');
  protected readonly thai = computed(() => /[฀-๿]/.test(this.text()));
  protected readonly quickPart = computed(() => ['Shorter', 'Simpler words', 'Rewrite it', this.thai() ? T.chat.adjust.toEnglish : T.chat.adjust.toThai]);
  protected readonly quick = computed(() => [...T.chat.adjust.quick, this.thai() ? T.chat.adjust.toEnglish : T.chat.adjust.toThai]);

  protected readonly open = signal(false);
  protected readonly how2 = signal('');
  protected readonly part = signal('');
  protected readonly copied = signal(false);
  protected readonly flash = signal(false);
  protected readonly height = signal<number | null>(null);
  /** Hold the height by hand only while it changes, so it grows and shrinks smoothly. */
  protected readonly sized = computed(() => !!this.adj() || this.flash());

  private readonly inner = viewChild<ElementRef<HTMLElement>>('inner');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly drawer = viewChild<ElementRef<HTMLElement>>('drawer');

  constructor() {
    const destroy = inject(DestroyRef);
    // The bar goes when the highlight goes.
    const onSel = () => { if (this.bar() && !this.barTyping() && !(window.getSelection()?.toString().trim())) this.closeBar(); };
    document.addEventListener('selectionchange', onSel);
    destroy.onDestroy(() => document.removeEventListener('selectionchange', onSel));
    const ro = new ResizeObserver(([e]) => this.height.set(Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)));
    effect(() => { const el = this.inner()?.nativeElement; if (el) untracked(() => ro.observe(el)); });
    destroy.onDestroy(() => ro.disconnect());
    // A new version landed: one soft pass of light over it.
    let last = 0;
    effect(() => {
      const at = this.agent.landed()[this.key()] ?? 0;
      if (!at || at === last) return;
      last = at;
      untracked(() => { this.flash.set(true); setTimeout(() => this.flash.set(false), 1400); });
    });
  }

  protected toggle(): void {
    this.open.update((o) => !o);
    if (this.open()) this.reveal();
  }
  /** The drawer opens under the answer; bring it into view above the message box. */
  private reveal(): void {
    setTimeout(() => this.field()?.nativeElement.focus({ preventScroll: true }), 60);
    setTimeout(() => this.drawer()?.nativeElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 340);
  }
  /** Selecting words in the answer means: adjust only these. */
  /** Highlighting words shows a small bar right there: adjust only these words. */
  protected readonly bar = signal<{ top: number; left: number } | null>(null);
  protected readonly barHow = signal('');
  protected readonly barTyping = signal(false);
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  protected select(): void {
    const sel = window.getSelection();
    const el = this.body()?.nativeElement;
    const t = sel?.toString().trim() ?? '';
    if (!sel || !el || t.length < 3 || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode) || this.writing() || this.adj()) { this.bar.set(null); return; }
    const r = sel.getRangeAt(0).getBoundingClientRect();
    const h = (this.hostEl.nativeElement as HTMLElement).getBoundingClientRect();
    this.part.set(t);
    this.barHow.set('');
    this.barTyping.set(false);
    // Above the highlight, kept inside the answer's width.
    // Above the highlight when there is room, else just below it; never over the words themselves.
    const above = r.top - h.top - 48;
    const top = above >= 0 && r.top - 48 > 60 ? above : r.bottom - h.top + 8;
    this.bar.set({ top, left: Math.min(Math.max(0, r.left - h.left), Math.max(0, h.width - 420)) });
  }
  protected closeBar(): void { this.bar.set(null); if (!this.open()) this.part.set(''); }
  protected runBar(how: string): void {
    this.open.set(false);
    this.bar.set(null);
    this.run(how);
  }
  protected barKey(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.runBar(this.barHow()); }
    if (e.key === 'Escape') this.closeBar();
  }
  protected run(how: string): void {
    const h = how.trim();
    if (!h) return;
    this.agent.adjust(this.roomId(), this.index(), h, this.part() || undefined);
    this.open.set(false);
    this.how2.set('');
    this.part.set('');
    window.getSelection()?.removeAllRanges();
  }
  protected key2(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.run(this.how2()); }
    if (e.key === 'Escape') this.open.set(false);
  }
  protected again(): void {
    const a = this.adj();
    if (!a) return;
    this.agent.clearAdjustError(this.roomId(), this.index());
    this.part.set(a.part ?? '');
    this.run(a.how);
  }
  protected step(d: number): void { this.agent.setVersion(this.roomId(), this.index(), this.v() + d); }
  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.text());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1200);
  }
  protected async copyText(v: string): Promise<void> {
    await navigator.clipboard.writeText(v);
    this.copiedText.set(v);
    setTimeout(() => this.copiedText.set(''), 1200);
  }
  protected errorText(code: string): string { return T.chat.errors[code] ?? code; }
}
