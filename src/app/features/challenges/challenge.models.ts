export type ChallengeMetric =
  'tasks' | 'focus' | 'xp' | 'days' | 'goals' | 'checkpoints' | 'manual';
export interface ChallengeFields {
  title: string;
  description: string;
  personalReward: string;
  metric: ChallengeMetric;
  target?: number;
  manualMode?: 'simple' | 'measurable';
  manualUnit?: string;
  startDate: string;
  deadline: string;
}
export interface Challenge extends ChallengeFields {
  target: number;
  manualLegacy?: boolean;
  id: string;
  editVersion: string;
  status: 'upcoming' | 'active' | 'completed' | 'expired' | 'cancelled';
  progress: number;
  tier: 'personal' | 'bronze' | 'silver' | 'gold';
  prospectiveFreezes: number;
  earnedFreezes?: number;
  locked: boolean;
  restored: boolean;
  completedAt: string | null;
}
export function simpleManual(row: Pick<Challenge, 'metric' | 'manualMode'>) {
  return row.metric === 'manual' && row.manualMode !== 'measurable';
}
export function challengeCounter(row: Challenge) {
  if (simpleManual(row)) return row.status === 'completed' ? 'Completed' : 'Not completed';
  const n = (v: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(v);
  return `${n(row.progress)} / ${n(row.target)}${row.metric === 'manual' ? ' ' + (row.manualUnit ?? '') : ''}`;
}
export interface ChallengePolicy {
  version: string;
  timezone: string;
  thresholds: Record<string, number[]>;
  templates: { id: string; title: string; metric: ChallengeMetric; target: number }[];
}
export interface ChallengePage {
  items: Challenge[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface RewardPage {
  pendingPenaltyXp?: number;
  balance: number;
  reconciliationPending: boolean;
  items: {
    id: string;
    rewardType: string;
    amount: number;
    at: string;
    date: string | null;
    source: string;
    kind: string;
    remainingXp?: number;
    paidXp?: number;
    paidFreeze?: number;
  }[];
  pagination: ChallengePage['pagination'];
}
export interface RewardPayments {
  items: { id: string; at: string; amount: number; rewardType: string }[];
  pagination: ChallengePage['pagination'];
}
export function challengeCountdown(
  row: Pick<Challenge, 'status' | 'startDate' | 'deadline'>,
  today: string,
) {
  const n = Math.round(
    (Date.parse(row.status === 'upcoming' ? row.startDate : row.deadline) - Date.parse(today)) /
      86400000,
  );
  if (row.status === 'upcoming')
    return n <= 0 ? 'Starts today' : `Starts in ${n} ${n === 1 ? 'day' : 'days'}`;
  return n < 0
    ? 'Deadline passed'
    : n === 0
      ? 'Due today'
      : `${n} ${n === 1 ? 'day' : 'days'} left`;
}
export const CHALLENGE_LABELS: Record<ChallengeMetric, string> = {
  tasks: 'Completed tasks',
  focus: 'Focus hours',
  xp: 'Earned XP',
  days: 'Consecutive active days',
  goals: 'Validated goals',
  checkpoints: 'Validated checkpoints',
  manual: 'Manual challenge',
};
export const CHALLENGE_ICONS: Record<ChallengeMetric, string> = {
  tasks: 'check',
  focus: 'clock',
  xp: 'bolt',
  days: 'flame',
  goals: 'target',
  checkpoints: 'roadmap',
  manual: 'flag',
};
export function rewardPreview(
  policy: ChallengePolicy | null,
  metric: ChallengeMetric,
  target: number,
) {
  const thresholds = policy?.thresholds[metric] ?? [],
    freezes = thresholds.filter((t) => target >= t).length;
  return {
    tier: ['Personal', 'Bronze', 'Silver', 'Gold'][freezes],
    freezes,
    next: thresholds[freezes] ?? null,
  };
}
