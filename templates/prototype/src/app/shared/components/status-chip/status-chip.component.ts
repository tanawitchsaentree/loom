import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** The only colours a status may take. Map a domain status to a tone in core/config/status.config.ts. */
export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

// The one place status colour is applied (audit:status-colors): tone -> --status-<tone>-bg/color,
// defined in styles/_status-tokens.scss and re-mapped for A1 in styles/themes/_a1.scss.
@Component({
  selector: 'app-status-chip',
  standalone: true,
  templateUrl: './status-chip.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './status-chip.component.scss'
})
export class StatusChipComponent {
  @Input({ required: true }) label!: string;
  @Input() tone: StatusTone = 'neutral';
  /** 'pill' = filled chip (default). 'text' = colour only, for inline text in a dense table. */
  @Input() variant: 'pill' | 'text' = 'pill';

  get bg(): string | null {
    return this.variant === 'pill' ? `var(--status-${this.tone}-bg)` : null;
  }
  get color(): string {
    return `var(--status-${this.tone}-color)`;
  }
}
