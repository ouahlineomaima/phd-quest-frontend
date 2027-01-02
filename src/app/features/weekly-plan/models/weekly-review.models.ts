export const REFLECTIONS = [
  { key: 'wentWell', label: 'What went well?' },
  { key: 'challenges', label: 'What challenges did you encounter?' },
  { key: 'learned', label: 'What did you learn?' },
  { key: 'estimates', label: 'How realistic were your time estimates?' },
  { key: 'improvements', label: 'What will you improve next week?' },
] as const;
export type ReflectionKey = (typeof REFLECTIONS)[number]['key'];
export interface WeeklyReview {
  plan: { id: string; weekId: string; title: string; startDate: string; endDate: string };
  status: 'not-started' | 'draft' | 'completed';
  revision: number;
  reflections: Record<ReflectionKey, string>;
  satisfaction: number | null;
  completedAt: string | null;
  summary: {
    completedTasks: number;
    totalTasks: number;
    earnedXp: number;
    validatedGoals: number;
    totalGoals: number;
    estimatedMinutes: number;
    actualMinutes: number;
    activeDays: number;
  };
}
export function reviewAction(status?: WeeklyReview['status']) {
  return status === 'completed'
    ? 'View review'
    : status === 'draft'
      ? 'Continue review'
      : 'Start review';
}
export function reviewAnswers(review: WeeklyReview) {
  return { reflections: { ...review.reflections }, satisfaction: review.satisfaction };
}
