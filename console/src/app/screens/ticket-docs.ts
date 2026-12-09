import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideExternalLink, lucideFileText, lucideRotateCw, lucideTriangleAlert } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { RefreshService } from '../refresh';
import { ago } from '../streams';

/** The Confluence pages a ticket links to (Jira, its UX doc, its ticket file): title, last edit, changed since you opened it. */
@Component({
  selector: 'loom-ticket-docs',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({ lucideExternalLink, lucideFileText, lucideRotateCw, lucideTriangleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ticket-docs.html',
})
export class TicketDocs {
  protected readonly refresh = inject(RefreshService);
  readonly ticket = input.required<string>();
  protected readonly list = computed(() => this.refresh.docs()[this.ticket()] ?? null);
  protected readonly busy = computed(() => this.refresh.docsBusy() === this.ticket());
  protected readonly ago = ago;
  constructor() {
    effect(() => { const k = this.ticket(); untracked(() => void this.refresh.loadDocs(k)); });
  }
}
