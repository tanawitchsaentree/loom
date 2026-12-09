// A ticket's user flow as a graph: steps, decisions with labelled ways out, starts and ends, and
// flows inside flows. Source: a ```mermaid flowchart block in docs/ux/<key>.md (a standard the team,
// Claude, GitHub and Confluence all read). Loom draws it itself (flow-canvas): it never runs mermaid.
//
// Subset read:
//   flowchart LR | TD
//   subgraph A [Reassign my own claim (Claim Overview)]   ... end      a flow inside the big picture
//   id[Step]   id([Start or end])   id{Decision?}   id((Point))      shapes
//   a --> b    a -->|label| b    a -- label --> b    a -.-> b (optional)   a --> b --> c   ways
//   an edge to a subgraph id goes to that flow's first step
//   %% comment
// AC-01 in a node's text links that node to the case in Preview.
// Without a mermaid block, the Journey steps become one straight line per flow, said so on screen.
import type { Flow } from './flows';

export type Shape = 'step' | 'terminal' | 'decision' | 'point';
export interface GNode { id: string; text: string; shape: Shape; group: string | null; acs: string[]; change?: 'new' | 'changed' | 'rule' | 'state' | 'visual' | 'same' | 'removed'; assumed?: boolean; role?: string }
export interface GEdge { from: string; to: string; label: string; dotted: boolean }
export interface GGroup { id: string; title: string; where: string | null }
export interface Graph { dir: 'LR' | 'TD'; nodes: GNode[]; edges: GEdge[]; groups: GGroup[]; source: 'mermaid' | 'journey' }

const unq = (s: string) => s.trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1').replace(/<br\s*\/?>/gi, ' ').trim();
const SHAPES: [RegExp, Shape][] = [
  [/^\(\[(.*)\]\)$/, 'terminal'],
  [/^\(\((.*)\)\)$/, 'point'],
  [/^\{\{?(.*?)\}?\}$/, 'decision'],
  [/^\[(.*)\]$/, 'step'],
  [/^\((.*)\)$/, 'step'],
  [/^\[\/(.*)\/\]$/, 'step'],
];

/** The first ```mermaid block that is a flowchart, or null. */
export function mermaidBlock(md: string | null | undefined): string | null {
  const m = /```mermaid\s*\n([\s\S]*?)```/g;
  for (const hit of (md ?? '').matchAll(m)) if (/^\s*(flowchart|graph)\b/m.test(hit[1])) return hit[1];
  return null;
}

export function parseMermaid(src: string): Graph {
  const g: Graph = { dir: 'LR', nodes: [], edges: [], groups: [], source: 'mermaid' };
  const byId = new Map<string, GNode>();
  const stack: string[] = [];
  const node = (raw: string): string | null => {
    const m = /^([A-Za-z_][\w-]*)\s*(.*)$/.exec(raw.trim());
    if (!m) return null;
    const [, id, rest] = m;
    let shape: Shape | null = null;
    let text = '';
    for (const [re, s] of SHAPES) {
      const hit = re.exec(rest.trim().replace(/:::\w+$/, ''));
      if (hit) { shape = s; text = unq(hit[1]); break; }
    }
    const group = stack.at(-1) ?? null;
    const have = byId.get(id);
    if (have) {
      if (shape) { have.shape = shape; have.text = text; have.acs = text.match(/AC-\d+/g) ?? []; }
      if (!have.group && group && shape) have.group = group;
    } else if (!g.groups.some((x) => x.id === id)) {
      const n: GNode = { id, text: text || id, shape: shape ?? 'step', group, acs: text.match(/AC-\d+/g) ?? [] };
      byId.set(id, n);
      g.nodes.push(n);
    }
    return id;
  };
  for (const raw of src.split('\n')) {
    const line = raw.replace(/%%.*$/, '').trim();
    if (!line) continue;
    const head = /^(?:flowchart|graph)\s+(LR|RL|TD|TB|BT)?/i.exec(line);
    if (head) { g.dir = /TD|TB|BT/i.test(head[1] ?? '') ? 'TD' : 'LR'; continue; }
    const sg = /^subgraph\s+([A-Za-z_][\w-]*)?\s*(?:\[(.*)\]|"(.*)")?\s*$/.exec(line);
    if (sg) {
      const id = sg[1] ?? `G${g.groups.length + 1}`;
      const full = unq(sg[2] ?? sg[3] ?? id);
      const where = /\(([^)]+)\)\s*$/.exec(full);
      g.groups.push({ id, title: where ? full.slice(0, where.index).trim() : full, where: where?.[1] ?? null });
      stack.push(id);
      continue;
    }
    if (/^end$/.test(line)) { stack.pop(); continue; }
    if (/^(style|classDef|class|click|linkStyle|direction)\b/.test(line)) continue;
    // A chain of ways: a -->|x| b -- y --> c -.-> d
    const parts = line.split(/\s*(-\.->|-->|---|==>|--\s+[^>]*?\s+-->|-\.\s+[^>]*?\s+\.->)\s*/);
    if (parts.length >= 3) {
      let prev = node(parts[0]);
      for (let i = 1; i < parts.length; i += 2) {
        const arrow = parts[i];
        let target = parts[i + 1] ?? '';
        let label = (/^--\s+(.*?)\s+-->$/.exec(arrow)?.[1] ?? /^-\.\s+(.*?)\s+\.->$/.exec(arrow)?.[1] ?? '').trim();
        const pipe = /^\|([^|]*)\|\s*(.*)$/.exec(target);
        if (pipe) { label = pipe[1].trim(); target = pipe[2]; }
        const next = node(target);
        if (prev && next) g.edges.push({ from: prev, to: next, label: unq(label), dotted: arrow.includes('.') });
        prev = next;
      }
      continue;
    }
    node(line);
  }
  // A way to a flow named before its subgraph made a plain node with that id: it is the flow, not a step.
  const groupIds = new Set(g.groups.map((x) => x.id));
  g.nodes = g.nodes.filter((n) => !groupIds.has(n.id));
  return g;
}

/** No mermaid block: each Journey flow is a straight line of its steps, one group per flow. */
export function fromJourney(flows: Flow[]): Graph {
  const g: Graph = { dir: 'LR', nodes: [], edges: [], groups: [], source: 'journey' };
  for (const f of flows) {
    const gid = f.letter;
    g.groups.push({ id: gid, title: f.title, where: f.where });
    f.steps.forEach((s, i) => {
      const id = `${gid}_${s.n}`;
      g.nodes.push({ id, text: s.text, shape: i === 0 || i === f.steps.length - 1 ? 'terminal' : 'step', group: gid, acs: [...new Set((`${s.text} ${s.sees ?? ''}`).match(/AC-\d+/g) ?? [])] });
      if (i) g.edges.push({ from: `${gid}_${f.steps[i - 1].n}`, to: id, label: '', dotted: false });
    });
  }
  return g;
}

// ---- Views: the big picture (each flow folded into one box) and one flow opened.

export interface View { nodes: GNode[]; edges: GEdge[]; folded: Set<string> }

/** Where a way into a flow lands: its first step (no way in from inside the flow). */
function entryOf(g: Graph, gid: string): string | null {
  const inside = g.nodes.filter((n) => n.group === gid).map((n) => n.id);
  const set = new Set(inside);
  return inside.find((id) => !g.edges.some((e) => e.to === id && set.has(e.from))) ?? inside[0] ?? null;
}

export function bigPicture(g: Graph): View {
  const folded = new Set(g.groups.map((x) => x.id));
  const top = g.nodes.filter((n) => !n.group);
  const groupNodes: GNode[] = g.groups.map((x) => ({ id: x.id, text: x.title, shape: 'step', group: null, acs: [] }));
  const lift = (id: string) => g.nodes.find((n) => n.id === id)?.group ?? id;
  const seen = new Set<string>();
  const edges: GEdge[] = [];
  for (const e of g.edges) {
    const from = lift(e.from);
    const to = lift(e.to);
    if (from === to) continue;
    const k = `${from}>${to}>${e.label}`;
    if (seen.has(k)) continue;
    seen.add(k);
    edges.push({ ...e, from, to });
  }
  return { nodes: [...top, ...groupNodes], edges, folded };
}

export function openFlow(g: Graph, gid: string): View {
  const nodes = g.nodes.filter((n) => n.group === gid);
  const ids = new Set(nodes.map((n) => n.id));
  const entry = entryOf(g, gid);
  const edges = g.edges
    .map((e) => (e.to === gid && entry ? { ...e, to: entry } : e))
    .filter((e) => ids.has(e.from) && ids.has(e.to));
  return { nodes, edges, folded: new Set() };
}

// ---- How many ways through: every way from a start to an end, a retry loop counted once.

export function waysThrough(view: View, inner?: (gid: string) => number): number {
  const out = new Map<string, GEdge[]>();
  for (const e of view.edges) out.set(e.from, [...(out.get(e.from) ?? []), e]);
  const hasIn = new Set(view.edges.map((e) => e.to));
  // A flow whose first step is also reached by a loop back has no step without a way in: start at the first.
  const starts = view.nodes.filter((n) => !hasIn.has(n.id));
  if (!starts.length && view.nodes.length) starts.push(view.nodes[0]);
  const walk = (id: string, path: Set<string>): number => {
    if (path.has(id)) return 0; // a loop back (Try again, Back): not a new way
    const own = view.folded.has(id) && inner ? Math.max(1, inner(id)) : 1;
    const all = out.get(id) ?? [];
    if (!all.length) return own; // an end
    path.add(id);
    let n = 0;
    for (const e of all) n += walk(e.to, path);
    path.delete(id);
    return own * n; // only loops left from here: no new way
  };
  let total = 0;
  for (const s of starts) total += walk(s.id, new Set());
  return total || (view.nodes.length ? 1 : 0);
}

// ---- Layout: layers left to right (or top down), loops drawn as arcs, order by neighbours.

export interface Placed { id: string; x: number; y: number; w: number; h: number }
export interface Layout { nodes: Map<string, Placed>; back: Set<string>; width: number; height: number }

export function size(n: GNode, folded: boolean): { w: number; h: number } {
  if (n.shape === 'decision') return { w: 200, h: 128 };
  if (n.shape === 'point') return { w: 28, h: 28 };
  const w = folded ? 240 : 220;
  const lines = Math.max(1, Math.ceil(n.text.length / 26));
  return { w, h: Math.max(folded ? 96 : 64, 28 + lines * 20 + (folded ? 28 : 0)) };
}

export function layout(view: View, dir: 'LR' | 'TD'): Layout {
  const ids = view.nodes.map((n) => n.id);
  const out = new Map<string, string[]>(ids.map((i) => [i, []]));
  // Loops: an edge that goes back to a node on the current path is drawn as an arc, not a layer.
  const back = new Set<string>();
  const state = new Map<string, 0 | 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const e of view.edges.filter((x) => x.from === id)) {
      const s = state.get(e.to) ?? 0;
      if (s === 1) back.add(`${e.from}>${e.to}`);
      else if (s === 0) visit(e.to);
    }
    state.set(id, 2);
  };
  const hasIn = new Set(view.edges.map((e) => e.to));
  for (const id of ids.filter((i) => !hasIn.has(i))) if (!state.get(id)) visit(id);
  for (const id of ids) if (!state.get(id)) visit(id);
  const fwd = view.edges.filter((e) => !back.has(`${e.from}>${e.to}`));
  for (const e of fwd) out.get(e.from)?.push(e.to);
  // Layer = longest way from a start.
  const layer = new Map<string, number>(ids.map((i) => [i, 0]));
  for (let pass = 0; pass < ids.length; pass++) {
    let moved = false;
    for (const e of fwd) {
      const l = (layer.get(e.from) ?? 0) + 1;
      if (l > (layer.get(e.to) ?? 0)) { layer.set(e.to, l); moved = true; }
    }
    if (!moved) break;
  }
  const layers: string[][] = [];
  for (const id of ids) (layers[layer.get(id)!] ??= []).push(id);
  // Order inside a layer by where the neighbours sit (a few sweeps both ways).
  const pos = new Map<string, number>();
  layers.forEach((l) => l.forEach((id, i) => pos.set(id, i)));
  const preds = (id: string) => fwd.filter((e) => e.to === id).map((e) => e.from);
  const succs = (id: string) => fwd.filter((e) => e.from === id).map((e) => e.to);
  const avg = (xs: string[], fallback: number) => (xs.length ? xs.reduce((s, x) => s + pos.get(x)!, 0) / xs.length : fallback);
  for (let sweep = 0; sweep < 6; sweep++) {
    const order = sweep % 2 ? [...layers].reverse() : layers;
    for (const l of order) {
      l.sort((a, b) => avg(sweep % 2 ? succs(a) : preds(a), pos.get(a)!) - avg(sweep % 2 ? succs(b) : preds(b), pos.get(b)!));
      l.forEach((id, i) => pos.set(id, i));
    }
  }
  const byId = new Map(view.nodes.map((n) => [n.id, n]));
  const GAP_L = 120; // between layers: room for curves and their labels
  const GAP_N = 56;  // between nodes of one layer
  const placed = new Map<string, Placed>();
  const sizes = new Map(ids.map((id) => [id, size(byId.get(id)!, view.folded.has(id))]));
  const across = (id: string) => (dir === 'LR' ? sizes.get(id)!.h : sizes.get(id)!.w);
  const along = (id: string) => (dir === 'LR' ? sizes.get(id)!.w : sizes.get(id)!.h);
  const spans = layers.map((l) => l.reduce((s, id) => s + across(id), 0) + GAP_N * Math.max(0, l.length - 1));
  const tall = Math.max(0, ...spans);
  let cursor = 0;
  layers.forEach((l, li) => {
    const deep = Math.max(...l.map(along));
    let c = (tall - spans[li]) / 2;
    for (const id of l) {
      const s = sizes.get(id)!;
      const mainAxis = cursor + (deep - along(id)) / 2;
      placed.set(id, dir === 'LR' ? { id, x: mainAxis, y: c, w: s.w, h: s.h } : { id, x: c, y: mainAxis, w: s.w, h: s.h });
      c += across(id) + GAP_N;
    }
    cursor += deep + GAP_L;
  });
  // A long straight line (one box per layer, no ways out) reads badly at fit zoom: fold it into rows
  // of four, left to right, the way people lay a long flow out on a board.
  if (dir === 'LR' && layers.length > 5 && layers.every((l) => l.length === 1)) {
    const PER = 4;
    let rowY = 0;
    for (let r = 0; r * PER < layers.length; r++) {
      const row = layers.slice(r * PER, r * PER + PER).map((l) => l[0]);
      const rowH = Math.max(...row.map((id) => sizes.get(id)!.h));
      let x = 0;
      for (const id of row) {
        const s = sizes.get(id)!;
        placed.set(id, { id, x, y: rowY + (rowH - s.h) / 2, w: s.w, h: s.h });
        x += s.w + GAP_L;
      }
      rowY += rowH + 110;
    }
  }
  let width = 0;
  let height = 0;
  for (const p of placed.values()) { width = Math.max(width, p.x + p.w); height = Math.max(height, p.y + p.h); }
  return { nodes: placed, back, width, height };
}

/** A smooth curve between two boxes, its label point, and whether it is a loop back. */
/** floor: for a loop, the far edge of every box between its two ends, so the arc passes under (LR) or beside (TD) all of them. */
export function curve(a: Placed, b: Placed, dir: 'LR' | 'TD', loop: boolean, lane = 0, floor = 0): { d: string; lx: number; ly: number } {
  if (dir === 'LR') {
    if (loop) {
      // Back to an earlier step: leave from the bottom, swing under, come in from the bottom.
      const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y + b.h;
      // Under every box between the two ends, one lane per loop so arcs never lie on each other.
      const dip = Math.max(y1, y2, floor) + 40 + lane * 30;
      // Control points set so the lowest point of the curve is exactly at dip.
      const c = (8 * dip - y1 - y2) / 6;
      return bez(x1, y1, x1, c, x2, c, x2, y2);
    }
    if (b.x + b.w / 2 < a.x && b.y > a.y + a.h) {
      // The next row of a folded line: down from the end of one row to the start of the next.
      const sx = a.x + a.w / 2, sy = a.y + a.h, ex = b.x + b.w / 2, ey = b.y;
      return bez(sx, sy, sx, sy + 60, ex, ey - 60, ex, ey);
    }
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2;
    const k = Math.max(48, (x2 - x1) / 2);
    return bez(x1, y1, x1 + k, y1, x2 - k, y2, x2, y2);
  }
  if (loop) {
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x + b.w, y2 = b.y + b.h / 2;
    const out = Math.max(x1, x2, floor) + 40 + lane * 30;
    const c = (8 * out - x1 - x2) / 6;
    return bez(x1, y1, c, y1, c, y2, x2, y2);
  }
  const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y;
  const k = Math.max(40, (y2 - y1) / 2);
  return bez(x1, y1, x1, y1 + k, x2, y2 - k, x2, y2);
}

/** A cubic curve and its label point: the curve's own middle, so a label always sits on its line. */
function bez(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
  return { d: `M ${x0} ${y0} C ${x1} ${y1}, ${x2} ${y2}, ${x3} ${y3}`, lx: (x0 + 3 * x1 + 3 * x2 + x3) / 8, ly: (y0 + 3 * y1 + 3 * y2 + y3) / 8 };
}
