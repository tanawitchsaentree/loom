import { Injectable, computed, signal } from '@angular/core';
import type { FitAddon } from '@xterm/addon-fit';
import type { SearchAddon } from '@xterm/addon-search';
import type { Terminal } from '@xterm/xterm';

// The built-in terminal: tabs, each a real shell on a PTY (electron/terminal.cjs). xterm.js draws it.
// The xterm code is loaded the first time a terminal opens, so Loom starts as light as before.
// Rules and measured numbers: docs/terminal.md.

interface Pty { id: string; pid: number; cwd: string; shell: string }
interface TermBridge {
  create(o: { cols: number; rows: number; cwd?: string }): Promise<Pty>;
  write(id: string, d: string): void; resize(id: string, c: number, r: number): void; ack(id: string, n: number): void;
  kill(id: string): Promise<boolean>; list(): Promise<Pty[]>;
  onData(cb: (id: string, d: string) => void): () => void;
  onExit(cb: (id: string, code: number, sig: number) => void): () => void;
  onProc(cb: (id: string, name: string) => void): () => void;
}
const bridge = (): TermBridge | undefined => (window as unknown as { loom?: { term?: TermBridge } }).loom?.term;

export interface Tab { id: string; title: string; proc: string; state: 'starting' | 'running' | 'exited'; code?: number }
interface Inst { term?: Terminal; fit?: FitAddon; search?: SearchAddon; ptyId?: string; el?: HTMLElement; drawn: number; t0: number; got: boolean; opened: number; dead?: boolean; ackT?: number; pendingIn?: string }

const THEME = {
  background: '#ffffff', foreground: '#18181b', cursor: '#18181b', cursorAccent: '#ffffff', selectionBackground: 'rgba(79, 70, 229, 0.22)',
  black: '#18181b', red: '#c4281c', green: '#1a7f37', yellow: '#8a6100', blue: '#1d4fd8', magenta: '#a626a4', cyan: '#0e7490', white: '#a1a1aa',
  brightBlack: '#52525b', brightRed: '#e5484d', brightGreen: '#2da44e', brightYellow: '#b78103', brightBlue: '#3b82f6', brightMagenta: '#c026d3', brightCyan: '#0891b2', brightWhite: '#71717a',
};
const FONT = "'SF Mono', ui-monospace, Menlo, Monaco, 'Courier New', monospace";
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

@Injectable({ providedIn: 'root' })
export class TerminalService {
  readonly open = signal(false);
  readonly maximized = signal(false);
  readonly height = signal(Math.min(Math.max(Number(ls.get('loom.term.h')) || 300, 140), 900));
  readonly tabs = signal<Tab[]>([]);
  readonly active = signal('');
  readonly searching = signal(false);
  readonly available = computed(() => !!bridge());
  readonly fontSize = signal(Math.min(Math.max(Number(ls.get('loom.term.fs')) || 13, 10), 24));

  private readonly inst = new Map<string, Inst>();
  private readonly byPty = new Map<string, string>(); // pty id -> tab id
  private readonly early = new Map<string, string[]>(); // output that came before we knew the tab
  private n = 0;
  private libs: Promise<typeof import('./terminal-libs')> | null = null;
  private wired = false;
  /** A shell started ahead of time (see warm), waiting for the first tab to take it. */
  private warmP: Promise<Pty | null> | null = null;
  private warmId = '';
  /** Numbers for docs/terminal.md and the walk test: read-only, in memory only. */
  readonly stats = {
    openMs: [] as number[], latencyMs: [] as number[], libsMs: 0,
    /** What the active tab shows (and holds in scrollback), for tests: text, whether a full-screen program is on, and the size. */
    screen: () => {
      const t = this.inst.get(this.active())?.term;
      if (!t) return { text: '', top: 0, alt: false, cols: 0, rows: 0, selection: '' };
      const b = t.buffer.active; const lines: string[] = [];
      for (let y = 0; y < b.length; y++) lines.push(b.getLine(y)?.translateToString(true) ?? '');
      return { text: lines.join('\n'), top: b.viewportY, alt: b.type === 'alternate', cols: t.cols, rows: t.rows, selection: t.getSelection() };
    },
  };

  constructor() { Object.defineProperty(window, 'loomTermStats', { get: () => this.stats, configurable: true }); }

  /**
   * Starts the first shell and loads the terminal code while Loom is idle, so the first Control+` shows a prompt at once.
   * It costs one idle shell, and a new one is made each time a tab takes it. Off with localStorage 'loom.term.warm' = '0'.
   */
  warm(): void {
    const b = bridge();
    if (!b || this.warmP || ls.get('loom.term.warm') === '0') return;
    this.wire(b);
    this.libs ??= import('./terminal-libs');
    const cols = Math.max(40, Math.floor((window.innerWidth - 100) / 7.9)); const rows = Math.max(8, Math.floor((this.height() - 50) / 15.3));
    this.warmP = b.create({ cols, rows }).then((p) => { this.warmId = p.id; return p; }, () => null);
  }

  toggle(): void { if (this.open()) this.hide(); else this.show(); }
  show(): void {
    if (!this.available()) return;
    this.open.set(true);
    if (!this.tabs().length) this.newTab(); else this.focus();
  }
  hide(): void { this.open.set(false); this.maximized.set(false); this.searching.set(false); }

  newTab(): void {
    if (!this.available()) return;
    const id = `tab${++this.n}`;
    this.tabs.update((t) => [...t, { id, title: '', proc: '', state: 'starting' }]);
    this.inst.set(id, { drawn: 0, t0: 0, got: false, opened: performance.now() });
    this.open.set(true);
    this.active.set(id);
  }
  /** A new tab that runs one command as if typed (for example gh auth login, npm install), so the designer sees it work. */
  run(command: string): void {
    if (!this.available()) return;
    this.newTab();
    const i = this.inst.get(this.active());
    if (i) i.pendingIn = `${command}\r`;
  }
  select(id: string): void { this.active.set(id); this.searching.set(false); this.focus(); }
  next(by: number): void {
    const t = this.tabs(); if (t.length < 2) return;
    const i = t.findIndex((x) => x.id === this.active());
    this.select(t[(i + by + t.length) % t.length].id);
  }
  closeTab(id: string): void {
    const i = this.inst.get(id);
    if (i?.ptyId && !i.dead) void bridge()?.kill(i.ptyId);
    this.drop(id);
  }
  private drop(id: string): void {
    const i = this.inst.get(id);
    if (i?.ptyId) this.byPty.delete(i.ptyId);
    i?.term?.dispose();
    this.inst.delete(id);
    const rest = this.tabs().filter((t) => t.id !== id);
    this.tabs.set(rest);
    if (this.active() === id) this.active.set(rest[rest.length - 1]?.id ?? '');
    if (!rest.length) this.hide(); else this.focus();
  }
  focus(): void { setTimeout(() => this.inst.get(this.active())?.term?.focus(), 0); }
  setHeight(h: number): void { const v = Math.round(Math.min(Math.max(h, 140), Math.max(160, window.innerHeight - 160))); this.height.set(v); ls.set('loom.term.h', String(v)); }
  zoom(delta: number): void {
    const v = delta === 0 ? 13 : Math.min(24, Math.max(10, this.fontSize() + delta));
    this.fontSize.set(v); ls.set('loom.term.fs', String(v));
    for (const i of this.inst.values()) if (i.term) { i.term.options.fontSize = v; this.fitNow(i); }
  }
  label(t: Tab): string { return t.proc || t.title || 'Shell'; }

  /** The tab's element is on the page: build xterm in it and start the shell. */
  async mount(tabId: string, el: HTMLElement): Promise<void> {
    const i = this.inst.get(tabId); const b = bridge();
    if (!i || !b || i.term) return;
    i.el = el;
    this.wire(b);
    const t0 = performance.now();
    this.libs ??= import('./terminal-libs');
    const L = await this.libs;
    if (!this.inst.has(tabId)) return; // closed while loading
    if (!this.stats.libsMs) this.stats.libsMs = Math.round(performance.now() - t0);
    const term = new L.Terminal({
      fontFamily: FONT, fontSize: this.fontSize(), lineHeight: 1.18, letterSpacing: 0, theme: THEME, scrollback: 10000, cursorBlink: true,
      allowProposedApi: true, macOptionClickForcesSelection: true, minimumContrastRatio: 4, smoothScrollDuration: 0, scrollSensitivity: 1, fastScrollSensitivity: 5,
      rightClickSelectsWord: true, drawBoldTextInBrightColors: false, overviewRuler: { width: 0 },
    });
    i.term = term;
    i.fit = new L.FitAddon(); i.search = new L.SearchAddon();
    term.loadAddon(i.fit); term.loadAddon(i.search);
    term.loadAddon(new L.Unicode11Addon()); term.unicode.activeVersion = '11';
    term.loadAddon(new L.WebLinksAddon((_e, uri) => window.open(uri, '_blank')));
    term.open(el);
    try { const gl = new L.WebglAddon(); gl.onContextLoss(() => gl.dispose()); term.loadAddon(gl); } catch { /* the plain renderer is fine */ }
    this.fitNow(i);
    if (this.active() === tabId) term.focus(); // keys typed while the shell is still starting are kept and sent when it is up
    // Typing, paste and answers from the program all arrive here as one stream of text.
    term.onData((d) => {
      if (i.dead) { if (d === '\r') { term.reset(); void this.start(tabId); } return; }
      if (!i.ptyId) { i.pendingIn = (i.pendingIn ?? '') + d; return; }
      i.t0 = performance.now(); i.got = false; b.write(i.ptyId, d);
    });
    term.onResize(({ cols, rows }) => { if (i.ptyId && !i.dead) b.resize(i.ptyId, cols, rows); });
    term.attachCustomKeyEventHandler((e) => this.key(e, tabId));
    term.onTitleChange((title) => this.patch(tabId, { title }));
    term.onRender(() => this.rendered(i));
    new ResizeObserver(() => requestAnimationFrame(() => this.fitNow(i))).observe(el);
    await this.start(tabId);
    if (this.active() === tabId) term.focus();
  }

  private async start(tabId: string): Promise<void> {
    const i = this.inst.get(tabId); const b = bridge();
    if (!i?.term || !b) return;
    const term = i.term;
    i.ptyId = undefined; i.dead = false;
    try {
      const warm = this.warmP; this.warmP = null;
      let p = warm ? await warm : null;
      if (p && this.warmId === p.id) { this.warmId = ''; b.resize(p.id, term.cols, term.rows); setTimeout(() => this.warm(), 600); } else p = null; // the next tab is ready too // a warm shell that already ended is not used
      p ??= await b.create({ cols: term.cols, rows: term.rows });
      i.ptyId = p.id; i.dead = false; this.byPty.set(p.id, tabId);
      this.patch(tabId, { state: 'running', code: undefined });
      for (const d of this.early.get(p.id) ?? []) this.out(i, p.id, d);
      this.early.delete(p.id);
      if (i.pendingIn) { b.write(p.id, i.pendingIn); i.pendingIn = undefined; }
    } catch (e) {
      term.write(`\r\n${String((e as Error)?.message ?? e)}\r\n`);
      this.patch(tabId, { state: 'exited' }); i.dead = true;
    }
  }

  private wire(b: TermBridge): void {
    if (this.wired) return;
    this.wired = true;
    b.onData((pid, d) => {
      const tab = this.byPty.get(pid); const i = tab ? this.inst.get(tab) : undefined;
      if (i) this.out(i, pid, d); else this.early.set(pid, [...(this.early.get(pid) ?? []), d]);
    });
    b.onProc((pid, name) => { const t = this.byPty.get(pid); if (t) this.patch(t, { proc: name }); });
    b.onExit((pid, code) => {
      if (pid === this.warmId) { this.warmId = ''; this.early.delete(pid); return; } // the waiting shell ended; the next tab starts a new one
      const t = this.byPty.get(pid); const i = t ? this.inst.get(t) : undefined;
      if (!t || !i) return;
      this.byPty.delete(pid); i.dead = true;
      // Leaving the shell with `exit` closes the tab, like a terminal window does. A crash keeps it, with a way back.
      // Code 130 is what `exit` returns right after Control+C stopped a command, so it counts as a clean leave too.
      if (code === 0 || code === 130) this.drop(t);
      else { i.term?.write(`\r\n\x1b[2m[Process exited with code ${code}. Press Enter to start a new shell.]\x1b[0m`); this.patch(t, { state: 'exited', code }); }
    });
  }

  /** Output from the shell into xterm; tell the main process how much was drawn so a noisy program is slowed, not the window. */
  private out(i: Inst, pid: string, d: string): void {
    i.got = true;
    i.term?.write(d, () => {
      i.drawn += d.length;
      if (i.drawn >= 32768) this.ackNow(i, pid);
      else if (!i.ackT) i.ackT = setTimeout(() => this.ackNow(i, pid), 40) as unknown as number;
    });
  }
  private ackNow(i: Inst, pid: string): void {
    if (i.ackT) { clearTimeout(i.ackT); i.ackT = 0; }
    if (i.drawn) { bridge()?.ack(pid, i.drawn); i.drawn = 0; }
  }

  private rendered(i: Inst): void {
    if (i.opened) { const ms = Math.round(performance.now() - i.opened); if (i.got) { this.stats.openMs.push(ms); i.opened = 0; } }
    if (i.t0 && i.got) { this.stats.latencyMs.push(+(performance.now() - i.t0).toFixed(1)); i.t0 = 0; if (this.stats.latencyMs.length > 200) this.stats.latencyMs.shift(); }
  }
  private fitNow(i: Inst): void { if (i.el && i.el.clientWidth > 40 && i.el.clientHeight > 20) { try { i.fit?.fit(); } catch { /* not laid out yet */ } } }
  private patch(id: string, p: Partial<Tab>): void { this.tabs.update((t) => t.map((x) => (x.id === id ? { ...x, ...p } : x))); }

  // Search inside the output.
  find(q: string, back = false): boolean {
    const s = this.inst.get(this.active())?.search;
    if (!s || !q) return false;
    const o = { caseSensitive: false, decorations: { matchBackground: '#fde68a', activeMatchBackground: '#fbbf24', matchOverviewRuler: '#fbbf24', activeMatchColorOverviewRuler: '#f59e0b' } };
    return back ? s.findPrevious(q, o) : s.findNext(q, o);
  }
  closeSearch(): void { this.inst.get(this.active())?.search?.clearDecorations(); this.searching.set(false); this.focus(); }

  /** Keys the terminal itself uses. Returning false keeps them from the shell. */
  private key(e: KeyboardEvent, tabId: string): boolean {
    if (e.type !== 'keydown') return true;
    const i = this.inst.get(tabId); const send = (s: string) => { e.preventDefault(); if (i?.ptyId && !i.dead) bridge()?.write(i.ptyId, s); return false; };
    const act = (fn: () => void) => { e.preventDefault(); fn(); return false; };
    if (e.ctrlKey && e.key === '`') return false; // the window's own shortcut closes the dock
    if (e.shiftKey && e.key === 'Enter') return send('\x1b\r'); // a new line without sending, as Claude Code expects
    if (e.metaKey && !e.ctrlKey && !e.altKey) {
      if (/^[1-9]$/.test(e.key)) return act(() => { const t = this.tabs()[Number(e.key) - 1]; if (t) this.select(t.id); });
      switch (e.key) {
        case 't': return act(() => this.newTab());
        case 'w': return act(() => this.closeTab(this.active())); // the tab the person sees, even if focus has not moved yet
        case 'k': return act(() => this.inst.get(this.active())?.term?.clear());
        case 'f': return act(() => this.searching.set(true));
        case '=': case '+': return act(() => this.zoom(1));
        case '-': return act(() => this.zoom(-1));
        case '0': return act(() => this.zoom(0));
        case 'ArrowLeft': return send('\x01');
        case 'ArrowRight': return send('\x05');
        case 'Backspace': return send('\x15');
        case ']': if (e.shiftKey) return act(() => this.next(1)); break;
        case '[': if (e.shiftKey) return act(() => this.next(-1)); break;
      }
    }
    if (e.altKey && !e.metaKey && !e.ctrlKey) {
      if (e.key === 'ArrowLeft') return send('\x1bb');
      if (e.key === 'ArrowRight') return send('\x1bf');
      if (e.key === 'Backspace') return send('\x17');
    }
    return true;
  }
}
