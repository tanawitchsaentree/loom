// Who owns each part of a prototype screen (docs/designer-jobs.md section 1).
// Every entry says where the knowledge comes from. When it is not known, the layer is 'unknown':
// never guess that something is ours. First draft 2026-11-26, to be confirmed by the team and
// moved to .loom/owners.yaml in the project repo.

export type LayerId = 'library' | 'kit' | 'shell' | 'other' | 'ours' | 'tools' | 'unknown';

export interface Layer {
  id: LayerId;
  code: string;
  name: string;
  /** What a designer may do here, in one line. */
  can: string;
  /** Tailwind classes for the box and its chip. Colour is never the only cue: the chip has words. */
  box: string;
  chip: string;
  locked: boolean;
}

export const LAYERS: Record<LayerId, Layer> = {
  ours: {
    id: 'ours', code: 'L5', name: 'Our MFE', can: 'You can change this (claim it first).',
    box: 'border-emerald-600 bg-emerald-500/5', chip: 'bg-emerald-700 text-white', locked: false,
  },
  kit: {
    id: 'kit', code: 'L2', name: 'Team kit', can: 'Change needs the kit owner to agree, it shows in every screen that uses it.',
    box: 'border-sky-600 bg-sky-500/5', chip: 'bg-sky-700 text-white', locked: false,
  },
  library: {
    id: 'library', code: 'L1', name: 'Design system library', can: 'Locked. Use a variant, wrap it in the kit, or ask the team that owns the library.',
    box: 'border-violet-600 border-dotted', chip: 'bg-violet-700 text-white', locked: true,
  },
  shell: {
    id: 'shell', code: 'L3', name: 'Shared shell (copy)', can: 'Locked. The real one belongs to the team that owns the shell. Make a proposal and a request.',
    box: 'border-rose-600 bg-rose-500/5', chip: 'bg-rose-700 text-white', locked: true,
  },
  other: {
    id: 'other', code: 'L4', name: 'Other team (copy)', can: 'Locked. The real page belongs to another team. Make a proposal and a request.',
    box: 'border-orange-600 bg-orange-500/5', chip: 'bg-orange-700 text-white', locked: true,
  },
  tools: {
    id: 'tools', code: 'L6', name: 'Prototype tools', can: 'Not part of the product. Users never see it.',
    box: 'border-slate-500 bg-slate-500/5', chip: 'bg-slate-600 text-white', locked: false,
  },
  unknown: {
    id: 'unknown', code: '?', name: 'Owner not known', can: 'Nobody has confirmed who owns this yet. Ask before changing it.',
    box: 'border-zinc-500 border-dashed', chip: 'bg-zinc-600 text-white', locked: false,
  },
};

export interface Owner {
  layer: LayerId;
  owner: string;
  source: string;
  note?: string;
}

/** Which team owns the page in the middle, from its route: the project's owners.pages (set by ProjectService). */
let PAGES: [RegExp, Owner][] = [];
let BASE = ''; // the shared link's path, e.g. claim-management-prototype/

export function pageOwner(path: string): Owner {
  const route = path.replace(/^\//, '').replace(BASE ? new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) : /^$/, '').replace(/^\//, '');
  const hit = PAGES.find(([re]) => re.test(route));
  return hit ? hit[1] : { layer: 'unknown', owner: 'Not confirmed', source: 'No ownership found for this page yet' };
}

export interface Region {
  id: string;
  name: string;
  selector: string;
  /** Fixed owner, or 'page' to take the owner of the page in the middle. */
  owner: Owner | 'page';
  /** Only shown when the designer asks for library pieces too. */
  library?: boolean;
  max?: number;
}

/** The parts of the screen and who owns each: the project's owners.regions (set by ProjectService). */
export let REGIONS: Region[] = [];

/** The project's ownership, from loom.project.json / loom.project.local.json "owners". */
export interface OwnersConfig { pages?: ({ match: string } & Owner)[]; regions?: Region[]; /** The project's own names for the layers (e.g. which library, whose shell). */ layers?: Partial<Record<LayerId, { name?: string; can?: string }>> }
export function setOwners(cfg: OwnersConfig | undefined, sharedLink = ''): void {
  PAGES = (cfg?.pages ?? []).flatMap((p) => { try { const { match, ...o } = p; return [[new RegExp(match), o as Owner] as [RegExp, Owner]]; } catch { return []; } });
  REGIONS = (cfg?.regions ?? []).filter((r) => r?.id && r?.selector);
  for (const [id, v] of Object.entries(cfg?.layers ?? {})) if (LAYERS[id as LayerId] && v) Object.assign(LAYERS[id as LayerId], v.name ? { name: v.name } : {}, v.can ? { can: v.can } : {});
  try { BASE = new URL(sharedLink).pathname.replace(/^\//, '').replace(/\/?$/, '/'); if (BASE === '/') BASE = ''; } catch { BASE = ''; }
}
