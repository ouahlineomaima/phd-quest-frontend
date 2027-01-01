// Mirrors backend docs/feature-3.14/ACTIVITY-API.md. No private records are consumed.
export interface ActivityMetrics {
  xpEarned: number;
  tasksCompleted: number;
  focusSeconds: number;
  goalValidations: number;
  checkpointValidations: number;
}
export interface ActivityDay {
  date: string;
  period: 'elapsed' | 'future' | 'before-history' | 'no-history';
  eligibleForConsistency: boolean;
  streakEligible: boolean | null;
  weeklyStreak?: {
    from: string;
    to: string;
    status: 'qualified' | 'protected' | 'unsuccessful' | 'ongoing';
    activeDays: number;
    requiredDays: number;
  };
  streakRestDay?: boolean;
  streakProtectedWeek?: boolean;
  streakProtected?: boolean;
  metrics: ActivityMetrics | null;
}
export type ActivityEventType = 'all' | 'xp' | 'task' | 'focus' | 'goal' | 'checkpoint';
export interface ActivityBase {
  meta: {
    asOf: string;
    timezone: string;
    today: string;
    from: string;
    to: string;
    inclusive: true;
    weekStartsOn: 0;
    maxRangeDays: 366;
    journeyStart: { date: string | null; basis: 'earliest-retained-activity' | 'unavailable' };
    availableFrom: string | null;
    availableThrough: string | null;
    coverage: {
      completeHistory: false;
      zeroMeaning: 'no-retained-dated-records';
      firstRecordedDates: Record<
        'xp' | 'task' | 'focus' | 'goal' | 'checkpoint' | 'streak',
        string | null
      >;
      taskHistory: 'first-markers-or-task-xp-receipts';
      validationHistory: 'retained-first-markers-only';
      focusDuration: 'measured-seconds-at-session-end';
    };
  };
  streak: {
    currentStreak: number;
    longestStreak: number;
    mode?: 'daily' | 'weekly';
    unit?: 'days' | 'weeks';
  };
  consistency: { activeDays: number; eligibleDays: number; percentage: number | null };
  totals: ActivityMetrics;
}
export interface ActivityRange extends ActivityBase {
  days: ActivityDay[];
}
export interface ActivityDetail extends ActivityBase {
  day: ActivityDay;
}
export interface ActivitySummary extends ActivityBase {
  year: number;
  currentWeek: { weekId: string; startDate: string; endDate: string; dates: string[] };
}
export interface ActivityEvents {
  meta: { date: string; asOf: string; timezone: string; type: ActivityEventType };
  items: {
    id: string;
    type: Exclude<ActivityEventType, 'all'>;
    occurredAt: string;
    label: string;
    xpEarned: number;
    tasksCompleted: number;
    focusSeconds: number;
  }[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasPrevious: boolean;
    hasNext: boolean;
  };
}
export type ActivityMetric = 'xp' | 'tasks' | 'focus';
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const METRIC_LEGENDS: Record<ActivityMetric, string[]> = {
  xp: ['0 XP', '1–5 XP', '6–15 XP', '16–30 XP', '31+ XP'],
  tasks: ['0 tasks', '1 task', '2 tasks', '3–4 tasks', '5+ tasks'],
  focus: ['0 min', '1–15 min', '16–30 min', '31–60 min', '61+ min'],
};
export function intensity(day: ActivityDay, metric: ActivityMetric): number {
  if (!day.metrics) return -1;
  const value =
    metric === 'xp'
      ? day.metrics.xpEarned
      : metric === 'tasks'
        ? day.metrics.tasksCompleted
        : Math.ceil(day.metrics.focusSeconds / 60);
  const bounds =
    metric === 'xp' ? [0, 5, 15, 30] : metric === 'tasks' ? [0, 1, 2, 4] : [0, 15, 30, 60];
  const level = bounds.findIndex((bound) => value <= bound);
  return level < 0 ? 4 : level;
}
export function focusDuration(seconds: number): string {
  if (seconds <= 0) return '0 min';
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60),
    remainder = Number((seconds % 60).toFixed(6));
  if (minutes >= 60)
    return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}${remainder ? ` ${remainder} sec` : ''}`;
  return `${minutes} min${remainder ? ` ${remainder} sec` : ''}`;
}
export function offsetDate(date: string, offset: number): string {
  return new Date(Date.parse(date + 'T12:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
}
export function dateWeekday(date: string): number {
  return new Date(date + 'T12:00:00Z').getUTCDay();
}
export function yearRange(year: number) {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}
export function monthRange(year: number, month: number) {
  const from = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { from, to: offsetDate(from, days - 1) };
}
export function moveMonth(year: number, month: number, delta: number) {
  const value = new Date(Date.UTC(year, month + delta, 1));
  return { year: value.getUTCFullYear(), month: value.getUTCMonth() };
}
export function yearChoices(today: string): number[] {
  const current = Number(today.slice(0, 4));
  return Array.from({ length: 41 }, (_, i) => current - 20 + i);
}
export function activityMetricValue(day: ActivityDay, metric: ActivityMetric): string {
  const label = metric === 'xp' ? 'XP' : metric === 'tasks' ? 'Tasks' : 'Focus';
  if (!day.metrics) return `${day.period === 'future' ? 'Future' : 'Unavailable'} · ${label}`;
  if (metric === 'xp') return `${day.metrics.xpEarned} XP earned`;
  if (metric === 'tasks')
    return `${day.metrics.tasksCompleted} ${day.metrics.tasksCompleted === 1 ? 'task' : 'tasks'} completed`;
  return `${focusDuration(day.metrics.focusSeconds)} Focus`;
}
export function heatmapColumns(days: ActivityDay[]): (ActivityDay | null)[][] {
  if (!days.length) return [];
  const cells: (ActivityDay | null)[] = [
    ...Array<ActivityDay | null>(dateWeekday(days[0].date)).fill(null),
    ...days,
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export function dayStatus(day: ActivityDay): string {
  const week = day.weeklyStreak;
  if (week)
    return (
      (day.streakEligible
        ? 'Qualifying activity'
        : day.period === 'future'
          ? 'Future date'
          : day.streakEligible === null
            ? 'Historical information unavailable'
            : 'No qualifying activity') +
      '; ' +
      {
        qualified: 'Qualified week',
        protected: 'Week protected by a Streak Freeze',
        unsuccessful: 'Weekly target not met',
        ongoing: 'Ongoing week',
      }[week.status] +
      ' (' +
      week.activeDays +
      '/' +
      week.requiredDays +
      ' active days)'
    );
  if (day.streakRestDay) return 'Rest day';
  if (day.streakProtectedWeek) return 'Week protected by a Streak Freeze';
  if (day.streakProtected) return 'Streak protected by a Streak Freeze; no qualifying activity';
  return day.period === 'future'
    ? 'Future date'
    : day.period === 'before-history'
      ? 'Before retained history'
      : day.period === 'no-history'
        ? 'Historical information unavailable'
        : day.streakEligible
          ? 'Streak-eligible activity'
          : 'No recorded streak-eligible activity';
}

export interface StreakSegment {
  id: string;
  mode: 'daily' | 'weekly';
  unit: 'days' | 'weeks';
  from: string | null;
  to: string;
  current: boolean;
  finalCount: number;
  longestCount: number;
}
export interface StreakHistory {
  reconciliationPending?: boolean;
  current: StreakSegment;
  items: StreakSegment[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
