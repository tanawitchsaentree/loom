import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';

import { NxIconModule } from '@allianz/ng-aquila/icon';

// One page header: eyebrow (14px, muted) + title (28px/400, text-01) + caption
// (14px, muted, 32px bottom margin), optional back link and actions slot.
// See DESIGN_PRINCIPLES.md "Component variant contracts".
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [NxIconModule],
  templateUrl: './page-header.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './page-header.component.scss'
})
export class PageHeaderComponent {
  @Input({ required: true }) title!: string;
  @Input() eyebrow?: string;
  @Input() subtitle?: string;
  @Input() showBack = false;
  @Input() backLabel = 'Back';
  @Output() back = new EventEmitter<void>();
}
