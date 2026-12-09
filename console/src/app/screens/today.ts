import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowUp, lucideBot, lucideCircleCheck, lucideCircleDollarSign, lucideCopy, lucideExternalLink, lucideImagePlus, lucideMonitor, lucideTriangleAlert, lucideFolderOpen, lucideCircleDashed } from '@ng-icons/lucide';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { toast } from 'ngx-sonner';
import { T } from '../content';
import { CostService, usd } from '../cost';
import { LoomStore } from '../store';
import { RepoService, type StreamView, ago, headline } from '../streams';
import { WorkspaceService } from '../workspace';
import { AgentService, type Item } from '../agent';
import { SetupService } from '../setup';
import { Box, LinkRow } from './box';

const SHARE = ['git push origin main', 'npm run deploy', 'npm run verify:live'];

@Component({
  selector: 'loom-today',
  imports: [HlmAlertImports, HlmBadgeImports, HlmButtonImports, HlmDialogImports, NgIcon],
  providers: [provideIcons({ lucideArrowUp, lucideBot, lucideCircleCheck, lucideCircleDollarSign, lucideCopy, lucideExternalLink, lucideImagePlus, lucideMonitor, lucideTriangleAlert, lucideFolderOpen, lucideCircleDashed })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './today.html',
})
export class Today {
  protected readonly cost = inject(CostService);
  protected readonly usd = usd;
  protected readonly T = T;
  protected readonly store = inject(LoomStore);
  protected readonly repo = inject(RepoService);
  protected readonly ws = inject(WorkspaceService);
  protected readonly share = SHARE;
  protected readonly ago = ago;
  protected readonly headline = headline;
  protected readonly agent = inject(AgentService);
  protected readonly setup = inject(SetupService);

  protected readonly deployedOn = computed(() => {
    const at = this.repo.status()?.deployedAt;
    return at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  });
  /** Tickets with something to decide, the most first. */
  protected readonly toDecide = computed(() =>
    this.ws.tickets().filter((t) => t.blocking.length || t.ideasOpen.length)
      .sort((a, b) => b.blocking.length + b.ideasOpen.length - (a.blocking.length + a.ideasOpen.length)).slice(0, 5),
  );

  /** What blocks on the designer: Claude waiting, and tickets that cannot be Final. */
  protected readonly blockedTickets = computed(() => this.toDecide().filter((t) => t.blocking.length));
  protected readonly needCount = computed(() => this.agent.waiting().length + this.blockedTickets().length);
  /** Streams that moved today first, then by last change; quiet ones last. */
  protected readonly streams = computed(() =>
    [...this.repo.streams()].sort((a, b) => b.today - a.today || (b.last?.date ?? '').localeCompare(a.last?.date ?? '')),
  );
  protected readonly moving = computed(() => this.repo.streams().filter((s) => s.today > 0).length);
  protected readonly linkAge = computed(() => {
    const at = this.repo.status()?.deployedAt;
    return at ? Math.floor((Date.now() - new Date(at).getTime()) / 86400000) : 0;
  });

  constructor() {
    void this.repo.load();
    if (!this.ws.data()) void this.ws.load();
  }

  protected open(s: StreamView): void {
    if (s.check.url.startsWith('#')) window.location.hash = s.check.url;
    else window.open(s.check.url, '_blank');
  }
  protected waitText(i: Item): string {
    if (i.k === 'permission') return i.outward ? `${T.chat.leaves}: ${i.summary}` : i.summary;
    if (i.k === 'plan') return T.chat.planReady;
    if (i.k === 'question') return i.questions[0]?.question ?? T.chat.hasQuestion;
    return '';
  }
  protected openWaiting(): void {
    this.store.chatContext.set(null);
    this.store.chatOpen.set(true);
  }
  protected startClaude(): void {
    this.store.ask({ key: 'general', title: 'Today', context: 'Page: Today. The designer is starting something new; find which stream it belongs to (workspace, Figma work, prototype screens) before acting.' });
  }
  protected copy(text: string): void {
    void navigator.clipboard?.writeText(text);
    toast.success(T.doc_copied);
  }
}
