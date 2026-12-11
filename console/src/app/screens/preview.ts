import { ProtoServerService } from '../proto-server';
import { RouteService } from '../route';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input,
  signal, untracked, viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAppWindow, lucideBot, lucideBuilding2, lucideChevronDown, lucideArrowLeft, lucideColumns2, lucideCrosshair, lucideExternalLink, lucideGitBranch, lucideTriangleAlert, lucideKeyRound, lucideLock, lucideMaximize2, lucideMinimize2, lucideOctagonX, lucideRotateCw, lucideX } from '@ng-icons/lucide';

/** The real Commercial Claims app on DEV (the CC app shell). Opened only in its own webview with its own login. */
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { LoomStore } from '../store';
import { NavState } from '../nav-state';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmSwitchImports } from '@spartan-ng/helm/switch';
import { T } from '../content';
import { LAYERS, type Layer, type LayerId, type Owner, REGIONS, pageOwner } from '../owners';
import { type Identity, P, type Picked, type PointHover, identify, pointContext } from '../point';
import { IDEA_WORDS, IdeasService } from '../ideas';
import { type AcRef, PrototypeService, SIZES, type Ticket, type TicketRef, inApp, plain } from '../prototype';
import { ProjectService } from '../project';

interface Box { x: number; y: number; w: number; h: number; label: string }
interface Measured { id: string; boxes: Box[] }
interface Shown { key: string; name: string; label: string; owner: Owner; layer: Layer; x: number; y: number; w: number; h: number; library: boolean }

/** The <webview> tag's methods we use (Electron). */
interface WebviewEl extends HTMLElement {
  loadURL(url: string): Promise<void>;
  reload(): void;
  send(channel: string, ...args: unknown[]): void;
  setZoomFactor(f: number): void;
  executeJavaScript(code: string): Promise<unknown>;
  insertCSS(css: string): Promise<string>;
  removeInsertedCSS(key: string): Promise<void>;
  getURL(): string;
}

const ORDER: LayerId[] = ['shell', 'other', 'unknown', 'ours', 'kit', 'library', 'tools'];
// The page Preview opens on: the project's firstPage, else '/' (2026-12-11, was one project's claim page).
const firstPage = (p: { firstPage?: string }): string => p.firstPage || '/';

@Component({
  selector: 'loom-preview',
  imports: [
    HlmAlertImports, HlmBadgeImports, HlmButtonImports, HlmEmptyImports, HlmLabelImports, HlmNativeSelectImports,
    HlmSkeletonImports, HlmSwitchImports, HlmPopoverImports, NgIcon,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucideGitBranch, lucideTriangleAlert, lucideAppWindow, lucideBuilding2, lucideColumns2, lucideCrosshair, lucideBot, lucideChevronDown, lucideExternalLink, lucideKeyRound, lucideLock, lucideMaximize2, lucideMinimize2, lucideOctagonX, lucideRotateCw, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  templateUrl: './preview.html',
})
export class Preview {
  /** A ticket to open on arrival, from #/preview/<ticket> (the Tickets page's Try it). */
  readonly openTicket = input<string>(undefined, { alias: 'ticket' });
  protected readonly T = T;
  protected readonly proto = inject(PrototypeService);
  /** This machine's dev server, started when the designer asks for My machine and it is not running. */
  private readonly server = inject(ProtoServerService);
  private readonly route = inject(RouteService);
  /** Left Preview: anything still waiting must not touch the webview. */
  private gone = false;
  protected readonly starting = computed(() => ['checking', 'starting'].includes(this.server.state().status));
  protected readonly ideas = inject(IdeasService);
  protected readonly W = IDEA_WORDS;
  /** Ideas of the open ticket first; every idea when no ticket is open. */
  protected readonly ticketIdeas = computed(() => (this.ticketId() ? this.ideas.forTicket(this.ticketId()) : this.ideas.list()));
  protected readonly ideaTitle = computed(() => this.ideas.list().find((i) => i.branch === this.proto.idea())?.title ?? null);
  /** Opened from a ticket (Try it, a flow step): the way back to it. */
  protected readonly backTo = computed(() => (this.openTicket() ? this.ticketId() || this.openTicket()!.split(':')[0] : null));
  protected readonly store = inject(LoomStore);
  private readonly nav = inject(NavState);
  protected readonly inApp = inApp();
  private readonly projectSvc = inject(ProjectService);
  protected readonly sources = computed(() => this.proto.sources());
  protected readonly personas = computed(() => this.proto.personas());
  /** The real app to compare with, from the project's local settings (company hosts never ship in the repo). */
  private readonly realUrl = computed(() => this.projectSvc.project().realApp?.url ?? '');
  /** The project's design system in a word (NDBX, MUI, ...) from what Loom detected, else "Library". */
  protected readonly libName = computed(() => {
    const ds = this.projectSvc.project().detected?.designSystem?.[0] ?? '';
    // "Allianz NDBX (ng-aquila)" -> "NDBX", "shadcn/ui (Radix)" -> "shadcn/ui", "MUI" -> "MUI".
    return ds.replace(/\s*\(.*\)$/, '').replace(/^Allianz /, '') || T.preview.libraryShort;
  });
  protected readonly sizes = SIZES;
  protected readonly layers = LAYERS;

  // The case: ticket + AC + persona + screen size, on one prototype source.
  protected readonly ticketId = signal<string>('');
  protected readonly ticket = signal<Ticket | null>(null);
  protected readonly acId = signal<string>('');
  protected readonly persona = signal<string>('case');
  protected readonly sizeId = signal<string>('fill');
  /** 'actual' shows the prototype 1:1 (scroll if bigger than the space); 'fit' scales a fixed size down to fit. */
  protected readonly zoom = signal<'actual' | 'fit'>('actual');
  /** The prototype's own DEV banner and case guide: Loom already does their job, so they start hidden. */
  protected readonly toolsOn = signal(false);
  /** The owners list, closed on its own while Claude is open (one side panel at a time). */
  protected readonly listOpen = signal(true);
  protected readonly ownersOn = signal(false);
  protected readonly libraryOn = signal(false);
  protected readonly more = signal(false);

  // What the Preview is doing now.
  protected readonly page = signal<{ href: string; gate: boolean }>({ href: '', gate: false });
  protected readonly loading = signal(true);
  protected readonly failed = signal<string | null>(null);
  protected readonly measured = signal<Measured[]>([]);
  protected readonly hover = signal<string | null>(null);
  // Point: click one thing in the prototype and see what it is (docs/after-figma.md).
  protected readonly P = P;
  protected readonly pointOn = signal(false);
  protected readonly pointBox = signal<PointHover | null>(null);
  protected readonly pointed = signal<Identity | null>(null);
  private readonly area = signal({ w: 1000, h: 700 });

  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly frameHost = viewChild<ElementRef<HTMLElement>>('frameHost');
  private readonly realHostEl = viewChild<ElementRef<HTMLElement>>('realHostEl');
  /** Prototype, the real app on DEV, or both side by side. The real one only loads when first asked for. */
  protected readonly mode = signal<'proto' | 'real' | 'both'>((localStorage.getItem('loom:preview-mode') as 'proto' | 'real' | 'both') ?? 'proto');
  protected readonly modes = [
    { id: 'proto' as const, label: T.preview.modeProto, icon: 'lucideAppWindow' },
    { id: 'real' as const, label: T.preview.modeReal, icon: 'lucideBuilding2' },
    { id: 'both' as const, label: T.preview.modeBoth, icon: 'lucideColumns2' },
  ];
  protected readonly realLoading = signal(false);
  protected readonly realFailed = signal<string | null>(null);
  protected readonly realHref = signal('');
  protected readonly realHost = computed(() => { try { return new URL(this.realHref()).host; } catch { return ''; } });
  private realWv: WebviewEl | null = null;
  protected setMode(m: 'proto' | 'real' | 'both'): void {
    this.mode.set(m);
    localStorage.setItem('loom:preview-mode', m);
    if (m !== 'proto') this.ensureReal();
  }
  private ensureReal(): void {
    if (this.realWv) return;
    setTimeout(() => {
      const host = this.realHostEl()?.nativeElement;
      if (!host || this.realWv) return;
      const wv = document.createElement('webview') as WebviewEl;
      wv.setAttribute('partition', 'persist:real');
      wv.setAttribute('src', this.realUrl() || 'about:blank');
      this.realHref.set(this.realUrl());
      wv.style.width = '100%';
      wv.style.height = '100%';
      wv.addEventListener('did-start-loading', () => { this.realLoading.set(true); this.realFailed.set(null); });
      wv.addEventListener('did-stop-loading', () => this.realLoading.set(false));
      wv.addEventListener('did-navigate', (e: Event) => this.realHref.set((e as Event & { url: string }).url));
      wv.addEventListener('did-navigate-in-page', (e: Event) => this.realHref.set((e as Event & { url: string }).url));
      wv.addEventListener('did-fail-load', (e: Event) => {
        const ev = e as Event & { errorCode: number; errorDescription: string; isMainFrame: boolean };
        if (ev.isMainFrame && ev.errorCode !== -3) this.realFailed.set(T.preview.realFailedWhy(ev.errorDescription || ''));
      });
      host.appendChild(wv);
      this.realWv = wv;
    });
  }
  protected realReload(): void { this.realFailed.set(null); this.realWv?.reload(); }
  /** Electron's <webview>, made in code: Angular templates only accept unknown tags with a dash. */
  private wv: WebviewEl | null = null;
  private readonly wvMade = signal(false);
  private ready = false;
  private pendingPersona: string | null = null;

  protected readonly byModule = computed(() => {
    const groups = new Map<string, TicketRef[]>();
    for (const t of this.proto.tickets() ?? []) groups.set(t.module, [...(groups.get(t.module) ?? []), t]);
    return [...groups.entries()];
  });
  protected readonly ac = computed(() => this.ticket()?.acceptanceCriteria.find((a) => a.id === this.acId()) ?? null);
  protected readonly casePersona = computed(() => {
    const id = this.ac()?.setup?.stateOverrides?.activePersona;
    return this.personas().find((p) => p.id === id) ?? null;
  });
  /** A case that sets its own persona always opens as that person, so Loom does not pretend otherwise. */
  protected readonly personaFixed = computed(() => !!this.casePersona());
  /** Layout width of the prototype: the space itself for Fill, else the chosen size. */
  protected readonly width = computed(() => SIZES.find((s) => s.id === this.sizeId())!.width || Math.max(320, this.area().w));
  protected readonly tooBig = computed(() => this.sizeId() !== 'fill' && this.width() > this.area().w);
  /** 1:1 unless the designer asked to fit a size that is bigger than the space. */
  protected readonly scale = computed(() => (this.tooBig() && this.zoom() === 'fit' ? this.area().w / this.width() : 1));
  protected readonly frame = computed(() => ({ w: Math.round(this.width() * this.scale()), h: Math.max(200, this.area().h) }));
  protected readonly sizeName = computed(() => SIZES.find((s) => s.id === this.sizeId())!.name);
  /** The case in one line: ticket, AC, who it is seen as, and the size. */
  protected readonly caseLabel = computed(() => {
    const who = this.personaFixed() ? this.casePersona()?.name : this.personas().find((p) => p.id === this.persona())?.name;
    const size = this.sizeId() === 'fill' ? T.preview.fill : this.sizeName();
    return [this.ticketId() || T.preview.noTicket, this.acId(), who, size].filter(Boolean).join(' · ');
  });
  protected readonly showList = computed(() => this.ownersOn() && this.listOpen() && !this.store.chatOpen());
  protected readonly owner = computed(() => pageOwner(this.path()));
  private readonly path = computed(() => {
    try { return new URL(this.page().href).pathname; } catch { return ''; }
  });

  protected readonly shown = computed<Shown[]>(() => {
    if (!this.ownersOn()) return [];
    const s = this.scale();
    const out: Shown[] = [];
    for (const m of this.measured()) {
      const region = REGIONS.find((r) => r.id === m.id);
      if (!region || (region.library && !this.libraryOn())) continue;
      const owner = region.owner === 'page' ? this.owner() : region.owner;
      m.boxes.forEach((b, i) => {
        if (b.y + b.h < 0 || b.y > this.frame().h / s) return; // off screen
        out.push({
          key: `${m.id}-${i}`, name: region.id === 'page-part' ? T.preview.ofPage : region.name, label: b.label,
          owner, layer: LAYERS[owner.layer], library: !!region.library,
          x: b.x * s, y: b.y * s, w: b.w * s, h: b.h * s,
        });
      });
    }
    return out;
  });
  /** The side list: one row per part, NDBX pieces folded into one row. */
  protected readonly rows = computed(() => {
    const list = this.shown();
    const parts = list.filter((x) => !x.library);
    const lib = list.filter((x) => x.library);
    const groups = ORDER.map((id) => ({ layer: LAYERS[id], items: parts.filter((p) => p.layer.id === id) })).filter((g) => g.items.length);
    return { groups, lib };
  });

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => { this.gone = true; });
    afterNextRender(() => {
      const vp = this.viewport()?.nativeElement;
      if (vp) {
        const ro = new ResizeObserver(([e]) => this.area.set({ w: e.contentRect.width, h: e.contentRect.height }));
        ro.observe(vp);
        destroy.onDestroy(() => ro.disconnect());
      }
      this.wv = this.makeWebview();
      this.wvMade.set(true);
      this.wire();
    });
    if (this.inApp) void this.start();
    // A room changed files: show them now, on this Mac's copy unless the designer chose another one.
    effect(() => {
      if (!this.proto.changed() || !this.inApp) return;
      untracked(() => void (async () => {
        if (!this.proto.picked() && this.proto.sourceId() === 'main' && (await this.server.look()).status === 'up') this.proto.sourceId.set('local');
        if (!this.gone && this.wv && this.ready && this.proto.sourceId() === 'local') this.reload();
      })());
    });
    // A page asked for while Preview is already open (a link in an answer): open it now.
    effect(() => {
      if (this.proto.wantedPath() && this.inApp) untracked(() => { if (this.wv && this.ready) void this.start(); });
    });
    // Opening Owners closes Claude: one side panel at a time.
    effect(() => {
      if (this.ownersOn()) untracked(() => { this.store.chatOpen.set(false); this.listOpen.set(true); this.pointOn.set(false); this.pointed.set(null); });
    });
    // Point takes the side: Owners and Claude close, the prototype stops reacting to clicks.
    effect(() => {
      const on = this.pointOn();
      if (on) untracked(() => { this.ownersOn.set(false); this.store.chatOpen.set(false); });
      else untracked(() => this.pointBox.set(null));
      if (this.ready) this.sendPoint(on);
    });
    // Show or hide the prototype's own tools.
    effect(() => {
      const on = this.toolsOn();
      if (this.ready) void this.applyTools(on);
    });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && this.store.focus()) this.store.focus.set(false); };
    window.addEventListener('keydown', esc);
    destroy.onDestroy(() => { window.removeEventListener('keydown', esc); this.store.focus.set(false); });
    // Size the prototype in pixels, not 100%: a <webview> that was hidden or resized while its pane
    // changed keeps drawing at its old width otherwise (Side by side cut the page in half).
    effect(() => {
      const f = this.frame();
      this.wvMade();
      const wv = this.wv;
      if (!wv) return;
      requestAnimationFrame(() => { wv.style.width = `${f.w}px`; wv.style.height = `${f.h}px`; });
    });
    // A new scale needs a new zoom inside the prototype.
    effect(() => {
      const s = this.scale();
      if (this.ready) this.wv?.setZoomFactor(s);
    });
    // Tell the prototype what to measure, or to stop.
    effect(() => {
      const on = this.ownersOn();
      if (!on) this.measured.set([]);
      if (this.ready) this.sendSpec(on);
    });
  }

  /** keep: stay on the ticket and case already open (a source switch), else open what the link asked for. */
  private async start(keep = false): Promise<void> {
    // The latest copy is the one to look at: Claude works on this Mac, the shared link only changes on
    // deploy (on 2026-12-09 the designer kept checking the shared link and saw none of the room's work).
    // A link from Claude's answer always means this Mac; otherwise only until the designer picks a source.
    const fromAnswer = !keep && untracked(() => this.route.fromAnswer());
    if (fromAnswer || (!keep && !untracked(() => this.proto.picked()) && untracked(() => this.proto.sourceId()) === 'main')) {
      this.route.fromAnswer.set(false);
      const s = await this.server.look();
      if (this.gone) return;
      if (s.status === 'up') this.proto.sourceId.set('local');
    }
    // Try it from a ticket means "show me this case": the prototype alone, whatever view was left on last time
    // (Side by side with the real app stays one click away and is not forgotten).
    // (Read from the address: start() runs from the constructor, before the ticket input is set.)
    if (!keep && /^#\/preview\/[^/]+/.test(location.hash)) this.mode.set('proto');
    if (this.mode() !== 'proto') this.ensureReal();
    // Tickets asked to show one idea: switch to the idea server with that idea in place first.
    const wanted = untracked(() => this.ideas.wanted());
    if (wanted && !keep) {
      this.ideas.wanted.set(null);
      this.proto.sourceId.set('ideas');
      this.proto.idea.set(wanted);
      void this.ideas.load();
      await this.ideas.show(wanted);
    }
    // Asked to open one page of the local prototype (the workspace page): start it if needed, then open it.
    const path = untracked(() => this.proto.wantedPath());
    if (path && !keep) {
      this.proto.wantedPath.set(null);
      // The workspace page is never deployed: it needs this machine. Any other page opens on the source in use.
      if (path.startsWith('/workspace') || this.proto.sourceId() === 'local') {
        this.proto.sourceId.set('local');
        await this.server.ensure();
      }
      this.mode.set('proto');
      // The view must have drawn its first (blank) page before it takes an address.
      for (let i = 0; i < 50 && !(this.wv && this.ready); i++) await new Promise((r) => setTimeout(r, 100));
      await this.load(this.proto.pageUrl(path));
      return;
    }
    await this.proto.loadTickets();
    const list = this.proto.tickets() ?? [];
    if (this.proto.error()) return; // nothing to open; the panel says why
    const [asked, askedAc] = keep && this.ticketId() ? [this.ticketId(), this.acId()] : (untracked(() => this.openTicket()) ?? '').split(':');
    const first = list.find((t) => t.id === asked) ?? list.find((t) => t.id === this.projectSvc.project().defaultTicket) ?? list[0];
    if (first) await this.pickTicket(first.id, askedAc);
    else this.open();
  }

  private makeWebview(): WebviewEl | null {
    const host = this.frameHost()?.nativeElement;
    if (!host) return null;
    const wv = document.createElement('webview') as WebviewEl;
    wv.setAttribute('src', 'about:blank');
    wv.setAttribute('partition', 'persist:prototype');
    // Keep Electron's own display:flex on <webview>: it is what makes the page inside fill the box.
    wv.style.width = '100%';
    wv.style.height = '100%';
    host.appendChild(wv);
    return wv;
  }

  private wire(): void {
    const wv = this.wv;
    if (!wv) return;
    wv.addEventListener('dom-ready', () => {
      this.ready = true;
      this.toolsKey = null;
      void this.applyTools(this.toolsOn());
      wv.setZoomFactor(this.scale());
      this.sendSpec(this.ownersOn());
      this.sendPoint(this.pointOn());
      if (this.pendingPersona) {
        const id = this.pendingPersona;
        this.pendingPersona = null;
        void wv.executeJavaScript(`localStorage.setItem('dashboard:persona', ${JSON.stringify(id)})`).then(() => wv.reload(), () => undefined);
      }
    });
    wv.addEventListener('did-start-loading', () => this.loading.set(true));
    wv.addEventListener('did-stop-loading', () => this.loading.set(false));
    wv.addEventListener('did-fail-load', (e: Event) => {
      const ev = e as Event & { errorCode: number; errorDescription: string; isMainFrame: boolean };
      if (ev.isMainFrame && ev.errorCode !== -3) this.failed.set(ev.errorDescription || 'It could not be reached');
    });
    wv.addEventListener('ipc-message', (e: Event) => {
      const ev = e as Event & { channel: string; args: unknown[] };
      if (ev.channel === 'page') this.page.set(ev.args[0] as { href: string; gate: boolean });
      if (ev.channel === 'owners:boxes' && this.ownersOn()) this.measured.set((ev.args[0] as { regions: Measured[] }).regions);
      if (ev.channel === 'point:hover') this.pointBox.set(this.pointOn() ? (ev.args[0] as PointHover | null) : null);
      if (ev.channel === 'point:picked' && this.pointOn()) this.pointed.set(identify(ev.args[0] as Picked, this.path()));
      if (ev.channel === 'point:exit') this.pointOn.set(false);
    });
    if (this.urlToOpen) void this.load(this.urlToOpen);
  }

  private toolsKey: string | null = null;
  private async applyTools(on: boolean): Promise<void> {
    const wv = this.wv;
    if (!wv || this.gone) return;
    // The page can be swapped while this runs (a new address, leaving Preview): the next dom-ready applies it again.
    try {
      if (!on && !this.toolsKey) {
        this.toolsKey = await wv.insertCSS('.dev-banner-row, app-arrival-panel, app-tour-step-renderer { display: none !important; }');
      } else if (on && this.toolsKey) {
        await wv.removeInsertedCSS(this.toolsKey);
        this.toolsKey = null;
      }
    } catch { this.toolsKey = null; }
  }

  private sendSpec(on: boolean): void {
    const spec = on ? { regions: REGIONS.map((r) => ({ id: r.id, selector: r.selector, max: r.max })) } : null;
    this.wv?.send('owners:spec', spec);
  }

  private sendPoint(on: boolean): void {
    this.wv?.send('point:spec', on ? { regions: REGIONS.map((r) => ({ id: r.id, selector: r.selector })) } : null);
  }

  /** The pointed thing goes to Claude with its whole identity, so it starts at the right file. */
  protected tellAbout(id: Identity): void {
    const where = this.path() || 'this screen';
    const name = id.component?.tag ?? id.picked.tag;
    this.pointOn.set(false);
    // With a ticket open, pointing is part of that ticket's work: it goes to the ticket's room
    // (the same one Ask Claude opens on the Tickets page), not a new room per element.
    const ticket = this.ticketId();
    const title = ticket ? `${ticket} ${this.ticket()?.title ?? ''}`.trim() : `${name}${id.picked.text ? ' "' + id.picked.text.slice(0, 30) + '"' : ''} on ${where}`;
    this.store.ask({
      key: ticket ? `ticket:${ticket}` : `point:${where}:${name}`, title,
      context: [
        `Page: Preview of the prototype (${this.proto.source().name}) at ${this.page().href || where}`,
        this.ac() ? `Case: ${this.ticketId()} ${this.ac()!.id}: ${plain(this.ac()!.plainStatement || this.ac()!.statement).slice(0, 300)}` : 'Case: free browsing',
        pointContext(id, where),
      ].join('\n'),
      pointed: `<${name}>${id.picked.text ? ' "' + id.picked.text.slice(0, 40) + '"' : ''}`,
    });
  }

  private urlToOpen = '';
  private async load(url: string): Promise<void> {
    this.urlToOpen = url;
    const wv = this.wv;
    if (!wv || this.gone) return;
    this.failed.set(null);
    this.measured.set([]);
    this.page.set({ href: '', gate: false });
    // Viewing as someone else: the prototype reads the persona when it starts, so set it, then reload.
    this.pendingPersona = !this.personaFixed() && this.persona() !== 'case' ? this.persona() : null;
    try {
      await wv.loadURL(url);
    } catch {
      /* did-fail-load reports it */
    }
  }

  protected open(): void {
    const ac = this.ac();
    this.nav.setCase(ac ? { ticket: this.ticketId(), ac: ac.id } : null);
    void this.load(ac ? this.proto.caseUrl(this.ticketId(), ac) : this.proto.pageUrl(firstPage(this.projectSvc.project())));
  }

  protected async pickTicket(id: string | null | undefined, wantAc?: string): Promise<void> {
    this.ticketId.set(id ?? '');
    this.persona.set('case');
    this.ticket.set(null);
    this.acId.set('');
    const ref = this.proto.tickets()?.find((t) => t.id === id);
    if (ref) {
      try {
        const t = await this.proto.ticket(ref);
        this.ticket.set(t);
        const wanted = wantAc && t.acceptanceCriteria.find((a) => a.id === wantAc && a.buildStatus !== 'todo');
        this.acId.set((wanted || t.acceptanceCriteria.find((a) => a.buildStatus !== 'todo') || t.acceptanceCriteria[0])?.id ?? '');
      } catch {
        this.failed.set(`Could not read ticket ${id}`);
      }
    }
    this.open();
  }

  protected pickAc(id: string | null | undefined): void {
    this.acId.set(id ?? '');
    this.open();
  }

  protected pickPersona(id: string | null | undefined): void {
    this.persona.set(id ?? 'case');
    this.open();
  }

  /** My machine is not running: start the prototype here, then open it. */
  protected async startLocal(): Promise<void> {
    await this.server.ensure();
    if (this.server.state().status === 'up') await this.pickSource('local');
  }

  protected async pickSource(id: string | null | undefined): Promise<void> {
    const next = id === 'local' ? 'local' : id === 'ideas' ? 'ideas' : 'main';
    if (next === 'local') await this.server.look(); // find the port it really runs on first
    this.proto.sourceId.set(next);
    this.proto.picked.set(true);
    if (next === 'ideas') {
      await this.ideas.load();
      await this.ideas.show(this.proto.idea());
    }
    await this.start(true);
  }

  /** Put one idea (or main today) in place on the idea server, then open the same case again. */
  protected async pickIdea(branch: string | null | undefined): Promise<void> {
    this.proto.idea.set(branch || null);
    await this.ideas.show(branch || null);
    if (this.ticketId()) await this.pickTicket(this.ticketId(), this.acId());
    else this.open();
  }

  protected reload(): void {
    this.open();
  }

  protected openOutside(): void {
    const href = this.page().href || this.urlToOpen;
    if (href) window.open(href, '_blank');
  }

  protected acLabel(a: AcRef): string {
    const text = plain(a.plainStatement || a.statement).replace(/^Opens: /, '');
    return `${a.id} ${text.slice(0, 70)}${text.length > 70 ? '…' : ''}${a.buildStatus === 'todo' ? ' ' + T.preview.notBuilt : ''}`;
  }
  protected acText = (a: AcRef) => plain(a.plainStatement || a.statement);
  /** Point and tell: the part, its owner layer and the case go to Claude as context. */
  protected askAbout(s: Shown): void {
    const where = this.path() || 'this screen';
    const part = `${s.name}${s.label ? ': ' + s.label : ''}`;
    this.store.ask({
      key: `part:${where}:${part}`, title: `${part} on ${where}`,
      context: [
        `Page: Preview of the prototype (${this.proto.source().name}) at ${this.page().href || where}`,
        this.ac() ? `Case: ${this.ticketId()} ${this.ac()!.id}: ${plain(this.ac()!.plainStatement || this.ac()!.statement).slice(0, 300)}` : 'Case: free browsing',
        `The designer points at: ${part}`,
        `Owner layer: ${s.layer.code} ${s.layer.name}. ${s.layer.can} Owner: ${s.owner.owner} (from: ${s.owner.source})${s.owner.note ? '. ' + s.owner.note : ''}`,
      ].join('\n'),
    });
  }
  protected trackRow = (s: Shown) => s.key;
}
