import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRotateCw } from '@ng-icons/lucide';
import { RefreshService } from '../refresh';

/** "Updated 3 h ago · Refresh": all tickets, or one ticket when key is set. Quiet until pressed. */
@Component({
  selector: 'loom-refresh-chip',
  imports: [NgIcon],
  providers: [provideIcons({ lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap' },
  template: `
    <span class="loom-hint !text-xs tabular-nums" [attr.data-refresh-updated]="key() || 'all'">{{ busy() ? 'Getting the latest from Jira' : refresh.updated(key()) }}</span>
    <button class="ws-link" (click)="refresh.run(key())" [disabled]="refresh.running() || !refresh.available" [attr.data-refresh]="key() || 'all'"
      [attr.title]="key() ? 'Get this ticket again from Jira (a few seconds)' : 'Get every ticket and the PI plan again from Jira and Confluence (about a minute)'">
      <ng-icon name="lucideRotateCw" size="12" [class.animate-spin]="busy()" />{{ key() ? 'Refresh this ticket' : 'Refresh' }}
    </button>
  `,
})
export class RefreshChip {
  protected readonly refresh = inject(RefreshService);
  readonly key = input<string>('');
  protected readonly busy = computed(() => this.refresh.busyKey() === this.key());
}
