import type { RuleEvent } from './api';

type Outcome = RuleEvent['outcome'];

export const outcomeLabels: Record<Outcome, string> = {
  DELETED: 'Deleted',
  SKIPPED: 'Skipped',
  READ_FAILED: 'Read failed',
  DELETE_FAILED: 'Delete failed',
};

export function outcomeClass(outcome: Outcome) {
  if (outcome === 'DELETED') return 'completed';
  if (outcome === 'SKIPPED') return '';
  return 'failed';
}
