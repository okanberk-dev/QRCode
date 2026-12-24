import { getFeedbackStatusChips, type FeedbackStatusSource } from '@/components/dashboard/feedbacks/FeedbackStatusChips';

const TONE: Record<string, string> = {
  replied: 'text-pn-positive',
  pending: 'text-pn-warn',
  flagged: 'text-pn-negative',
  ai: 'text-pn-ink',
  'needs-reply': 'text-pn-negative',
};

export interface FeedbackStatusWord {
  key: string;
  label: string;
  className: string;
}

/** The states of a review as coloured words, the most important first. */
export function feedbackStatuses(feedback: FeedbackStatusSource, isTr: boolean): FeedbackStatusWord[] {
  return getFeedbackStatusChips(feedback, isTr).map((chip) => ({
    key: chip.key,
    label: chip.label,
    className: TONE[chip.key] ?? 'text-pn-muted',
  }));
}
