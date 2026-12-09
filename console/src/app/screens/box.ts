import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight } from '@ng-icons/lucide';

/** A titled bordered list, the dense container every overview screen uses. */
@Component({
  selector: 'loom-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-2' },
  template: `
    <h2 class="text-sm font-semibold">{{ title() }}</h2>
    <div class="bg-card overflow-hidden rounded-lg border"><ng-content /></div>
  `,
})
export class Box {
  readonly title = input.required<string>();
}

/** One row that opens something: leading mark, title, one line under it, chevron or a word at the end. */
@Component({
  selector: 'loom-link-row',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block border-b last:border-b-0' },
  template: `
    <a [href]="href()" class="hover:bg-muted/60 focus-visible:bg-muted flex items-center gap-3 px-4 py-3 focus-visible:outline-none">
      <ng-content select="[leading]" />
      <div class="min-w-0 flex-1">
        <div class="truncate text-sm font-medium">{{ title() }}</div>
        <div class="text-muted-foreground truncate text-xs">{{ sub() }}</div>
      </div>
      @if (end()) {
        <span class="text-sm font-medium">{{ end() }}</span>
      } @else {
        <ng-icon name="lucideChevronRight" class="text-muted-foreground" size="16" aria-hidden="true" />
      }
    </a>
  `,
})
export class LinkRow {
  readonly href = input.required<string>();
  readonly title = input.required<string>();
  readonly sub = input('');
  readonly end = input('');
}
