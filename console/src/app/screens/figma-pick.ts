import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toast } from 'ngx-sonner';
import { T } from '../content';
import { ProjectService } from '../project';
import { Box } from './box';

/** Figma page before a Kit is chosen: the Figma files Loom found in the project, one press to pick the Kit. */
@Component({
  selector: 'loom-figma-pick',
  imports: [HlmButtonImports, Box],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full' },
  template: `
    <div loom-page="read">
      <div loom-stack="section">
        <div loom-stack="inline">
          <h1 class="text-lg font-semibold">{{ T.figmaPick.title }}</h1>
          <p class="text-muted-foreground text-sm">{{ T.figmaPick.sub }}</p>
        </div>
        @if (svc.project().figma.files?.length) {
          <loom-box [title]="T.figmaPick.found">
            <ul>
              @for (f of svc.project().figma.files; track f.key) {
                <li class="border-b last:border-b-0" loom-pad="tight">
                  <div loom-row="item" align="between">
                    <div loom-stack="inline">
                      <span class="text-sm font-medium">{{ f.name }}</span>
                      @if (f.from) { <span class="text-muted-foreground text-xs">{{ T.figmaPick.from(f.from) }}</span> }
                    </div>
                    <button hlmBtn size="sm" [disabled]="busy()" (click)="use(f.key, f.name)">{{ T.figmaPick.use }}</button>
                  </div>
                </li>
              }
            </ul>
          </loom-box>
        } @else {
          <p class="text-muted-foreground text-sm">{{ T.figmaPick.none }}</p>
        }
      </div>
    </div>
  `,
})
export class FigmaPick {
  protected readonly T = T;
  protected readonly svc = inject(ProjectService);
  protected readonly busy = signal(false);
  protected async use(key: string, name: string): Promise<void> {
    this.busy.set(true);
    const r = await this.svc.setKit(key, name);
    this.busy.set(false);
    if (r.written) toast.success(T.figmaPick.done(name));
    else toast.error(r.reason ?? 'Not saved.');
  }
}
