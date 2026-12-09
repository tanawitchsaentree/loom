// A ticket as a runnable spec: every acceptance criterion (AC) says how to set the mock state,
// where to go and what you should see. Files live in public/tickets/<key>.json (empty in the
// template). The full schema and the conversion steps are in PROJECT.md.
import { ScenarioOverrides } from '../mock/state/scenario-overrides.model';
import { PostLandHook } from '../scenario/scenario-stage.model';

export type BuildStatus = 'done' | 'partial' | 'todo';

export interface TicketAc {
  id: string;
  statement: string;
  plainStatement?: string;
  page: string;
  buildStatus: BuildStatus;
  setup: { description: string; preconditions: string[]; stateOverrides: ScenarioOverrides };
  expectedUI: { description: string; visualCues: string[] };
  /** Machine-checkable outcome, asserted by scripts/audit-ac-logic.mjs. */
  expectedOutcome?: Record<string, unknown>;
  howToTest: { route: string; trigger: string; expectedResult: string };
  /** What the page does by itself after Apply lands on the route (open a modal, ...). */
  postLand?: PostLandHook[];
}

export interface DevTicket {
  ticketId: string;
  module: string;
  title: string;
  /** The record id the ticket is about (state inspector header, default route). */
  targetRecord?: string;
  pages: string[];
  walkthroughSteps: string[];
  acceptanceCriteria: TicketAc[];
}

export interface TicketIndexEntry {
  ticketId: string;
  file: string;
  title: string;
}
