import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NxIconModule } from '@allianz/ng-aquila/icon';

import { NAV_ITEMS } from '../../../core/config/nav.config';
import { MockStateService } from '../../../core/mock/state/mock-state.service';
import { PROJECT } from '../../../core/config/project.config';

// BLESSED: the page shell. Header (product name, persona) + left menu + content area.
// Replace the menu with your product's real one (core/config/nav.config.ts); keep this layout.
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NxIconModule],
  templateUrl: './shell.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './shell.component.scss'
})
export class ShellComponent {
  readonly nav = NAV_ITEMS;
  readonly product = PROJECT.productName;
  readonly persona = inject(MockStateService).persona;
  readonly collapsed = signal(false);

  toggle(): void {
    this.collapsed.update(c => !c);
  }
}
