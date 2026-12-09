// Labels and tones for statuses. Colour comes only from the tone (StatusChipComponent maps
// tone to tokens in styles/_status-tokens.scss), never from a hex in a feature.
import { RecordStatus } from '../models/record.model';
import { StatusTone } from '../../shared/components/status-chip/status-chip.component';

export const RECORD_STATUS: Record<RecordStatus, { label: string; tone: StatusTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  open: { label: 'Open', tone: 'info' },
  'in-review': { label: 'In review', tone: 'warning' },
  done: { label: 'Done', tone: 'success' },
  blocked: { label: 'Blocked', tone: 'danger' }
};

/** For dropdowns: every status in display order. */
export const RECORD_STATUS_OPTIONS = (Object.keys(RECORD_STATUS) as RecordStatus[]).map(value => ({
  value,
  label: RECORD_STATUS[value].label
}));
