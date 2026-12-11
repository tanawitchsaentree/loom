import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// The real marks of the tools Loom talks to, so a mention or a button that goes there shows the
// logo, not just a word (his ask, 2026-12-01). Inline SVG: no network, no font, sharp at any size.
// Figma and GitHub are their official marks; Jira and Confluence the Atlassian product marks.
export type BrandName = 'figma' | 'github' | 'jira' | 'confluence';

/** Which tool a line of text is about, by its words. Null when it names none. */
export function brandIn(text: string | null | undefined): BrandName | null {
  const t = String(text ?? '');
  if (/\bfigma\b|use_figma|claims kit/i.test(t)) return 'figma';
  if (/\bgithub\b|\bgit push\b|\bgh (pr|issue)\b|pull request/i.test(t)) return 'github';
  if (/\bjira\b|\bBMPCC-\d+ in jira/i.test(t)) return 'jira';
  if (/\bconfluence\b/i.test(t)) return 'confluence';
  return null;
}

export const BRAND_LABEL: Record<BrandName, string> = { figma: 'Figma', github: 'GitHub', jira: 'Jira', confluence: 'Confluence' };

@Component({
  selector: 'loom-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0 items-center justify-center align-[-0.15em]', '[attr.role]': '"img"', '[attr.aria-label]': 'label()' },
  template: `
    @switch (name()) {
      @case ('figma') {
        <svg [attr.width]="size() * 0.67" [attr.height]="size()" viewBox="0 0 38 57" aria-hidden="true">
          <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0z" fill="#1ABCFE" />
          <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0z" fill="#0ACF83" />
          <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19z" fill="#FF7262" />
          <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5z" fill="#F24E1E" />
          <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5z" fill="#A259FF" />
        </svg>
      }
      @case ('github') {
        <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 16 16" aria-hidden="true" [attr.fill]="mono() ? 'currentColor' : 'var(--ink)'">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
        </svg>
      }
      @case ('jira') {
        <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" aria-hidden="true" [attr.fill]="mono() ? 'currentColor' : '#0052CC'">
          <path d="M11.571 11.513H0a5.218 5.218 0 0 0 5.232 5.215h2.13v2.057A5.215 5.215 0 0 0 12.575 24V12.518a1.005 1.005 0 0 0-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 0 0 5.215 5.214h2.129v2.058a5.218 5.218 0 0 0 5.215 5.214V6.758a1.001 1.001 0 0 0-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 0 0 5.215 5.215h2.129v2.057A5.215 5.215 0 0 0 24 12.483V1.005A1.001 1.001 0 0 0 23.013 0z" />
        </svg>
      }
      @case ('confluence') {
        <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" aria-hidden="true" [attr.fill]="mono() ? 'currentColor' : '#1868DB'">
          <path d="M.87 18.257c-.248.382-.53.875-.763 1.245a.764.764 0 0 0 .255 1.04l4.965 3.054a.764.764 0 0 0 1.058-.26c.199-.332.454-.763.733-1.221 1.967-3.247 3.945-2.853 7.508-1.146l4.957 2.337a.764.764 0 0 0 1.028-.382l2.364-5.346a.764.764 0 0 0-.382-1 599.851 599.851 0 0 1-4.965-2.361C10.911 10.97 5.224 11.185.87 18.257zM23.131 5.743c.249-.405.531-.875.764-1.25a.764.764 0 0 0-.256-1.034L18.675.404a.764.764 0 0 0-1.058.26c-.195.335-.451.763-.734 1.225-1.966 3.246-3.945 2.85-7.508 1.146L4.437.694a.764.764 0 0 0-1.027.382L1.046 6.422a.764.764 0 0 0 .382 1c1.039.49 3.105 1.467 4.965 2.361 6.698 3.246 12.392 3.029 16.738-4.04z" />
        </svg>
      }
    }
  `,
})
export class Brand {
  readonly name = input.required<BrandName>();
  readonly size = input(16);
  /** One colour (the text colour), for dark buttons where the brand colour would vanish. */
  readonly mono = input(false);
  protected readonly label = computed(() => BRAND_LABEL[this.name()]);
}
