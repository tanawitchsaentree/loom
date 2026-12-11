import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Brand } from '../brand';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideCircleDashed, lucideOctagonX, lucideRotateCw } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { T } from '../content';
import { Box } from './box';
import { Understood } from './understood';

interface Check { id: string; ok: boolean; warn?: boolean; detail: string }

/** Check this machine for real (electron main process, loom:doctor). */
@Component({
  selector: 'loom-doctor',
  imports: [HlmButtonImports, NgIcon, Box, Brand, Understood],
  providers: [provideIcons({ lucideCircleCheck, lucideCircleDashed, lucideOctagonX, lucideRotateCw })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="w-full max-w-4xl space-y-6 px-8 pt-6 pb-10">
      <div class="flex items-end gap-3">
        <div class="flex-1">
          <h1 class="text-lg font-semibold">{{ T.doctor.title }}</h1>
          <p class="text-muted-foreground text-sm">{{ T.doctor.sub }}</p>
        </div>
        <button hlmBtn variant="outline" size="sm" [disabled]="running()" (click)="run()"><ng-icon name="lucideRotateCw" [class.animate-spin]="running()" />{{ T.doctor.again }}</button>
      </div>
      @if (checks().length && allGood()) { <p class="text-sm font-medium text-emerald-800">{{ T.doctor.allGood }}</p> }
      <loom-understood />
      <loom-box [title]="T.doctor.listTitle">
        <ol>
          @for (c of checks(); track c.id) {
            <li class="flex gap-3 border-b px-4 py-3 text-sm last:border-b-0">
              <ng-icon size="18" class="mt-0.5 shrink-0" aria-hidden="true"
                [name]="c.ok ? 'lucideCircleCheck' : c.warn ? 'lucideCircleDashed' : 'lucideOctagonX'"
                [class]="c.ok ? 'text-emerald-600' : c.warn ? 'text-muted-foreground' : 'text-destructive'" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">@if (c.id === 'token' || c.id === 'shared') { <loom-brand name="github" [size]="14" /> }<span class="font-medium">{{ T.doctor.names[c.id] }}</span>
                  <span class="text-muted-foreground ml-auto text-xs">{{ c.ok ? T.doctor.ok : c.warn ? T.doctor.warn : T.doctor.fail }}</span></div>
                <div class="text-muted-foreground text-xs break-all">{{ c.detail }}</div>
                @if (!c.ok && T.doctor.fix[c.id]) { <div class="pt-1 text-xs">{{ T.doctor.fix[c.id] }}</div> }
              </div>
            </li>
          }
        </ol>
      </loom-box>
      <p class="text-muted-foreground text-xs">{{ T.doctor.note }}</p>
    </div>
  `,
})
export class Doctor {
  protected readonly T = T;
  protected readonly checks = signal<Check[]>([]);
  protected readonly running = signal(false);
  protected allGood = () => this.checks().every((c) => c.ok || c.warn);
  constructor() { void this.run(); }
  async run(): Promise<void> {
    const bridge = (window as unknown as { loom?: { doctor?: () => Promise<Check[]> } }).loom;
    if (!bridge?.doctor) return;
    this.running.set(true);
    try { this.checks.set(await bridge.doctor()); } finally { this.running.set(false); }
  }
}
