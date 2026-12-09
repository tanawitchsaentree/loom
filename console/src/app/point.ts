// Point (docs/after-figma.md §3): the designer points at one thing on the real prototype and
// Loom says exactly what it is, so nobody has to describe it in words. The probe in the
// prototype reports the element; this file turns that into an identity: which component draws it,
// in which files, which NDBX piece it sits in, who owns it, and which tokens its styles use.
// Words live here for now (content.ts is held by another session); move them there later.
import { COMPONENTS, type ComponentFiles } from './component-map';
import { LAYERS, type Layer, type Owner, REGIONS, pageOwner } from './owners';

export interface PickedStyle { prop: string; value: string; tokens: string[] }
/** What the probe sends on a click while Point is on (electron/prototype-probe.cjs describe()). */
export interface Picked {
  href: string;
  tag: string;
  cls: string[];
  /** Custom-element tags from the element up to the page, nearest first. */
  tags: string[];
  region: string | null;
  text: string;
  box: { x: number; y: number; w: number; h: number };
  styles: PickedStyle[];
}
export interface PointHover { x: number; y: number; w: number; h: number; label: string }

export interface Identity {
  picked: Picked;
  /** The nearest component of the prototype that draws it, with its files. */
  component: { tag: string; files: ComponentFiles } | null;
  /** Prototype components around it, nearest first (after the one above). */
  within: string[];
  /** The NDBX piece it is part of, if any. */
  library: string | null;
  owner: Owner;
  layer: Layer;
  /** Styles with no token behind them: likely a raw value. */
  raw: PickedStyle[];
}

export const P = {
  toggle: 'Point',
  toggleHint: 'Click anything in the prototype to see what it is. Esc stops.',
  hint: 'Click anything in the prototype. The click does nothing there. Esc stops.',
  title: 'What you pointed at',
  drawnBy: 'Drawn by',
  files: 'Files',
  inside: 'Inside',
  library: 'NDBX piece',
  owner: 'Owner',
  styles: 'Styles, and tokens with the same value',
  noToken: 'no token',
  noComponent: 'No prototype component found around it. It may be plain page markup.',
  tell: 'Tell Claude about this',
  close: 'Close',
  rawNote: (n: number) => `${n} value${n === 1 ? '' : 's'} with no matching token`,
};

const tokenish = (s: PickedStyle) => s.prop.startsWith('padding') || s.prop === 'gap' || s.prop.endsWith('color') || s.prop === 'font-size' || s.prop === 'border-radius';

export function identify(picked: Picked, path: string): Identity {
  const own = picked.tags.filter((t) => COMPONENTS[t]);
  const first = own[0];
  const region = REGIONS.find((r) => r.id === picked.region);
  const owner = !region || region.owner === 'page' ? pageOwner(path) : region.owner;
  return {
    picked,
    component: first ? { tag: first, files: COMPONENTS[first] } : null,
    within: own.slice(1, 4),
    library: picked.tags.find((t) => t.startsWith('nx-')) ?? (picked.cls.some((c) => c.startsWith('nx-')) ? picked.cls.find((c) => c.startsWith('nx-'))! : null),
    owner,
    layer: LAYERS[owner.layer],
    raw: picked.styles.filter((s) => tokenish(s) && !s.tokens.length),
  };
}

/** The lines Claude gets, so it starts at the right file instead of searching. */
export function pointContext(id: Identity, where: string): string {
  const p = id.picked;
  const lines = [
    `The designer pointed at one element in the prototype at ${p.href || where}.`,
    `Element: <${p.tag}${p.cls.length ? ` class="${p.cls.join(' ')}"` : ''}>${p.text ? ` with text "${p.text}"` : ''}, ${Math.round(p.box.w)}x${Math.round(p.box.h)} px.`,
  ];
  if (id.component) {
    const f = id.component.files;
    lines.push(`Drawn by <${id.component.tag}> (${f.cls ?? 'class unknown'}): ${[f.html, f.scss, f.ts].filter(Boolean).join(', ')}.`);
  } else lines.push('No prototype component found around it (map from tools/component-map.mjs).');
  if (id.within.length) lines.push(`Inside: ${id.within.map((t) => `<${t}>`).join(' in ')}.`);
  if (id.library) lines.push(`It is part of the NDBX piece ${id.library} (L1, locked: use a variant or wrap it, never restyle its inside).`);
  lines.push(`Owner layer: ${id.layer.code} ${id.layer.name}. ${id.layer.can} Owner: ${id.owner.owner} (from: ${id.owner.source}).`);
  if (p.styles.length) {
    lines.push('Computed styles (token names whose value matches):');
    for (const s of p.styles) lines.push(`- ${s.prop}: ${s.value}${s.tokens.length ? ` = ${s.tokens.join(' or ')}` : ' (no token)'}`);
  }
  lines.push('A matching value does not prove the file uses that token: read the file before saying so.');
  return lines.join('\n');
}
