import { LAYERS, type Layer, type Owner, pageOwner } from './owners';
import type { TicketView } from './workspace';

// The prototype's screens, built from the routes every ticket's cases open (shared by Screens and Find).

export interface ScreenView {
  id: string;
  name: string;
  pattern: string;
  owner: Owner;
  layer: Layer;
  cases: number;
  tickets: { key: string; title: string; cases: number; firstAc: string }[];
  lastChange: string | null;
}

export const ID = /CLM-\d{4}-\d{3}|SK-\d{4}-\d{3}|[A-Z]{2,}-\d{4}-\d+/;
const title = (pattern: string) => {
  const parts = pattern.split('/').filter((p) => p && p !== '{claim}');
  if (pattern === '/claims') return 'Claims list';
  const claim = parts.length > 1 && parts[0] === 'claims';
  const words = (claim ? ['claim', ...parts.slice(1)] : parts).join(' ').replace(/-/g, ' ');
  const t = words.replace(/\bfnol\b/i, 'FNOL').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : pattern;
};

export function buildScreens(tickets: TicketView[]): ScreenView[] {
  const map = new Map<string, ScreenView>();
  for (const t of tickets) {
    for (const ac of t.acs) {
      const route = (ac.route || '').split('?')[0];
      if (!route) continue;
      const pattern = route.replace(new RegExp(ID.source, 'g'), '{claim}');
      const id = pattern.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
      let s = map.get(id);
      if (!s) {
        const owner = pageOwner(route);
        s = { id, name: title(pattern), pattern, owner, layer: LAYERS[owner.layer], cases: 0, tickets: [], lastChange: null };
        map.set(id, s);
      }
      s.cases++;
      const row = s.tickets.find((x) => x.key === t.key);
      if (row) row.cases++;
      else s.tickets.push({ key: t.key, title: t.title, cases: 1, firstAc: ac.id });
      if ((t.lastChange ?? '') > (s.lastChange ?? '')) s.lastChange = t.lastChange;
    }
  }
  return [...map.values()].sort((a, b) => b.cases - a.cases);
}
