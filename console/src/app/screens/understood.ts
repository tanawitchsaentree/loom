import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toast } from 'ngx-sonner';
import { T } from '../content';
import { ProjectService } from '../project';
import { Box } from './box';

/**
 * What Loom worked out about the open project by itself (electron/project-detect.cjs): framework, design
 * system, start command, pages, ticket key, Figma links, shared link, checks. Shown on Machine so the
 * designer can see why the menu looks the way it does, and save it as loom.project.json to share.
 */
@Component({
  selector: 'loom-understood',
  imports: [HlmButtonImports, Box],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (svc.project().detected; as d) {
      <loom-box [title]="T.understood.title">
        <div loom-pad="card" loom-stack="item">
          <ul loom-stack="inline" class="text-sm">
            @for (e of d.evidence; track e) { <li>{{ e }}</li> }
          </ul>
          <p class="text-muted-foreground text-xs">{{ svc.project().found ? T.understood.fromFile : T.understood.fromRepo }} {{ T.understood.took(d.ms) }}</p>
          @if (!d.loomChecks) { <p class="text-muted-foreground text-xs">{{ T.understood.addChecksWhat }}</p> }
          <div loom-row="item">
            @if (!svc.project().found) { <button hlmBtn size="sm" [disabled]="saving()" (click)="save()">{{ T.understood.save }}</button> }
            @if (!d.loomChecks) { <button hlmBtn size="sm" variant="outline" [disabled]="saving()" (click)="addChecks()">{{ T.understood.addChecks }}</button> }
          </div>
        </div>
      </loom-box>
    }
  `,
})
export class Understood {
  protected readonly T = T;
  protected readonly svc = inject(ProjectService);
  protected readonly saving = signal(false);
  protected async addChecks(): Promise<void> {
    this.saving.set(true);
    const r = await this.svc.installChecks();
    this.saving.set(false);
    if (r.ok) toast.success(T.understood.added, { description: r.done.join(' ') });
    else toast.error(r.done.join(' '));
  }
  protected async save(): Promise<void> {
    this.saving.set(true);
    const r = await this.svc.saveDetected();
    this.saving.set(false);
    if (r.written) toast.success(T.understood.saved);
    else toast.error(r.reason ?? 'Not saved.');
  }
}
