import { Injectable, signal } from '@angular/core';
import type { Route } from './models';

const PAGES: Route['page'][] = ['today', 'tickets', 'screens', 'preview', 'compare', 'figma', 'learn', 'cost', 'doctor', 'sync', 'workspace'];

/** Hash routes (#/map/claim-overview) so the app also works when Electron loads it from a file. */
@Injectable({ providedIn: 'root' })
export class RouteService {
  readonly route = signal<Route>(this.read());

  constructor() {
    window.addEventListener('hashchange', () => this.route.set(this.read()));
    // Links like href="#/map" resolve against <base href="./">, which in the desktop app is the
    // folder, not index.html, so a plain click would leave the app. Keep every # link in place.
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!a) return;
      e.preventDefault();
      this.go(a.getAttribute('href') ?? '#/today');
    });
  }

  private read(): Route {
    const [raw = 'today', id] = window.location.hash.replace(/^#\/?/, '').split('/');
    // Old addresses lead to the pages that replaced them.
    const moved: Record<string, Route['page']> = { map: 'screens', work: 'screens', versions: 'tickets', review: 'compare' };
    const page = (moved[raw] ?? raw) as Route['page'];
    if (moved[raw]) return { page, id: undefined };
    return { page: PAGES.includes(page) ? page : 'today', id: id || undefined };
  }

  go(path: string): void {
    window.location.hash = path;
  }
}
