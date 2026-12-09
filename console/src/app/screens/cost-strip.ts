import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown } from '@ng-icons/lucide';
import { CAT_COLOR, type CostRow, catLabel, parts, took, tokens, topLine, usd } from '../cost';
import { T } from '../content';

/**
 * One line under a finished command: "$0.84 est. · 4 min · Figma 62%". Open it for the coloured split,
 * the three costliest steps, and the model, tokens and turns.
 */
@Component({
  selector: 'loom-cost-strip',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronDown })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cost-strip.html',
})
export class CostStrip {
  readonly row = input.required<CostRow>();
  /** Start open (the Cost page's table). */
  readonly start = input(false);
  /** Two columns for the split where there is room (the Cost page). */
  readonly wide = input(false);
  protected readonly T = T;
  protected readonly usd = usd;
  protected readonly took = took;
  protected readonly tok = tokens;
  protected readonly color = CAT_COLOR;
  protected readonly catLabel = catLabel;
  private readonly flip = signal<boolean | null>(null);
  protected readonly open = computed(() => this.flip() ?? this.start());
  protected readonly parts = computed(() => parts(this.row().by ?? {}));
  protected readonly top = computed(() => topLine(this.row().by ?? {}));
  protected toggle(): void { this.flip.set(!this.open()); }
}
