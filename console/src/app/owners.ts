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
    id: 'library', code: 'L1', name: 'NDBX library', can: 'Locked. Use a variant, wrap it in the kit, or ask the NDBX team.',
    box: 'border-violet-600 border-dotted', chip: 'bg-violet-700 text-white', locked: true,
  },
  shell: {
    id: 'shell', code: 'L3', name: 'CHAMP shell (copy)', can: 'Locked. The real one belongs to the CHAMP team. Make a proposal and a request.',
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

/** Which team owns the page in the middle, from its route. */
const OURS: Owner = { layer: 'ours', owner: 'Commercial Claims (claims-management)', source: 'navigation.json of the claims-management MFEs' };
const PAGES: [RegExp, Owner][] = [
  [/^claims\/[^/]+\/(overview|sections|loss-information|loss-overview|entities|loss-events|summary|heads-up)/, OURS],
  [/^claims\/?$/, { ...OURS, source: 'Claims Portfolio Widget MFE in claims-management' }],
  [/^fnol\/(loss-information|entities-damages|summary)/, { ...OURS, source: 'Loss Information, Entities & Damages and Summary MFEs in claims-management, inside the FNOL frame' }],
  [/^claims\/[^/]+\/policy/, { layer: 'other', owner: 'Policy team', source: 'Only a page object in claims-management testing/, no source there' }],
  [/^(claims\/[^/]+\/parties|fnol\/parties)/, { layer: 'other', owner: 'Involved party team (involved-party-management)', source: 'Enterprise repo involved-party-management' }],
  [/^(claims\/[^/]+\/financial|fnol\/reserves)/, { layer: 'other', owner: 'Finance teams (claims-booking, finance-service)', source: 'Enterprise repos claims-booking and finance-service; Reserves has page objects only' }],
  [/^dashboard/, { layer: 'shell', owner: 'CHAMP team (claims-champ-fe)', source: 'The CHAMP shell owns the dashboard' }],
  [/^fnol/, {
    layer: 'unknown', owner: 'Not confirmed', source: 'FNOL frame is fnol-shell; this step is not in the claims-management MFE list',
    note: 'Confirm with the FNOL team which repo owns this step.',
  }],
];


export function pageOwner(path: string): Owner {
  const route = path.replace(/^\/?(claim-management-prototype\/)?/, '').replace(/^\//, '');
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

export const REGIONS: Region[] = [
  {
    id: 'dev-banner', name: 'DEV banner', selector: '.dev-banner-row',
    owner: { layer: 'tools', owner: 'Prototype (this repo)', source: 'features/claims/dev-banner' },
  },
  {
    id: 'case-guide', name: 'Case guide', selector: 'app-arrival-panel .ap-card',
    owner: { layer: 'tools', owner: 'Prototype (this repo)', source: 'Ticket runner arrival panel, opened by ?pt= and ?ac=' },
  },
  {
    id: 'header', name: 'Header', selector: 'app-navbar',
    owner: {
      layer: 'shell', owner: 'CHAMP team (claims-champ-fe)', source: 'CHAMP portal frame: nx-header with logo, title and action icons',
      note: 'The prototype draws its own copy. Changing it here does not change the real header.',
    },
  },
  {
    id: 'right-panel', name: 'Right side panel', selector: 'app-claim-right-strip',
    owner: {
      layer: 'shell', owner: 'CHAMP team (claims-champ-fe)', source: 'CHAMP portal frame: right side panel (tasks, notes, files, activity, AI summary)',
      note: 'The prototype draws its own copy.',
    },
  },
  {
    id: 'left-menu', name: 'Left menu', selector: 'app-sidebar',
    owner: {
      layer: 'unknown', owner: 'Not confirmed', source: 'The CHAMP portal frame has no left menu; where Commercial shows its menu is not known yet [L-2]',
      note: 'Each item comes from an MFE navigation.json, but who draws the menu is open.',
    },
  },
  {
    id: 'page-part', name: 'Part of this page', selector: 'main.main-content > * > *',
    owner: 'page', max: 30,
  },
  {
    id: 'library', name: 'NDBX piece', library: true, max: 80,
    selector: 'main :is(.nx-button, nx-formfield, nx-radio-group, nx-checkbox, nx-switcher, nx-link, nx-datefield, nx-tab-group, nx-badge, table[nxTable])',
    owner: { layer: 'library', owner: 'NDBX team (Allianz)', source: 'ng-aquila components, tag nx-*' },
  },
];
