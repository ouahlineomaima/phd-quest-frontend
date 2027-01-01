import type {
  CelebrationPreferences,
  ReminderSoundPreferences,
} from '../../core/services/celebrations';
import {
  researchDate,
  researchDuration,
  researchNumber,
} from '../../shared/formatting/research-format';
export type Metric = 'xp' | 'tasks' | 'focus' | 'streak' | 'goals';
export const METRICS = [
  { value: 'xp', label: 'XP' },
  { value: 'tasks', label: 'Completed tasks' },
  { value: 'focus', label: 'Focus time' },
  { value: 'streak', label: 'Longest streak' },
  { value: 'goals', label: 'Validated goals' },
] as const;
export interface Page<T> {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasPrevious: boolean;
    hasNext: boolean;
  };
}
export const emptyPage = <T>(): Page<T> => ({
  items: [],
  pagination: { page: 1, pageSize: 5, total: 0, totalPages: 0, hasPrevious: false, hasNext: false },
});
export interface Friend {
  id: string;
  userId: string;
  displayName: string;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  acceptedAt: string | null;
}
export interface Profile {
  userId: string;
  displayName: string;
  avatar: { type: 'initials'; text: string };
  metrics: Record<Metric, number | null>;
  currentStreak: number | null;
  researchLevel: number | null;
  unlockedAchievements: number | null;
  coverage: { available: boolean; completeHistory: false; zeroMeaning: string };
}
export interface Leaderboard extends Page<Profile & { rank: number | null; value: number | null }> {
  metric: Metric;
  units: string;
  period: {
    from: string;
    to: string;
    asOf: string;
    timezone: string;
    type: string;
    weekStartsOn: 0;
  };
  coverage: string;
}
export interface CompetitionFields {
  mode?: 'classic' | 'high-stakes';
  rewards?: number[];
  lastPlacePenalty?: boolean;
  acceptHighStakes?: boolean;
  title: string;
  description: string;
  type: 'race' | 'challenge';
  metric: Metric;
  target?: number;
  startDate: string;
  endDate: string;
  timezone: string;
}
export interface Participant {
  rewardResult?: CompetitionResult;
  userId: string;
  displayName: string;
  status: string;
  score: number;
  eligible: boolean;
  rank: number | null;
  winner: boolean;
  targetAchievedAt: string | null;
}
export interface Competition {
  mode?: 'classic' | 'high-stakes';
  rulesLocked?: boolean;
  rewardPolicy?: {
    version: string;
    allocations: number[];
    minimum: number;
    lastPlacePenalty: boolean;
  } | null;
  rewardSettlement?: { phase: string; valid?: boolean; voidReason?: string } | null;
  participantPagination?: Page<Participant>['pagination'];
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  type: 'race' | 'challenge';
  metric: Metric;
  target: number | null;
  startDate: string;
  endDate: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  state: 'scheduled' | 'active' | 'completed' | 'cancelled';
  version: number;
  completedAt: string | null;
  reason: string | null;
  winners: string[];
  winnerNames: string[];
  participantCount: number;
  invitationCount?: number;
  acceptedCount: number;
  rankedCount: number;
  leadingScore: number | null;
  currentUser: {
    status: string;
    score: number;
    rank?: number | null;
    rewardResult?: CompetitionResult;
  };
  permittedActions: {
    edit: boolean;
    invite: boolean;
    accept: boolean;
    decline: boolean;
    withdraw: boolean;
  };
  persistedState?: string;
  finalized: boolean;
  settlementPending: boolean;
  participants: Participant[];
}
export interface Notice {
  category?: 'social' | 'readiness' | 'milestones' | 'reminders';
  route?: string;
  presentedAt?: string;
  _id: string;
  actor: string;
  type: string;
  reference: string;
  version: number;
  title: string;
  createdAt: string;
  readAt: string | null;
  description?: string;
}
export interface NoticePage extends Page<Notice> {
  accountingVersion?: number;
  ownPresentationIds?: string[];
  experience?: {
    celebrations: CelebrationPreferences;
    reminderSound?: ReminderSoundPreferences;
    desktopDetails: boolean;
  };
  presentationIds?: string[];
  unread: number;
  pollAfterSeconds: 30;
  victoryPending?: boolean;
}
export interface NoticeContext {
  id: string;
  version: number;
  actions: ('accept' | 'decline')[];
  route: string | null;
  obsolete?: boolean;
}
export interface NoticePresentation {
  reminderKind?: 'tasks' | 'streak' | 'goals' | 'meetings' | 'competitions';
  reminderSoundAllowed?: boolean;
  positive?: boolean;
  desktopDetails?: boolean;
  desktopTitle?: string;
  id: string;
  title: string;
  description: string;
  milestone: boolean;
  route: string;
  toast: boolean;
  desktop: boolean;
}
export const metricLabel = (metric: Metric) => METRICS.find((m) => m.value === metric)!.label;
export const metricValue = (value: number | null | undefined, metric: Metric) =>
  value == null
    ? 'Unavailable'
    : metric === 'focus'
      ? researchDuration(value, true)
      : researchNumber(value) +
        (metric === 'xp' ? ' XP' : metric === 'streak' ? (value === 1 ? ' day' : ' days') : '');
export const objective = (c: Pick<Competition, 'type' | 'metric' | 'target'>) =>
  c.type === 'race'
    ? 'First to ' +
      metricValue(c.target, c.metric) +
      (c.metric === 'tasks' ? ' completed tasks' : c.metric === 'goals' ? ' validated goals' : '')
    : 'Highest ' + metricLabel(c.metric).toLowerCase() + ' at the deadline';
export const scoreValue = (value: number | null | undefined, metric: Metric) =>
  metricValue(value, metric) +
  (value != null && (metric === 'tasks' || metric === 'goals')
    ? ' ' + (metric === 'tasks' ? 'task' : 'goal') + (value === 1 ? '' : 's')
    : '');
export const competitionDates = (c: Pick<Competition, 'startDate' | 'endDate'>) =>
  researchDate(c.startDate) + ' – ' + researchDate(c.endDate);
export const reasonLabel = (reason: string | null) =>
  ({
    'target-reached': 'Target reached',
    deadline: 'Deadline reached',
    'deadline-without-target': 'Deadline reached without a winner',
    'creator-cancelled': 'Cancelled by creator',
    'creator-withdrew': 'Creator left before the start',
    'insufficient-at-start': 'Fewer than two accepted participants at the start',
    'insufficient-remaining-participants': 'Fewer than two participants remain',
  })[reason ?? ''] ?? 'No eligible positive score';
export function challengeComparison(c: Competition) {
  const own = c.currentUser.score,
    lead = c.leadingScore;
  const eligible =
    c.currentUser.status === 'accepted' &&
    c.currentUser.rank !== null &&
    c.currentUser.rank !== undefined;
  const available = eligible && Number.isFinite(own) && lead !== null && Number.isFinite(lead);
  return {
    available,
    ownWidth: available && lead > 0 ? Math.min(100, Math.max(0, (own / lead) * 100)) : 0,
    leaderWidth: available && lead > 0 ? 100 : 0,
    label: !available
      ? 'Ranking unavailable'
      : lead === 0
        ? 'All ranked participants are at zero'
        : c.currentUser.rank === 1
          ? 'Leading position (ties share rank #1)'
          : scoreValue(Math.max(0, lead - own), c.metric) + ' behind the leader',
  };
}
export function remainingTime(c: Pick<Competition, 'endsAt'>) {
  const minutes = Math.max(0, Math.ceil((Date.parse(c.endsAt) - Date.now()) / 60000));
  if (!minutes) return 'Deadline reached';
  const count =
    minutes >= 1440 ? Math.ceil(minutes / 1440) : minutes >= 60 ? Math.ceil(minutes / 60) : minutes;
  const unit = minutes >= 1440 ? 'day' : minutes >= 60 ? 'hour' : 'minute';
  return count + ' ' + unit + (count === 1 ? '' : 's') + ' remaining';
}

export interface CompetitionResult {
  freezesEarned: number;
  freezesForfeited: number;
  xpDeducted: number;
  pendingXp: number;
  policyVersion: string;
  at: string;
}
