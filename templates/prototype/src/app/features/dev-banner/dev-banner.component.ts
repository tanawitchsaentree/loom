import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NxButtonModule } from '@allianz/ng-aquila/button';
import { NxDropdownModule } from '@allianz/ng-aquila/dropdown';
import { NxFormfieldModule } from '@allianz/ng-aquila/formfield';
import { NxIconModule } from '@allianz/ng-aquila/icon';

import { APP_THEMES, AppTheme, ThemeService } from '../../core/services/theme.service';
import { MockStateService } from '../../core/mock/state/mock-state.service';
import { TicketService } from '../../core/services/ticket.service';
import { TicketAc } from '../../core/models/ticket.model';
import { ToastService } from '../../shared/components/toast/toast.service';

const OPEN_KEY = 'dev-banner:open';

/**
 * The DEV banner: the reviewer's tools on every page, also on the deployed link (CLAUDE.md
 * RULE 1). Pick a ticket, Apply one of its ACs (sets the mock state, opens the page), switch the
 * persona ("View as") and the theme, reset the mock data. Not part of the product being shown.
 */
@Component({
  selector: 'app-dev-banner',
  imports: [NxButtonModule, NxDropdownModule, NxFormfieldModule, NxIconModule],
  templateUrl: './dev-banner.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dev-banner.component.scss'
})
export class DevBannerComponent implements OnInit {
  private readonly themeSvc = inject(ThemeService);
  private readonly state = inject(MockStateService);
  private readonly toast = inject(ToastService);
  readonly tickets = inject(TicketService);

  readonly themes = APP_THEMES;
  readonly theme = this.themeSvc.theme;
  readonly personas = this.state.personas;
  readonly persona = this.state.persona;
  readonly open = signal(localStorage.getItem(OPEN_KEY) === '1');

  ngOnInit(): void {
    void this.tickets.load().then(() => this.tickets.reopenLast());
  }

  toggle(): void {
    this.open.update(o => !o);
    localStorage.setItem(OPEN_KEY, this.open() ? '1' : '0');
  }

  setTheme(t: AppTheme): void {
    this.themeSvc.set(t);
  }

  setPersona(id: string): void {
    this.state.setPersona(id);
  }

  pickTicket(ticketId: string): void {
    void this.tickets.open(this.tickets.index().find(t => t.ticketId === ticketId));
  }

  async apply(ac: TicketAc): Promise<void> {
    await this.tickets.apply(ac);
    this.toast.info(`${ac.id} applied`, ac.howToTest.trigger);
  }

  reset(): void {
    this.state.reset();
    this.toast.info('Mock data reset');
  }
}
