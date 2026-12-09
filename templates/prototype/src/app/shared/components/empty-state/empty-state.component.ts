import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

import { NxIconModule } from '@allianz/ng-aquila/icon';

// One empty state for every list and table: centred muted text, with an optional
// icon, hint and action. audit:table-empty requires every table to have one.
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [NxIconModule],
  templateUrl: './empty-state.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './empty-state.component.scss'
})
export class EmptyStateComponent {
  @Input({ required: true }) message!: string;
  @Input() hint?: string;
  @Input() icon?: string;
  // Projection slots: [body] for rare rich content (e.g. a short "you can" list), [action] for a
  // button or button group. Neither slot renders anything if unused.
}
