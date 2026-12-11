import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, input, output } from '@angular/core';
import { type Anchor, CHANGE_LABEL, CHANGE_TONE, type Domain } from '../flow-v2';

/**
 * The map of the work (docs/user-flow-v2.md 4.1, 4.2): stages left to right, their steps top to
 * bottom. With a ticket: its steps are lit with the kind of change, everything else goes quiet.
 * Other tickets on the same step show as keys (overlaps). Without a ticket: the portfolio, every
 * ticket on the step it touches, so busy and empty parts of the work are plain to see.
 */
@Component({
  selector: 'loom-flow-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex gap-3 overflow-x-auto pb-2" data-flow-map>
      @for (s of stages(); track s.id) {
        <section [attr.data-stage-lit]="s.lit ? '' : null" class="loom-inset w-60 shrink-0 space-y-1 p-2" [class.opacity-60]="!!anchors().length && !s.lit">
          <h4 class="flex items-center gap-2 px-2 pt-1 pb-1 text-sm font-semibold" [class]="s.lit || !anchors().length ? 'text-zinc-900' : 'text-zinc-500'">
            <span class="min-w-0 flex-1 truncate">{{ s.title }}</span>
            @if (s.count) { <span class="text-xs font-normal text-zinc-500 tabular-nums">{{ s.count }}</span> }
          </h4>
          @for (st of s.steps; track st.id) {
            <div class="rounded-md px-2 py-1.5 text-sm" [class]="st.anchor ? 'bg-white shadow-sm ring-1 ring-zinc-200' : ''" [attr.data-step]="st.id" [attr.data-lit]="st.anchor ? '' : null">
              <div class="flex items-start gap-2">
                <span class="min-w-0 flex-1" [class]="st.anchor || !anchors().length ? 'text-zinc-900' : 'text-zinc-400'">{{ st.title }}</span>
                @if (st.anchor) { <span class="loom-chip shrink-0 !text-xs" [class]="tone[st.anchor.change]">{{ label[st.anchor.change] }}</span> }
              </div>
              @if (st.anchor) { <p class="mt-1 text-xs leading-4 text-zinc-600" [class.italic]="st.anchor.confidence === 'assumed'">{{ st.anchor.what }}</p> }
              @if (st.others.length) {
                <div class="mt-1 flex flex-wrap gap-1">
                  @for (k of st.others.slice(0, showAll() ? 6 : 3); track k) {
                    <button class="rounded-md bg-zinc-100 px-1.5 text-xs leading-5 text-zinc-600 tabular-nums hover:bg-zinc-200 hover:text-zinc-900" (click)="openTicket.emit(k)" [attr.title]="'Open ' + k">{{ short(k) }}</button>
                  }
                  @if (st.others.length > (showAll() ? 6 : 3)) { <span class="text-xs leading-5 text-zinc-500">+{{ st.others.length - (showAll() ? 6 : 3) }}</span> }
                </div>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class FlowMap {
  readonly domain = input.required<Domain>();
  /** This ticket's anchors; empty for the portfolio. */
  readonly anchors = input<Anchor[]>([]);
  /** Other tickets per step id. */
  readonly others = input<Record<string, string[]>>({});
  readonly showAll = input(false);
  readonly openTicket = output<string>();
  protected readonly label = CHANGE_LABEL;
  private readonly host = inject(ElementRef<HTMLElement>);

  constructor() {
    // The first stage this ticket touches comes into view, so a lit step is never off to the side.
    afterRenderEffect(() => {
      this.stages();
      const row = this.host.nativeElement.querySelector('[data-flow-map]') as HTMLElement | null;
      const lit = row?.querySelector('[data-stage-lit]') as HTMLElement | null;
      if (row && lit) row.scrollLeft = Math.max(0, lit.offsetLeft - row.offsetLeft - 12);
    });
  }
  protected readonly tone = CHANGE_TONE;
  protected short(k: string): string { return k.replace(/^[A-Z][A-Z0-9]*-/, ''); }

  protected readonly stages = computed(() => {
    const by = new Map(this.anchors().map((a) => [a.step, a]));
    const others = this.others();
    return this.domain().stages.map((s) => {
      const steps = s.steps.map((st) => ({ ...st, anchor: by.get(st.id) ?? null, others: others[st.id] ?? [] }));
      return { ...s, steps, lit: steps.some((x) => x.anchor), count: new Set(steps.flatMap((x) => x.others)).size };
    });
  });
}
