import type { GamificationSummary } from '../../core/services/gamification.service';
import type { Achievement, Goal, ResearchLevel } from '../../core/services/research-api';
import type { SavedTask, WeeklyProgress } from '../weekly-plan/models/weekly-plan.models';
import type { SkillsSummary } from '../skills/skill.models';
export interface WorkloadDay {
  date: string;
  totalTasks: number;
  completedTasks: number;
  plannedMinutes: number;
  actualMinutes: number;
}
export interface DashboardData {
  asOf: string;
  timezone: string;
  today: string;
  gamification: GamificationSummary;
  week: {
    weekId: string;
    startDate: string;
    endDate: string;
    baselineMinutes: number;
    planId: string | null;
    title: string | null;
    progress: WeeklyProgress | null;
    plannedMinutes: number;
    todayTasks: SavedTask[];
    days: WorkloadDay[];
  };
  research: {
    preparation: ResearchLevel | null;
    current: ResearchLevel | null;
    completedLevels: number;
    totalLevels: number;
    checkpointCompleted: number;
    checkpointTotal: number;
  };
  goals: { activeCount: number; items: Goal[] };
  achievements: { total: number; unlocked: number; recent: Achievement[] };
  recentActivity: {
    eventId: string;
    date: string;
    occurredAt: string;
    sourceId?: string;
    planId: string;
    taskId: string;
  }[];
  // Already present in the dashboard API; no additional summary requests are needed.
  skills?: Pick<SkillsSummary, 'totalActive' | 'inDevelopment' | 'advanced' | 'recentlyImproved'>;
  meetings?: {
    counts: { preparation: number; followUp: number; overdue: number };
    next: { _id: string; title: string; scheduledAt: string } | null;
  };
}
export function workloadMaximum(days: WorkloadDay[]): number {
  return Math.max(1, ...days.flatMap((day) => [day.plannedMinutes, day.actualMinutes]));
}
export function skillDistribution(summary: NonNullable<DashboardData['skills']>) {
  return [
    {
      label: 'Not started',
      count: Math.max(0, summary.totalActive - summary.inDevelopment - summary.advanced),
      tone: 'muted',
    },
    { label: 'In development', count: summary.inDevelopment, tone: 'accent' },
    { label: 'Advanced', count: summary.advanced, tone: 'primary' },
  ];
}
