import type {
  GoalStatus,
  GoalType,
  TaskStatus,
  RoadmapStatus,
} from '../../shared/models/domain.enums';
import type { SkillTree, ResearchSkill } from '../../features/skills/skill.models';
import type {
  Meeting,
  MeetingDetail,
  Supervisor,
  MeetingAction,
} from '../../features/supervisor-meetings/meeting.models';
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { timeout } from 'rxjs';
import { PresentationContext } from './presentation-context';
import { API_WAIT_MS } from './api-timeout';
import type { WorkloadAnalytics } from '../models/workload.models';
import { SyncRecovery } from './sync-recovery';
export interface GoalProgress {
  mode: 'linked' | 'manual';
  completed: number;
  total: number;
  percentage: number | null;
}
export interface LinkedTask {
  sourceId: string;
  weekId: string;
  taskId: string;
  title: string;
  date: string;
  status: TaskStatus;
}
export interface LinkedGoal {
  contributionPercent: number;
  id: string;
  title: string;
  status: string;
  completedAt: string | null;
  progress: GoalProgress;
}
export interface Checkpoint {
  checkpointIdentity?: string;
  goalIds?: string[];
  linkedGoals?: LinkedGoal[];
  progress?: { mode: 'linked' | 'manual'; total: number; percentage: number | null };
  id: string;
  title: string;
  description?: string;
  mandatory: boolean;
  completed: boolean;
  validatedAt: string | null;
  firstValidatedAt?: string | null;
  evidence: string;
}
export interface ResearchLevel {
  targetDate?: string | null;
  needsRevalidation?: boolean;
  validationUpdatedAt?: string;
  id: string;
  phase?: 'preparation' | 'research';
  yearId?: string | null;
  order?: number;
  displayNumber?: number;
  yearNumber?: number | null;
  yearTitle?: string;
  levelNumber: number;
  year: number | null;
  title: string;
  description: string;
  objectives: string[];
  checkpoints: Checkpoint[];
  status: RoadmapStatus;
  completedAt: string | null;
}
export interface Goal {
  scope?: GoalType;
  weekId?: string | null;
  month?: string | null;
  deliverable?: string;
  editVersion?: string;
  firstCompletedAt?: string | null;
  migrationSources?: {
    planId: string;
    weekId: string;
    objectiveId: string;
    title: string;
    description: string;
    deliverable: string;
    validatedAt: string | null;
    firstValidatedAt: string | null;
    originalGoalId: string | null;
    taskIds: string[];
  }[];
  linkedTaskIds?: string[];
  linkedTasks?: LinkedTask[];
  progress?: GoalProgress;
  id: string;
  title: string;
  description: string;
  type: GoalType;
  status: GoalStatus;
  targetDate: string | null;
  relatedWeekId: string | null;
  relatedRoadmapLevel: number | null;
  relatedRoadmapLevelId?: string | null;
  completedAt: string | null;
}
export interface Achievement {
  code: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  unlockedAt: string | null;
  progress?: { current: number; target: number; unit: string; percentage: number } | null;
}
@Injectable({ providedIn: 'root' })
export class ResearchApi {
  private readonly presentation = inject(PresentationContext);
  readonly presentationTab = this.presentation.tab;
  readonly committed = this.presentation.committed;
  private readonly http = inject(HttpClient);
  private readonly recovery = inject(SyncRecovery);
  workload(query: { date?: string; from?: string; to?: string; capacityMinutes?: number } = {}) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query))
      if (value !== undefined) params.set(key, String(value));
    const suffix = params.size ? '?' + params.toString() : '';
    return this.get<WorkloadAnalytics>('weekly-plans/workload' + suffix);
  }
  skills() {
    return this.get<SkillTree>('research-skills');
  }
  skill(id: string) {
    return this.get<ResearchSkill>('research-skills/' + encodeURIComponent(id));
  }
  supervisors(query = '') {
    return this.get<Supervisor[]>('supervisors' + query);
  }
  meetings(query = '') {
    return this.get<{ timezone: string; items: Meeting[] }>('supervisor-meetings' + query);
  }
  meeting(id: string) {
    return this.get<MeetingDetail>('supervisor-meetings/' + encodeURIComponent(id));
  }
  meetingActions(query = '') {
    return this.get<{ timezone: string; today: string; items: MeetingAction[] }>(
      'supervisor-meetings/actions' + query,
    );
  }
  get<T>(path: string, readIdentity?: string) {
    const url = '/api/' + path;
    return this.recovery.read(readIdentity ?? url, this.recovery.scopes(url, false), () =>
      this.http
        .get<T>(url, { headers: { 'X-PhDQ-Presentation-Tab': this.presentationTab } })
        .pipe(timeout(API_WAIT_MS)),
    );
  }
  change<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, version?: string) {
    return this.http
      .request<T>(method, '/api/' + path, {
        body,
        headers: {
          'X-PhDQ-Presentation-Tab': this.presentationTab,
          ...(version ? { 'If-Match': JSON.stringify(version) } : {}),
        },
      })
      .pipe(timeout(API_WAIT_MS));
  }
}
function publicErrorBody(error: HttpErrorResponse): Record<string, unknown> {
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}
export function researchError(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
    const message = publicErrorBody(error)['message'];
    return typeof message === 'string' ? message : 'Check the supplied fields and try again.';
  }
  return 'The request could not be confirmed. Reload to check the saved state, then try again.';
}
export function staleRecord(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status === 409 &&
    publicErrorBody(error)['code'] === 'STALE_RECORD'
  );
}
export function researchErrorDetails(error: unknown): string {
  const message = researchError(error);
  if (!(error instanceof HttpErrorResponse)) return message;
  const value = publicErrorBody(error)['details'];
  if (!Array.isArray(value)) return message;
  const details: unknown[] = value;
  const text = details
    .slice(0, 4)
    .map((detail) => {
      if (!detail || typeof detail !== 'object') return '';
      const field =
        'field' in detail && typeof detail.field === 'string' ? detail.field + ': ' : '';
      if ('message' in detail && typeof detail.message === 'string') return field + detail.message;
      const rules: unknown[] = 'rules' in detail && Array.isArray(detail.rules) ? detail.rules : [];
      return (
        field +
        (rules.includes('whitelistValidation')
          ? 'Remove unexpected fields.'
          : rules.includes('arrayUnique')
            ? 'IDs must be unique.'
            : 'Check required fields, types and limits.')
      );
    })
    .filter(Boolean)
    .join(' ');
  return message + (text ? ' ' + text : '');
}
