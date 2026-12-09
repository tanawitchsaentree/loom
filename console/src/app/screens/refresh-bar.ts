import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy, lucideTriangleAlert, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { RefreshService } from '../refresh';

/** Only when a refresh failed: what went wrong in plain words and the one step that fixes it. */
@Component({
  selector: 'loom-refresh-bar',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({ lucideCheck, lucideCopy, lucideTriangleAlert, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (refresh.failure(); as p) {
      @if (refresh.dismissed() === 0 || refresh.dismissed() !== refresh.state()?.finishedAt) {
        <div class="ws-data items-center" role="status" data-refresh-failed>
          <ng-icon name="lucideTriangleAlert" size="15" class="shrink-0 text-amber-600" />
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-medium text-[var(--ink)]">Tickets were not refreshed.</span><span>{{ p.why }}</span>
            @if (p.fix) {
              <span class="loom-hint">{{ p.step }}</span>
              <code class="loom-inset !px-2 !py-0.5 text-[13px]">{{ p.fix }}</code>
              <button hlmBtn size="sm" variant="outline" class="h-7" (click)="copy(p.fix)"><ng-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" />{{ copied() ? 'Copied' : 'Copy' }}</button>
            }
          </div>
          <button hlmBtn size="sm" variant="outline" class="h-7" (click)="refresh.run()">Try again</button>
          <button hlmBtn size="sm" variant="ghost" class="h-7" (click)="refresh.dismissed.set(refresh.state()?.finishedAt ?? 0)" aria-label="Hide" title="Hide"><ng-icon name="lucideX" /></button>
        </div>
      }
    }
  `,
})
export class RefreshBar {
  protected readonly refresh = inject(RefreshService);
  protected readonly copied = signal(false);
  protected async copy(v: string): Promise<void> { await navigator.clipboard.writeText(v); this.copied.set(true); setTimeout(() => this.copied.set(false), 1200); }
}
