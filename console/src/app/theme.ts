import { Injectable, effect, signal } from '@angular/core';

/** Light, dark, or whatever the Mac uses. Dark mode is tokens only (styles.css :root.dark), so this just sets the class. */
export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'loom:theme';
const bridge = (): { setTheme?(mode: ThemeMode): void } | undefined => (window as unknown as { loom?: { setTheme?(mode: ThemeMode): void } }).loom;

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly mode = signal<ThemeMode>((localStorage.getItem(KEY) as ThemeMode) || 'system');
  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');
  readonly systemDark = signal(this.media.matches);
  /** What is on screen now. */
  readonly dark = signal(false);

  constructor() {
    this.media.addEventListener('change', (e) => this.systemDark.set(e.matches));
    effect(() => {
      const m = this.mode();
      const dark = m === 'dark' || (m === 'system' && this.systemDark());
      this.dark.set(dark);
      document.documentElement.classList.toggle('dark', dark);
      localStorage.setItem(KEY, m);
      bridge()?.setTheme?.(m); // the window frame follows too
    });
  }
  /** One press: light <-> dark (leaving "system" the first time it is pressed). */
  toggle(): void { this.mode.set(this.dark() ? 'light' : 'dark'); }
}
