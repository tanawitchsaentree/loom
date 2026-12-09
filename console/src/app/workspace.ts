import { Injectable, computed, signal } from '@angular/core';

// Read-only view of the prototype's /workspace data (claim-management public/workspace/*.json).
// Shapes copied from claim-management src/app/core/models/workspace.model.ts (owner: the prototype
// session; it promised to message Loom before changing them, 2026-11-26). Loom never writes these
// files: freeze, propose, merge and announce stay with the workspace scripts.

export type WsVersionStatus = 'Draft' | 'Presented' | 'Final' | 'Superseded';

export interface WsDesignNote {
  id: string;
  kind: 'assumed' | 'added' | 'open';
  text: string;
  why?: string;
  acs?: string[];
  askWho?: string;
  status: 'waiting' | 'confirmed' | 'rejected';
  decidedBy?: string;
  decidedAt?: string;
  /** Claude's call while the note waits for a person (ticket schema v2.9). Never unblocks Final. */
  provisional?: { choice: string; why: string; by: 'Claude'; at: string; builtIn?: string[] };
}
export interface WsAc { id: string; statement: string; buildStatus: 'done' | 'partial' | 'todo'; deviation: boolean; route: string }
export interface WsPrototype { file: string; title: string; module: string; route: string | null; acs: WsAc[]; designNotes: WsDesignNote[]; aheadOfTicket: boolean }
export interface WsCommit { sha: string; date: string; subject: string; kind?: string; headline?: string; bulk?: number }
export interface WsShot { ac: string; file: string; md5: string; flagged: boolean }
export interface WsShotSet { takenAt: string; acs: WsShot[] }
export interface WsRepoEntry { prototype: WsPrototype | null; commitCount: number; lastChange: string | null; commits: WsCommit[]; shots?: Record<string, WsShotSet> }
export interface WsVersion {
  ticket: string; version: number; status: WsVersionStatus; summary: string; commit: string; tag: string; date: string;
  decidedBy: string | null; path: string; published: boolean; supersededBy: number | null; changesSince?: WsCommit[];
}
export interface WsProposal {
  id: string; ticket: string; title: string; source: string | null; status: 'open' | 'merged' | 'rejected';
  createdAt: string; decidedBy: string | null; reason: string | null; mergedInto: number | null; branch?: string; ideasPath?: string; published?: boolean;
}
export interface WsData { generatedAt: string; head: string; repo: Record<string, WsRepoEntry>; versions: WsVersion[]; proposals: WsProposal[]; problems: string[] }
// Only the Jira fields Loom shows. No person names: jira.json is company data and stays on this machine.
export interface WsIssue { key: string; type: string; title: string; status: string | null; team?: string | null; sprints: { name: string | null; state: string | null }[] }
export interface WsOpenPoint {
  no: string | null; context?: string; topic: string; openPoint: string; status: string; priority: 'High' | 'Medium' | 'Low' | null;
  sprint?: string; epics?: string[]; uxTickets: string[]; ticketNote?: string; figma?: string[]; resolution: string; comment?: string;
}
export interface WsJira { takenAt: string; issues: WsIssue[]; openPoints?: { pi: string; url: string; editedAt?: string; rows: WsOpenPoint[] }[] }

/** One open point of the PI plan, joined with Jira and with where its UX ticket stands in the prototype. */
export interface PlanPoint extends WsOpenPoint {
  index: number;
  ux: { key: string; title: string; status: string | null; ticket: TicketView | null }[];
  epic: { key: string; title: string; status: string | null }[];
}

/** Ticket titles say who and where before what; drop that so the list says what. */
export function cleanTitle(t: string): string {
  return t
    .replace(/^\s*\[(FE|BE)\]\s*/i, '')
    .replace(/^\s*\[(UI\/UX|UX\/UI|AIDLC)\]\s*(support is required to\s*)?/i, '')
    .replace(/^\s*(UI\/UX|UX\/UI)\s*(QA Fixes)?\s*[-:]\s*(Design for\s*)?/i, '')
    .replace(/^\s*Figma Design\s*-\s*/i, '')
    .replace(/^\s*Claims Commercial\s*-\s*(Baseline\s*-\s*)?/i, '')
    .replace(/:\s*(UX\/UI|UI\/UX) design \(Figma\)(\s*for\s*)?/i, (m, _a, f) => (f ? ' for ' : ''))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

interface Bridge { workspace: () => Promise<{ repo: string; files: Record<string, { json: unknown; changedAt: string }>; missing: string[] }> }

/** One ticket as a designer needs it: where it stands, what needs a decision, which versions exist. */
export interface TicketView {
  key: string;
  title: string;
  module: string;
  file: string;
  jira: WsIssue | null;
  acsDone: number;
  acsTotal: number;
  notesWaiting: WsDesignNote[];
  /** Assumed and open notes still waiting: proto:version refuses Final while any exist. */
  blocking: WsDesignNote[];
  notesDecided: WsDesignNote[];
  ideasOpen: WsProposal[];
  ideasDecided: WsProposal[];
  openPoints: WsOpenPoint[];
  versions: WsVersion[];
  latest: WsVersion | null;
  final: WsVersion | null;
  lastChange: string | null;
  commits: WsCommit[];
  route: string | null;
  shots: Record<string, WsShotSet>;
  acs: WsAc[];
}

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  readonly data = signal<WsData | null>(null);
  readonly jira = signal<WsJira | null>(null);
  readonly repo = signal('');
  readonly takenAt = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);

  /** The PI plan (Confluence UI/UX Alignment Open Points), as the workspace synced it. Read only. */
  readonly plan = computed(() => {
    const page = this.jira()?.openPoints?.[0];
    if (!page) return null;
    const issues = new Map((this.jira()?.issues ?? []).map((i) => [i.key, i]));
    const tickets = new Map(this.tickets().map((t) => [t.key, t]));
    const points: PlanPoint[] = page.rows.map((r, index) => ({
      ...r, index,
      ux: (r.uxTickets ?? []).map((k) => ({ key: k, title: cleanTitle(issues.get(k)?.title ?? tickets.get(k)?.title ?? k), status: issues.get(k)?.status ?? null, ticket: tickets.get(k) ?? null })),
      epic: (r.epics ?? []).map((k) => ({ key: k, title: cleanTitle(issues.get(k)?.title ?? k), status: issues.get(k)?.status ?? null })),
    }));
    return { pi: page.pi, url: page.url, editedAt: page.editedAt ?? null, points };
  });
  /** Every ticket key the plan names, so the rest can be shown apart. */
  readonly planKeys = computed(() => new Set((this.plan()?.points ?? []).flatMap((p) => p.ux.map((u) => u.key))));

  readonly tickets = computed<TicketView[]>(() => {
    const d = this.data();
    if (!d) return [];
    const issues = new Map((this.jira()?.issues ?? []).map((i) => [i.key, { key: i.key, type: i.type, title: i.title, status: i.status, team: i.team, sprints: i.sprints } as WsIssue]));
    const points = (this.jira()?.openPoints ?? []).flatMap((p) => p.rows);
    return Object.entries(d.repo)
      .filter(([, r]) => !!r.prototype)
      .map(([key, r]) => {
        const p = r.prototype!;
        const versions = d.versions.filter((v) => v.ticket === key).sort((a, b) => b.version - a.version);
        const ideas = d.proposals.filter((x) => x.ticket === key);
        return {
          key, title: p.title, module: p.module, file: p.file, jira: issues.get(key) ?? null,
          acsDone: p.acs.filter((a) => a.buildStatus === 'done').length, acsTotal: p.acs.length,
          notesWaiting: p.designNotes.filter((n) => n.status === 'waiting'),
          blocking: p.designNotes.filter((n) => n.status === 'waiting' && n.kind !== 'added'),
          notesDecided: p.designNotes.filter((n) => n.status !== 'waiting'),
          ideasOpen: ideas.filter((x) => x.status === 'open'), ideasDecided: ideas.filter((x) => x.status !== 'open'),
          openPoints: points.filter((o) => o.uxTickets.includes(key)),
          versions, latest: versions[0] ?? null, final: versions.find((v) => v.status === 'Final') ?? null,
          lastChange: r.lastChange, commits: r.commits.filter((c) => !c.bulk).slice(0, 8), route: p.route,
          shots: r.shots ?? {}, acs: p.acs,
        };
      })
      .sort((a, b) => (b.lastChange ?? '').localeCompare(a.lastChange ?? ''));
  });

  private readonly pics = new Map<string, Promise<string | null>>();
  /** One case picture, read through the app (never a file path in the page). */
  picture(ticket: string, set: string, file: string): Promise<string | null> {
    const key = `${ticket}/${set}/${file}`;
    if (!this.pics.has(key)) {
      const bridge = (window as unknown as { loom?: { shot?: (a: string, b: string, c: string) => Promise<string> } }).loom;
      this.pics.set(key, bridge?.shot ? bridge.shot(ticket, set, file).catch(() => null) : Promise.resolve(null));
    }
    return this.pics.get(key)!;
  }

  async load(): Promise<void> {
    const bridge = (window as unknown as { loom?: Bridge }).loom;
    if (!bridge?.workspace) {
      this.error.set('The workspace opens inside the Loom app.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await bridge.workspace();
      this.repo.set(res.repo);
      if (!res.files['data']) {
        this.error.set(res.repo ? `No ticket data in ${res.repo} yet. Run npm install && npm run workspace:sync there once.` : 'No prototype folder picked yet. Set it up on Today.');
        this.data.set(null);
      } else {
        // Versions and ideas come from the registry itself (versions.json): Freeze, Propose, Merge and
        // Reject write it at once, while data.json only catches up at the next workspace sync.
        const reg = res.files['versions']?.json as { versions?: WsData['versions']; proposals?: WsData['proposals'] } | undefined;
        const d = res.files['data'].json as WsData;
        this.data.set(reg ? { ...d, versions: reg.versions ?? d.versions, proposals: reg.proposals ?? d.proposals } : d);
        this.takenAt.set((res.files['data'].json as WsData).generatedAt);
      }
      this.jira.set((res.files['jira']?.json as WsJira) ?? null);
    } catch (e) {
      this.error.set(`Could not read the workspace. ${e instanceof Error ? e.message : ''}`);
    } finally {
      this.loading.set(false);
    }
  }
}

/** The one line a designer reads first: where this ticket stands. */
export function standing(t: TicketView): { text: string; tone: 'ok' | 'wait' | 'none' } {
  if (t.final) {
    const since = t.final.changesSince?.length ?? 0;
    return { text: `v${t.final.version} agreed (Final). Dev builds from this.${since ? ` ${since} changes since, on the main link only.` : ''}`, tone: 'ok' };
  }
  if (t.latest) return { text: `v${t.latest.version} saved, ${t.latest.status}. Not agreed yet.`, tone: 'wait' };
  return { text: 'No agreed version yet. Dev has nothing to build from.', tone: 'none' };
}

/** The workspace's own commands, exactly as docs/ux/prototype-versions.md writes them. */
export const COMMANDS = {
  freeze: (key: string, status: 'Presented' | 'Final') =>
    `npm run proto:version -- freeze ${key} --summary "<what this version is>" --status ${status}${status === 'Final' ? ' --decided-by "<who agreed>"' : ''}`,
  build: (key: string, n: number) => `node scripts/version-build.mjs ${key} ${n} --publish`,
  announce: (key: string, n: number) => `npm run proto:announce -- ${key} ${n}`,
  propose: (key: string) => `npm run proto:version -- propose ${key} "<idea>" --source "<who asked>"`,
  sync: () => 'npm run workspace:sync',
  merge: (id: string) => `npm run proto:version -- merge ${id}`,
  reject: (id: string) => `npm run proto:version -- reject ${id} --reason "<why not>"`,
  /** No command exists for this: the note's status is edited in the ticket file. */
  decideNote: (file: string, id: string) => `Edit public/tickets/${file}: designNotes "${id}" status to confirmed or rejected, with decidedBy and decidedAt`,
};
