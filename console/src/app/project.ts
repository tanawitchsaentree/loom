import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { type OwnersConfig, setOwners } from './owners';
import type { StreamConfig } from './streams';

// The project's settings (electron/project-config.cjs: loom.project.json + loom.project.local.json), as the
// window needs them. Every screen draws from this instead of fixed values: which pages exist, the shared
// link, personas, the Figma Kit, the real app. A project without the file gets generic defaults.

export type Page = 'today' | 'tickets' | 'screens' | 'preview' | 'compare' | 'workspace' | 'sync' | 'figma' | 'learn' | 'cost' | 'doctor';
export interface Persona { id: string; name: string; role?: string }
export interface Project {
  found: boolean;
  problems: string[];
  name: string;
  sharedLink: string;
  /** The page Preview opens on (loom.project.json firstPage), else '/'. */
  firstPage?: string;
  defaultTicket: string;
  ticketKey: string;
  personas: Persona[];
  devPorts: number[];
  ui: { pages: Page[]; previewSources: ('main' | 'local' | 'ideas')[] };
  figma: { kit: string; kitName: string; files?: { key: string; name: string; from: string }[] };
  realApp: { name: string; url: string } | null;
  owners?: OwnersConfig;
  streams?: StreamConfig[];
  /** What Loom worked out from the repo itself (electron/project-detect.cjs), in plain words. */
  detected?: { framework: string; designSystem: string[]; evidence: string[]; routes: number; ms: number; loomChecks?: boolean } | null;
}

const ALL: Page[] = ['today', 'tickets', 'screens', 'preview', 'compare', 'workspace', 'sync', 'figma', 'learn', 'cost', 'doctor'];
export const EMPTY_PROJECT: Project = {
  found: false, problems: [], name: '', sharedLink: '', defaultTicket: '', ticketKey: '[A-Z][A-Z0-9]+-\\d+',
  personas: [], devPorts: [4200], ui: { pages: ALL, previewSources: ['main', 'local', 'ideas'] }, figma: { kit: '', kitName: '' }, realApp: null,
};

interface Bridge { get(): Promise<Project>; onChange(cb: () => void): () => void; saveDetected?(): Promise<{ written: boolean; file?: string; reason?: string }>; setKit?(key: string, name: string): Promise<{ written: boolean; reason?: string }>; installChecks?(): Promise<{ ok: boolean; done: string[] }> }
const bridge = (): Bridge | undefined => (window as unknown as { loom?: { project?: Bridge } }).loom?.project;

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly zone = inject(NgZone);
  readonly project = signal<Project>(EMPTY_PROJECT);
  /** Pages this project has: the project's list, minus pages with nothing behind them (Figma without a Kit, Compare without a real app). */
  readonly pages = computed<Set<Page>>(() => {
    const p = this.project();
    const listed = new Set<Page>((p.ui?.pages?.length ? p.ui.pages : ALL).filter((x) => ALL.includes(x)));
    // Figma shows when there is a Kit, or linked files to pick one from (2026-12-11).
    if (!p.figma.kit && !p.figma.files?.length) listed.delete('figma');
    else if (!p.figma.kit) listed.add('figma');
    return listed;
  });
  /** A ticket key without its project prefix, for tight places (22395 for BMPCC-22395). */
  readonly short = (key: string | null | undefined): string => String(key ?? '').replace(/^[A-Z][A-Z0-9]*-/, '');

  constructor() {
    void this.load();
    bridge()?.onChange(() => this.zone.run(() => void this.load()));
  }
  /** Save what Loom detected as the repo's loom.project.json (refused when the file exists). */
  saveDetected(): Promise<{ written: boolean; file?: string; reason?: string }> {
    return bridge()?.saveDetected?.() ?? Promise.resolve({ written: false, reason: 'Not available here.' });
  }
  /** Put Loom's own checks (scan, escape hatches, where) into the repo. */
  installChecks(): Promise<{ ok: boolean; done: string[] }> {
    return bridge()?.installChecks?.() ?? Promise.resolve({ ok: false, done: ['Not available here.'] });
  }
  /** Make a linked Figma file the Kit. */
  setKit(key: string, name: string): Promise<{ written: boolean; reason?: string }> {
    return bridge()?.setKit?.(key, name) ?? Promise.resolve({ written: false, reason: 'Not available here.' });
  }
  async load(): Promise<void> {
    const p = await bridge()?.get();
    if (!p) return;
    setOwners(p.owners, p.sharedLink);
    this.project.set({ ...EMPTY_PROJECT, ...p, ui: { ...EMPTY_PROJECT.ui, ...(p.ui ?? {}) }, figma: { ...EMPTY_PROJECT.figma, ...(p.figma ?? {}) } });
  }
}
