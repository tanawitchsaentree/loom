import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideCircleCheck, lucideCircleX, lucideExternalLink, lucideLoaderCircle } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { AgentService, type Item } from '../agent';
import { Brand } from '../brand';
import { T } from '../content';
import { CostStrip } from './cost-strip';

/** A Figma job Loom ran by itself (docs/cheap-runs.md Flow A): its steps, then the Figma picture, link, count and price. */
@Component({
  selector: 'loom-figma-job',
  imports: [NgIcon, Brand, CostStrip, HlmButtonImports],
  providers: [provideIcons({ lucideChevronDown, lucideCircleCheck, lucideCircleX, lucideExternalLink, lucideLoaderCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './figma-job.html',
})
export class FigmaJobCard {
  readonly item = input.required<Extract<Item, { k: 'figma-job' }>>();
  readonly again = output<string>();
  private readonly agent = inject(AgentService);
  protected readonly T = T;
  protected readonly img = signal<string | null>(null);
  protected readonly showSteps = signal(false);
  protected readonly showLeft = signal(false);
  protected secs(ms: number | undefined): number { return Math.round((ms ?? 0) / 1000); }
  constructor() {
    effect(() => {
      const shot = this.item().done?.shot;
      if (shot) void this.agent.image(shot).then((u) => this.img.set(u));
    });
  }
}
