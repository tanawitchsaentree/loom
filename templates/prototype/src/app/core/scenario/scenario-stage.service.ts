import { ApplicationRef, Injectable, inject } from '@angular/core';
import { Subject, catchError, filter, firstValueFrom, of, take, timeout } from 'rxjs';

import { PostLandHook, RecordDetailStage, Stage, StagePage } from './scenario-stage.model';

const STAGE_READY_TIMEOUT_MS = 4000;

// Keyed by page and record id, so two views of different records never collide.
const keyOf = (page: StagePage, id?: string): string => (id ? `${page}::${id}` : page);
const stageKey = (s: Stage): string => keyOf(s.page, s.recordId);

/** Runs a ticket AC's post-land hooks against the page that registered itself. */
@Injectable({ providedIn: 'root' })
export class ScenarioStageService {
  private readonly appRef = inject(ApplicationRef);
  private readonly stages = new Map<string, Stage>();
  private readonly ready$ = new Subject<string>();

  register(stage: Stage): () => void {
    const key = stageKey(stage);
    this.stages.set(key, stage);
    this.ready$.next(key);
    return () => {
      if (this.stages.get(key) === stage) this.stages.delete(key);
    };
  }

  async run(hooks: PostLandHook[] | undefined, recordId?: string): Promise<void> {
    if (!hooks?.length) return;
    await firstValueFrom(this.appRef.isStable.pipe(filter(Boolean), take(1)));
    for (const hook of hooks) {
      try {
        await this.execute(hook, recordId);
      } catch (err) {
        console.warn('[ScenarioStage] hook failed:', hook, err);
      }
      await new Promise(r => setTimeout(r, 50));
    }
  }

  private async waitFor<T extends Stage>(page: StagePage, id?: string): Promise<T | null> {
    const key = keyOf(page, id);
    const existing = this.stages.get(key);
    if (existing) return existing as T;
    const got = await firstValueFrom(
      this.ready$.pipe(
        filter(k => k === key),
        take(1),
        timeout(STAGE_READY_TIMEOUT_MS),
        catchError(() => of(null))
      )
    );
    return got ? ((this.stages.get(key) as T) ?? null) : null;
  }

  private async execute(hook: PostLandHook, recordId?: string): Promise<void> {
    switch (hook.kind) {
      case 'none':
        return;
      case 'record-detail.openEdit': {
        const s = await this.waitFor<RecordDetailStage>('record-detail', recordId);
        if (s) await s.openEditAuto();
        return;
      }
    }
  }
}
