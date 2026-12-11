import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideExpand, lucideMaximize2, lucideMinimize2, lucideMinus, lucidePlay, lucidePlus, lucideRotateCcw, lucideScan } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { type GEdge, type GNode, type Graph, type Placed, type View, bigPicture, curve, layout, openFlow, waysThrough } from '../flowgraph';

interface DrawnNode extends Placed { node: GNode; folded: boolean; steps: number; ways: number; where: string | null }
interface DrawnEdge { key: string; d: string; lx: number; ly: number; label: string; loop: boolean; dotted: boolean; from: string; to: string }

/**
 * A ticket's user flow as a board, like FigJam: the big picture first (each flow folded into one
 * box, decisions with labelled ways out), click a flow to open it. Pan by dragging the board, zoom
 * with the buttons or pinch / Ctrl + wheel, drag any box to move it (kept on this machine).
 * Loops back (Try again, Back) are arcs under the line and never count as a new way through.
 */
@Component({
  selector: 'loom-flow-canvas',
  imports: [HlmButtonImports, NgIcon],
  providers: [provideIcons({ lucideChevronRight, lucideExpand, lucideMaximize2, lucideMinimize2, lucideMinus, lucidePlay, lucidePlus, lucideRotateCcw, lucideScan })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './flow-canvas.html',
})
export class FlowCanvas {
  readonly graph = input.required<Graph>();
  protected readonly hasAssumed = computed(() => this.graph().nodes.some((n) => n.assumed));
  protected changeWord(c: string): string { return ({ new: 'New', changed: 'Changed', rule: 'Rule', state: 'State', visual: 'Visual', removed: 'Removed' } as Record<string, string>)[c] ?? c; }
  readonly ticket = input.required<string>();
  /** A case in a box was pressed: open it in Preview. */
  readonly tryAc = output<string>();

  protected readonly focus = signal<string | null>(null);
  protected readonly full = signal(false);
  protected readonly k = signal(1);
  protected readonly tx = signal(40);
  protected readonly ty = signal(40);
  protected readonly hover = signal<string | null>(null);
  /** The list of flows on the left; folds to a small button so the board can use the space. */
  protected readonly listOpen = signal(true);
  private readonly root = viewChild<ElementRef<HTMLElement>>('root');
  private readonly moved = signal<Record<string, { dx: number; dy: number }>>({});
  private readonly board = viewChild<ElementRef<HTMLElement>>('board');

  private readonly inner = (gid: string) => waysThrough(openFlow(this.graph(), gid));
  protected readonly view = computed<View>(() => (this.focus() ? openFlow(this.graph(), this.focus()!) : bigPicture(this.graph())));
  protected readonly ways = computed(() => (this.focus() ? this.inner(this.focus()!) : waysThrough(this.view(), this.inner)));
  protected readonly flows = computed(() => this.graph().groups.map((g) => ({ ...g, ways: this.inner(g.id), steps: this.graph().nodes.filter((n) => n.group === g.id).length })));
  protected readonly focusTitle = computed(() => this.graph().groups.find((g) => g.id === this.focus())?.title ?? null);
  private readonly storeKey = computed(() => `loom:flow:${this.ticket()}:${this.focus() ?? 'big'}`);
  private readonly base = computed(() => layout(this.view(), this.graph().dir));

  protected readonly nodes = computed<DrawnNode[]>(() => {
    const L = this.base();
    const mv = this.moved();
    const groups = new Map(this.graph().groups.map((g) => [g.id, g]));
    return this.view().nodes.map((n) => {
      const p = L.nodes.get(n.id)!;
      const m = mv[n.id] ?? { dx: 0, dy: 0 };
      const folded = this.view().folded.has(n.id);
      return {
        ...p, x: p.x + m.dx, y: p.y + m.dy, node: n, folded,
        steps: folded ? this.graph().nodes.filter((x) => x.group === n.id).length : 0,
        ways: folded ? this.inner(n.id) : 0, where: folded ? groups.get(n.id)?.where ?? null : null,
      };
    });
  });
  protected readonly edges = computed<DrawnEdge[]>(() => {
    const at = new Map(this.nodes().map((n) => [n.id, n]));
    const back = this.base().back;
    const lr = this.graph().dir === 'LR';
    const all = [...at.values()];
    // Short loops first, so they sit closest to the line and longer ones go round them.
    const loops = this.view().edges.filter((e) => back.has(`${e.from}>${e.to}`) && at.has(e.from) && at.has(e.to))
      .sort((p, q) => Math.abs(at.get(p.from)!.x - at.get(p.to)!.x) - Math.abs(at.get(q.from)!.x - at.get(q.to)!.x));
    const laneOf = new Map(loops.map((e, i) => [`${e.from}>${e.to}`, i]));
    const floorOf = (a: Placed, b: Placed) => {
      const lo = lr ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
      const hi = lr ? Math.max(a.x + a.w, b.x + b.w) : Math.max(a.y + a.h, b.y + b.h);
      return Math.max(0, ...all.filter((n) => (lr ? n.x + n.w > lo && n.x < hi : n.y + n.h > lo && n.y < hi)).map((n) => (lr ? n.y + n.h : n.x + n.w)));
    };
    return this.view().edges.filter((e) => at.has(e.from) && at.has(e.to)).map((e: GEdge, i) => {
      const loop = back.has(`${e.from}>${e.to}`);
      const a = at.get(e.from)!;
      const b = at.get(e.to)!;
      const c = curve(a, b, this.graph().dir, loop, laneOf.get(`${e.from}>${e.to}`) ?? 0, loop ? floorOf(a, b) : 0);
      return { key: `${e.from}>${e.to}>${i}`, ...c, label: e.label, loop, dotted: e.dotted, from: e.from, to: e.to };
    });
  });
  protected readonly extent = computed(() => {
    let w = 0;
    let h = 0;
    for (const n of this.nodes()) { w = Math.max(w, n.x + n.w); h = Math.max(h, n.y + n.h); }
    // Loops swing under the boxes: leave room for every lane.
    const loops = this.edges().filter((e) => e.loop).length;
    return { w: w + 200, h: h + 200 + (loops ? 60 + loops * 30 : 0) };
  });

  constructor() {
    // One flow and nothing around it: the big picture would be one box, so open the flow itself.
    effect(() => {
      const g = this.graph();
      untracked(() => this.focus.set(g.groups.length === 1 && !g.nodes.some((n) => !n.group) ? g.groups[0].id : null));
    });
    // Each view keeps where the designer moved its boxes, on this machine.
    effect(() => {
      const key = this.storeKey();
      untracked(() => {
        try { this.moved.set(JSON.parse(localStorage.getItem(key) ?? '{}')); } catch { this.moved.set({}); }
        setTimeout(() => this.fit());
      });
    });
    // Full screen goes to the browser's top layer (popover), so no transformed parent can trap it.
    effect(() => {
      const on = this.full();
      untracked(() => {
        const el = this.root()?.nativeElement as (HTMLElement & { showPopover?: () => void; hidePopover?: () => void }) | undefined;
        if (el?.showPopover) {
          if (on) { el.setAttribute('popover', 'manual'); el.showPopover(); }
          else if (el.hasAttribute('popover')) { try { el.hidePopover?.(); } catch { /* already hidden */ } el.removeAttribute('popover'); }
        }
        setTimeout(() => this.fit(), 30);
      });
    });
    // Drawn while hidden (another tab), the board had no size: fit once it gets one.
    let wasW = 0;
    const ro = new ResizeObserver(() => { const w = this.board()?.nativeElement.clientWidth ?? 0; if (w && !wasW) setTimeout(() => this.fit()); wasW = w; });
    setTimeout(() => { const el = this.board()?.nativeElement; if (el) ro.observe(el); });
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && this.full()) this.full.set(false); };
    window.addEventListener('keydown', esc);
  }

  protected open(id: string | null): void { this.focus.set(id); this.hover.set(null); }
  protected zoom(by: number, cx?: number, cy?: number): void {
    const el = this.board()?.nativeElement;
    const k0 = this.k();
    const k1 = Math.min(2.5, Math.max(0.2, k0 * by));
    const x = cx ?? (el ? el.clientWidth / 2 : 0);
    const y = cy ?? (el ? el.clientHeight / 2 : 0);
    this.tx.set(x - ((x - this.tx()) * k1) / k0);
    this.ty.set(y - ((y - this.ty()) * k1) / k0);
    this.k.set(k1);
  }
  protected fit(): void {
    const el = this.board()?.nativeElement;
    const ns = this.nodes();
    if (!el || !el.clientWidth || !ns.length) return;
    // Fit the boxes' real outline into the free part of the board: right of the flow list when it is open,
    // under the toolbar, above the legend. Nothing may sit under the list.
    const left = this.listOpen() ? 316 : 24, right = 24, top = 72, bottom = 56;
    const minX = Math.min(...ns.map((n) => n.x)), maxX = Math.max(...ns.map((n) => n.x + n.w));
    const minY = Math.min(...ns.map((n) => n.y)), maxY = Math.max(...ns.map((n) => n.y + n.h));
    const w = el.clientWidth - left - right, h = el.clientHeight - top - bottom;
    const k = Math.min(1.2, Math.max(0.25, Math.min(w / Math.max(1, maxX - minX), h / Math.max(1, maxY - minY))));
    this.k.set(k);
    this.tx.set(left + (w - (maxX - minX) * k) / 2 - minX * k);
    this.ty.set(top + Math.max(0, (h - (maxY - minY) * k) / 2) - minY * k);
  }
  protected tidy(): void { localStorage.removeItem(this.storeKey()); this.moved.set({}); setTimeout(() => this.fit()); }

  // Dragging: the board pans, a box moves. A press without movement on a folded flow opens it.
  private drag: { kind: 'pan' | 'node'; id?: string; x: number; y: number; ox: number; oy: number; far: boolean } | null = null;
  protected down(ev: PointerEvent, id?: string): void {
    if (ev.button !== 0 || (ev.target as HTMLElement).closest('button')) return;
    ev.stopPropagation();
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    const m = id ? this.moved()[id] ?? { dx: 0, dy: 0 } : { dx: this.tx(), dy: this.ty() };
    this.drag = { kind: id ? 'node' : 'pan', id, x: ev.clientX, y: ev.clientY, ox: m.dx, oy: m.dy, far: false };
  }
  protected move(ev: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const dx = ev.clientX - d.x;
    const dy = ev.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.far = true;
    if (d.kind === 'pan') { this.tx.set(d.ox + dx); this.ty.set(d.oy + dy); return; }
    this.moved.update((m) => ({ ...m, [d.id!]: { dx: d.ox + dx / this.k(), dy: d.oy + dy / this.k() } }));
  }
  protected up(): void {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.kind === 'node' && d.far) localStorage.setItem(this.storeKey(), JSON.stringify(this.moved()));
    if (d.kind === 'node' && !d.far && d.id && this.view().folded.has(d.id)) this.open(d.id);
  }
  protected wheel(ev: WheelEvent): void {
    ev.preventDefault();
    const r = this.board()!.nativeElement.getBoundingClientRect();
    if (ev.ctrlKey || ev.metaKey) this.zoom(Math.exp(-ev.deltaY / 300), ev.clientX - r.left, ev.clientY - r.top);
    else { this.tx.set(this.tx() - ev.deltaX); this.ty.set(this.ty() - ev.deltaY); }
  }
  /** Starts of the open view (no way in): drawn green; other rounded boxes are ends. */
  protected readonly starts = computed(() => { const has = new Set(this.view().edges.map((e) => e.to)); return new Set(this.view().nodes.filter((n) => !has.has(n.id)).map((n) => n.id)); });
  protected readonly text = (n: GNode) => n.text.replace(/\s*\bAC-\d+\b/g, '').replace(/[,\s]+$/, '').trim();
  protected lit(e: DrawnEdge): boolean { const h = this.hover(); return !!h && (e.from === h || e.to === h); }
  protected readonly diamond = (w: number, h: number) => `${w / 2},2 ${w - 2},${h / 2} ${w / 2},${h - 2} 2,${h / 2}`;
  protected readonly trackN = (n: DrawnNode) => n.id;
  protected readonly trackE = (e: DrawnEdge) => e.key;
}
