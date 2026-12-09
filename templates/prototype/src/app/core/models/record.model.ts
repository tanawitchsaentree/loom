// The template's one sample entity. Rename it to your domain's main object (a claim, a policy,
// an order) when you build your first real screen; keep the shape idea: an id people quote,
// a status that drives colour, and plain fields that cards and tables show.
export type RecordStatus = 'draft' | 'open' | 'in-review' | 'done' | 'blocked';

export interface SampleRecord {
  id: string;
  /** What people quote in conversation, e.g. "REF-0001". */
  reference: string;
  title: string;
  /** A team or desk, never a person's name (mock data rule). */
  team: string;
  status: RecordStatus;
  /** ISO date (YYYY-MM-DD). Shown through AppDatePipe as DD-MM-YYYY. */
  createdOn: string;
  amount: number;
  currency: string;
  notes: string;
}
