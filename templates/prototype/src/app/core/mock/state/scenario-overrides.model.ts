// The one way a ticket AC changes the mock world (PROJECT.md "ScenarioOverrides").
// When you add a field: apply it in MockStateService.apply(), mirror it in
// scripts/audit-ac-logic.mjs simulate(), document it in PROJECT.md and bump schema-version there.
import { RecordStatus, SampleRecord } from '../../models/record.model';

export interface ScenarioOverrides {
  /** Set the status of existing records by id. */
  recordStatuses?: Record<string, RecordStatus>;
  /** Merge fields into one record. */
  recordPatch?: { id: string; patch: Partial<SampleRecord> };
  /** Add records (deduped by id). */
  recordsAppend?: SampleRecord[];
  /** Start with no records at all, to show the empty state. */
  empty?: boolean;
  /** Persona id from personas.json. Runtime only: the audit skips it. */
  activePersona?: string;
}
