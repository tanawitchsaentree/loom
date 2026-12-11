import { Injectable, computed, inject, signal } from '@angular/core';
import { ProjectService } from './project';

// How the designer really works (asked from the prototype sessions, 2026-11-26, docs/real-flow.md):
// several streams at once, each with its own Claude session, started from a screenshot, a link or
// one line, checked on localhost or in Figma. A stream's activity comes from real git commits.

export interface Stream {
  id: string;
  name: string;
  where: string;
  /** The Claude Code session working on it today (named in that session's ListAgents row). */
  session: string | null;
  /** The Claude room this stream talks in (chat-data ROOMS). */
  room: string | null;
  check: { label: string; url: string };
  /** Files that belong to this stream (paths in the prototype repo). */
  paths: RegExp | null;
}

/** The project's work streams (loom.project.json "streams"): paths are patterns over the repo's files. */
export interface StreamConfig extends Omit<Stream, 'paths'> { paths: string | null }
export function streamsFrom(list: StreamConfig[] | undefined): Stream[] {
  const out = (list ?? []).map((x) => { let paths: RegExp | null = null; try { paths = x.paths ? new RegExp(x.paths) : null; } catch { paths = null; } return { ...x, paths }; });
  // Without streams, one stream holds everything, so Today still shows the work.
  return out.length ? out : [{ id: 'all', name: 'All work', where: 'The prototype', session: null, room: null, check: { label: 'Open in Preview', url: '#/preview' }, paths: null }];
}

export interface Commit { sha: string; date: string; subject: string; files: string[] }
export interface RepoStatus { repo: string; deployedAt: string | null; headAt: string | null; commits: Commit[] }

export interface StreamView extends Stream {
  commits: Commit[];
  today: number;
  last: Commit | null;
}

/** First sentence of a commit, without the "feat:" prefix: what a person reads. */
export function headline(subject: string): { kind: string; text: string } {
  const m = subject.match(/^(\w+)(\([^)]*\))?:\s*(.*)$/);
  const kind = m ? ({ feat: 'New', fix: 'Fix', docs: 'Docs', style: 'Look', wip: 'In progress', chore: 'Tidy' } as Record<string, string>)[m[1]] ?? m[1] : '';
  const body = m ? m[3] : subject;
  const first = body.split(/(?<=\.)\s/)[0];
  return { kind, text: first.length > 140 ? `${first.slice(0, 138)}…` : first };
}

@Injectable({ providedIn: 'root' })
export class RepoService {
  private readonly projectSvc = inject(ProjectService);
  readonly status = signal<RepoStatus | null>(null);
  readonly error = signal<string | null>(null);

  readonly streams = computed<StreamView[]>(() => {
    const commits = (this.status()?.commits ?? []).filter((c) => !/^Merge /.test(c.subject));
    const today = new Date().toDateString();
    const claimed = new Set<string>();
    return streamsFrom(this.projectSvc.project().streams).map((s) => {
      const mine = commits.filter((c) => {
        if (claimed.has(c.sha)) return false;
        // A commit belongs to the stream that owns most of its files; the last stream takes the rest.
        const hit = s.paths ? c.files.filter((f) => s.paths!.test(f)).length * 2 > c.files.length : true;
        if (hit) claimed.add(c.sha);
        return hit;
      });
      return { ...s, commits: mine, today: mine.filter((c) => new Date(c.date).toDateString() === today).length, last: mine[0] ?? null };
    });
  });

  /** Commits made after the shared link was last deployed: nobody but the designer has seen them. */
  readonly unshared = computed(() => {
    const s = this.status();
    if (!s?.deployedAt) return null;
    const at = new Date(s.deployedAt).getTime();
    return s.commits.filter((c) => new Date(c.date).getTime() > at && !/^Merge /.test(c.subject)).length;
  });

  async load(): Promise<void> {
    const bridge = (window as unknown as { loom?: { repoStatus?: () => Promise<RepoStatus> } }).loom;
    if (!bridge?.repoStatus) {
      this.error.set('Opens inside the Loom app.');
      return;
    }
    try {
      this.status.set(await bridge.repoStatus());
    } catch (e) {
      this.error.set(`Could not read the prototype repo. ${e instanceof Error ? e.message : ''}`);
    }
  }
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  const h = Math.round(ms / 36e5);
  if (h < 1) return 'just now';
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
