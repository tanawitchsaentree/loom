import { ChangeDetectionStrategy, Component, Directive, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideChevronUp, lucideMaximize2, lucideMinimize2, lucidePlus, lucideSearch, lucideSquareTerminal, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { T } from '../content';
import { TerminalService } from '../terminal';

/** The element xterm draws into: when it is on the page, TerminalService builds the terminal in it. */
@Directive({ selector: '[loomTermHost]' })
export class TermHost {
  readonly tabId = input.required<string>({ alias: 'loomTermHost' });
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const svc = inject(TerminalService);
    afterNextRender(() => void svc.mount(this.tabId(), el));
  }
}

/** The terminal dock under the page: tabs, search, drag the top edge to resize. It folds away without ending the shells. */
@Component({
  selector: 'loom-terminal-dock',
  imports: [HlmButtonImports, NgIcon, TermHost],
  providers: [provideIcons({ lucideChevronDown, lucideChevronUp, lucideMaximize2, lucideMinimize2, lucidePlus, lucideSearch, lucideSquareTerminal, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './terminal-dock.html',
  host: { class: 'contents' },
})
export class TerminalDock {
  protected readonly T = T;
  protected readonly term = inject(TerminalService);
  protected readonly miss = signal(false);
  private readonly findBox = viewChild<ElementRef<HTMLInputElement>>('q');
  /** Opening the search puts the cursor in it, and selects what was there so typing replaces it. */
  private readonly focusFind = effect(() => { const el = this.findBox()?.nativeElement; if (el && this.term.searching()) { el.focus(); el.select(); } });

  /** Drag the top edge: the dock grows upward, the page above gives the room. */
  protected drag(e: PointerEvent): void {
    e.preventDefault(); // keep the keyboard in the terminal while dragging
    const bar = e.currentTarget as HTMLElement;
    const y0 = e.clientY; const h0 = this.term.height();
    bar.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => this.term.setHeight(h0 + (y0 - m.clientY));
    const up = () => { this.term.focus(); bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  }
  protected find(q: string, back: boolean): void { this.miss.set(!!q && !this.term.find(q, back)); }
  protected findKey(e: KeyboardEvent, input: HTMLInputElement): void {
    if (e.key === 'Enter') { e.preventDefault(); this.find(input.value, e.shiftKey); }
    else if (e.key === 'Escape') { e.preventDefault(); this.miss.set(false); this.term.closeSearch(); }
  }
  protected tabKey(e: KeyboardEvent, id: string): void {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.term.closeTab(id); }
  }
}
