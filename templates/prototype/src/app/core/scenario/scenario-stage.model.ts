// A Stage is a page that a ticket AC can drive after it lands there: open a modal, prefill a
// form. The page registers itself as the first line of ngOnInit (audit:stage-pattern), and a
// PostLandHook names what to do. Add one interface per page that needs it, and one hook kind per
// action; audit:stage-pattern finds every `export interface ...Stage` here on its own.

export type StagePage = 'record-detail';

export type PostLandHook = { kind: 'none' } | { kind: 'record-detail.openEdit' };

export interface RecordDetailStage {
  readonly page: 'record-detail';
  readonly recordId?: string;
  openEditAuto(): Promise<void>;
}

export type Stage = RecordDetailStage;
