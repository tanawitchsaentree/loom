import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLoaderCircle, lucidePenTool } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toast } from 'ngx-sonner';
import { T } from './content';

interface Made { ok: boolean; why?: string; dest?: string; key?: string; name?: string; node?: string; url?: string; starter?: string }
const bridge = (): { newFromFigma?: (url: string) => Promise<Made> } | undefined => (window as unknown as { loom?: { project?: { newFromFigma?: (url: string) => Promise<Made> } } }).loom?.project;

/** A room to open once the window has reloaded for a new project (LoomStore reads it). */
export const PENDING = 'loom:pending-ask';

/** What the build room is told. The stack is Loom's call (2026-12-11), so it is not asked. */
export function figmaBrief(m: Made): string {
  return [
    `Build a new prototype in this folder from the Figma file "${m.name}" (${m.url}, file key ${m.key}${m.node ? `, start at node ${m.node}` : ''}). The folder has only README.md, loom.project.json and .gitignore. Read the file through the Figma connection; never write to it.`,
    '1. Read the file: its pages, the top-level frames of the page to build, its components and its variables (colours, spacing, radius, type). Say in three lines what you found.',
    `2. Stack (decided, do not ask): if the file uses the Allianz NDBX library (component names like nx-, Aquila, NDBX), ${m.starter ? `copy Loom's prototype starter from ${m.starter} (without node_modules and .git) and follow its SETUP.md` : 'use Angular 22 with @allianz/ng-aquila'}. Otherwise use Angular 22 (standalone, signals, routing) with Tailwind CSS 4: npx -y @angular/cli@22 new app --directory . --routing --style=css --ssr=false --skip-git --defaults, then add Tailwind.`,
    '3. Tokens first: one tokens file from the Figma variables (CSS custom properties). Components use tokens only, never a raw colour, size or radius.',
    '4. One route per top-level frame, named after the frame, plus a start page that links to every screen. Shared parts (header, side menu, cards, buttons) become components used by every screen.',
    '5. Build each screen from get_design_context and get_screenshot of its frame. After each screen: run the app, take a screenshot of the route, compare it with the Figma screenshot, fix the biggest differences (at most two rounds), then git commit that screen.',
    '6. What the file does not show (clicks, empty states, errors, narrow screens): choose, build it, and write each choice as a "Chose:" line in ASSUMPTIONS.md.',
    '7. End with: which screens match the file, which still differ and how, and the command that starts it. Put the start command in loom.project.json ("start") so Loom can open Preview.',
  ].join('\n');
}

/** Project menu: paste a Figma link, get a new prototype built from it. */
@Component({
  selector: 'loom-new-figma',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({ lucidePenTool, lucideLoaderCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div loom-stack="inline">
      <label class="loom-fact-label" for="new-figma">{{ T.newFigma.label }}</label>
      <div loom-row="inline" nowrap>
        <label class="loom-field" grow><ng-icon name="lucidePenTool" size="15" class="loom-icon" />
          <input id="new-figma" grow class="min-w-0 bg-transparent text-sm outline-none" [placeholder]="T.newFigma.placeholder" [value]="url()" (input)="url.set($any($event.target).value)" (keydown.enter)="create()" data-new-figma />
        </label>
        <button hlmBtn size="sm" [disabled]="busy() || !url().trim()" (click)="create()">
          @if (busy()) { <ng-icon name="lucideLoaderCircle" size="14" class="animate-spin" /> }{{ T.newFigma.create }}
        </button>
      </div>
    </div>
  `,
})
export class NewFigma {
  protected readonly T = T;
  readonly done = output<void>();
  protected readonly url = signal('');
  protected readonly busy = signal(false);
  protected async create(): Promise<void> {
    const b = bridge();
    if (!b?.newFromFigma || this.busy()) return;
    this.busy.set(true);
    const m = await b.newFromFigma(this.url());
    this.busy.set(false);
    if (!m.ok) { toast.error(m.why ?? T.newFigma.failed); return; }
    toast.success(T.newFigma.made(m.name ?? '', m.dest ?? ''));
    this.url.set('');
    this.done.emit();
    // Loom has switched to the new folder; the window starts fresh for it and opens the room then.
    localStorage.setItem(PENDING, JSON.stringify({ key: `new-figma:${m.key}`, title: T.newFigma.room(m.name ?? ''), context: `New project from Figma: ${m.name} (${m.url})\nFolder: ${m.dest}`, send: figmaBrief(m) }));
    location.reload();
  }
}
