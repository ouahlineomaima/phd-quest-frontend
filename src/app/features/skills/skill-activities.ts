import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { ResearchReferences } from '../../shared/state/research-references';
import { Disclosure } from '../../shared/components/disclosure';
import { CheckpointPicker } from '../../shared/components/checkpoint-picker';
import { ReferenceStatusNotice } from '../../shared/components/reference-status';
import { TaskLinksPicker } from '../goals/task-links-picker';
import { GoalPicker } from '../goals/goal-picker';
import { switchMap } from 'rxjs';
import { SkillSourceType, TaskStatus, TARGET_LEVELS } from '../../shared/models/domain.enums';
import type { TargetSkillLevel } from '../../shared/models/domain.enums';
import { SkillsFacade } from './skills-facade';
import type { AssociationInput, ResearchSkill } from './skill.models';
import { PROFICIENCIES, SOURCE_LABELS } from './skill.models';

const clean = (rows: AssociationInput[]) =>
  rows.map(({ sourceType, sourceId, targetLevel, checkpointIdentity, levelId }) => ({
    sourceType,
    sourceId,
    targetLevel: targetLevel ?? null,
    ...(checkpointIdentity ? { checkpointIdentity } : {}),
    ...(levelId ? { levelId } : {}),
  }));
const fingerprint = (rows: AssociationInput[]) =>
  JSON.stringify(
    clean(rows).sort((a, b) =>
      (a.sourceType + a.sourceId).localeCompare(b.sourceType + b.sourceId),
    ),
  );
@Component({
  selector: 'pq-skill-activities',
  standalone: true,
  imports: [Disclosure, TaskLinksPicker, GoalPicker, CheckpointPicker, ReferenceStatusNotice],
  template: `<details pqDisclosure class="activity-management" (toggle)="opened($event)">
    <summary (click)="guardCollapse($event)">
      Manage activities <span class="disclosure-count">{{ rows().length }} selected</span>
    </summary>
    <div class="pq-disclosure-body stack">
      <div
        class="association-toolbar"
        data-pq-context-actions
        role="group"
        aria-label="Activity link editing actions"
      >
        <span role="status" [class.unsaved]="dirty()">{{
          dirty() ? 'Unsaved changes' : rows().length + ' linked activities'
        }}</span>
        <div class="actions">
          <button
            type="button"
            class="button small"
            [disabled]="saving() || !dirty()"
            (click)="cancel()"
          >
            Cancel</button
          ><button
            type="button"
            class="button small primary"
            [disabled]="saving() || !dirty() || stale()"
            (click)="save()"
          >
            Save links
          </button>
        </div>
      </div>
      @if (error()) {
        <p class="warning" role="alert">{{ error() }}</p>
      }
      @if (stale()) {
        <p class="warning">
          This skill changed. Cancel to refresh the saved links, then review your selections before
          saving.
        </p>
      }
      <label
        >Activity type<select
          aria-label="Activity type"
          [disabled]="saving()"
          [value]="source()"
          (change)="source.set($any($event.target).value)"
        >
          <option value="weekly_task">Tasks</option>
          <option value="research_goal">Goals</option>
          <option value="roadmap_checkpoint">Roadmap checkpoints</option>
        </select></label
      >
      <div [hidden]="source() !== 'weekly_task'">
        <pq-task-links-picker
          context="skill"
          [active]="active()"
          [disabled]="saving()"
          [selected]="taskIds()"
          [existing]="existingTasks()"
          (changed)="selection(Source.WeeklyTask, $event)"
        />
      </div>
      <div [hidden]="source() !== 'research_goal'">
        <pq-reference-status label="Research goals" [status]="refs.goals" /><pq-goal-picker
          context="skill"
          [embedded]="true"
          [scrollable]="false"
          [goals]="refs.goals.data()"
          [selected]="goalIds()"
          [disabled]="saving() || !refs.goals.ready()"
          (changed)="selection(Source.ResearchGoal, $event)"
        />
      </div>
      <div [hidden]="source() !== 'roadmap_checkpoint'">
        <pq-reference-status label="Roadmap" [status]="refs.roadmap" /><pq-checkpoint-picker
          [levels]="refs.roadmap.data()"
          [selected]="checkpointIds()"
          [disabled]="saving() || !refs.roadmap.ready()"
          (changed)="selection(Source.RoadmapCheckpoint, $event)"
        />
      </div>
      <details pqDisclosure open>
        <summary>Selected activities & targets ({{ rows().length }})</summary>
        <div class="pq-disclosure-body stack">
          @for (row of rows(); track row.sourceType + ':' + row.sourceId) {
            <div class="selected-activity">
              <strong>{{ title(row) }}</strong><small class="muted">{{
                labels[row.sourceType]
              }}</small
              ><label
                >Target proficiency<select
                  aria-label="Target proficiency"
                  [disabled]="saving()"
                  [value]="row.targetLevel ?? ''"
                  (change)="target(row, $any($event.target).value)"
                >
                  <option value="">General development</option>
                  @for (level of targets; track level) {
                    <option [value]="level">{{ names[level] }} ({{ level }}/4)</option>
                  }
                </select></label
              ><button
                type="button"
                class="text-link"
                [disabled]="saving()"
                [attr.aria-label]="'Unlink ' + title(row)"
                (click)="remove(row)"
              >
                Unlink
              </button>
            </div>
          } @empty {
            <p class="muted small">No links selected. Confirmed proficiency remains independent.</p>
          }
        </div>
      </details>
    </div>
  </details>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .association-toolbar {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--space-8);
        padding-block: var(--space-8);
        background: var(--surface);
        border-bottom: 1px solid var(--border);
        font-size: var(--text-caption);
      }
      .actions {
        gap: var(--space-8);
        margin: 0;
      }
      .unsaved {
        color: var(--warning);
      }
      .selected-activity {
        display: grid;
        gap: var(--space-4);
        padding: var(--space-8);
        border-bottom: 1px solid var(--border);
        min-width: 0;
      }
      .selected-activity strong {
        overflow-wrap: anywhere;
        font-size: var(--text-body);
      }
      .selected-activity .text-link {
        justify-self: end;
      }
      .selected-activity label {
        font-size: var(--text-caption);
      }
      [hidden] {
        display: none !important;
      }
    `,
  ],
})
export class SkillActivities {
  readonly skill = input.required<ResearchSkill>();
  readonly refs = inject(ResearchReferences);
  private readonly state = inject(SkillsFacade);
  private readonly destroy = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  readonly picker = viewChild(TaskLinksPicker);
  readonly active = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly rows = signal<AssociationInput[]>([]);
  readonly source = signal('weekly_task');
  private readonly baseline = signal('');
  private readonly version = signal('');
  private skillId = '';
  readonly names = PROFICIENCIES;
  readonly Source = SkillSourceType;
  readonly labels = SOURCE_LABELS;
  readonly targets = TARGET_LEVELS;
  readonly dirty = computed(() => this.active() && fingerprint(this.rows()) !== this.baseline());
  readonly stale = computed(() => this.active() && this.skill().editVersion !== this.version());
  readonly taskIds = computed(() =>
    this.rows()
      .filter((r) => r.sourceType === SkillSourceType.WeeklyTask)
      .map((r) => r.sourceId),
  );
  readonly goalIds = computed(() =>
    this.rows()
      .filter((r) => r.sourceType === SkillSourceType.ResearchGoal)
      .map((r) => r.sourceId),
  );
  readonly checkpointIds = computed(() =>
    this.rows()
      .filter((r) => r.sourceType === SkillSourceType.RoadmapCheckpoint)
      .map((r) => r.sourceId),
  );
  readonly existingTasks = computed(() =>
    this.skill()
      .associations.filter((r) => r.sourceType === SkillSourceType.WeeklyTask)
      .map((r) => ({
        sourceId: r.sourceId,
        weekId: r.sourceId.split(':')[0],
        taskId: r.sourceId.split(':').slice(1).join(':'),
        title: r.title || 'Unavailable task',
        date: '',
        status: r.completed ? TaskStatus.Completed : TaskStatus.Pending,
      })),
  );
  opened(event: Event) {
    if ((event.target as HTMLDetailsElement).open && !this.active()) {
      this.reset();
      this.active.set(true);
      this.refs.goals.load();
      this.refs.roadmap.load();
    }
  }
  constructor() {
    effect(() => {
      const skill = this.skill();
      if (this.skillId && skill.id !== this.skillId) untracked(() => this.resetFrom(skill));
    });
  }
  reset() {
    this.resetFrom(this.skill());
  }
  private resetFrom(skill: ResearchSkill) {
    this.rows.set(clean(skill.associations));
    this.baseline.set(fingerprint(this.rows()));
    this.version.set(skill.editVersion);
    this.skillId = skill.id;
    this.error.set('');
  }
  cancel() {
    if (!this.saving()) this.reset();
  }
  guardCollapse(event: Event) {
    const details = (event.currentTarget as HTMLElement).closest('details');
    if (
      details?.open &&
      (this.saving() ||
        (this.dirty() &&
          !window.confirm('Hide unsaved activity links? Your selections will be retained.')))
    )
      event.preventDefault();
  }
  canLeave() {
    return !this.saving() && (!this.dirty() || window.confirm('Discard unsaved activity links?'));
  }
  selection(type: SkillSourceType, ids: string[]) {
    if (this.saving()) return;
    const existing = this.rows();
    const selected = ids.map((sourceId) => {
      const prior = existing.find((r) => r.sourceType === type && r.sourceId === sourceId);
      if (prior) return prior;
      const level = this.refs.roadmap
        .data()
        .find((l) => l.checkpoints.some((c) => l.levelNumber + ':' + c.id === sourceId));
      const checkpoint = level?.checkpoints.find(
        (c) => level.levelNumber + ':' + c.id === sourceId,
      );
      return {
        sourceType: type,
        sourceId,
        targetLevel: null,
        ...(type === SkillSourceType.RoadmapCheckpoint && checkpoint
          ? { checkpointIdentity: checkpoint.checkpointIdentity, levelId: level!.id }
          : {}),
      };
    });
    this.rows.set([...existing.filter((r) => r.sourceType !== type), ...selected]);
  }
  target(row: AssociationInput, value: string) {
    this.rows.update((rows) =>
      rows.map((r) =>
        r === row ? { ...r, targetLevel: value ? (Number(value) as TargetSkillLevel) : null } : r,
      ),
    );
  }
  remove(row: AssociationInput) {
    this.rows.update((rows) => rows.filter((r) => r !== row));
  }
  title(row: AssociationInput) {
    return (
      this.skill().associations.find(
        (r) => r.sourceType === row.sourceType && r.sourceId === row.sourceId,
      )?.title ||
      (row.sourceType === SkillSourceType.WeeklyTask
        ? this.picker()
            ?.picked()
            .find((r) => r.sourceId === row.sourceId)?.title
        : row.sourceType === SkillSourceType.ResearchGoal
          ? this.refs.goals.data().find((g) => g.id === row.sourceId)?.title
          : this.refs.roadmap
              .data()
              .flatMap((l) =>
                l.checkpoints.map((c) => ({ key: l.levelNumber + ':' + c.id, title: c.title })),
              )
              .find((c) => c.key === row.sourceId)?.title) ||
      'Unavailable activity'
    );
  }
  save() {
    if (this.saving() || !this.dirty() || this.stale()) return;
    this.saving.set(true);
    this.error.set('');
    this.state
      .change('PATCH', this.skillId, { associations: clean(this.rows()) }, this.version())
      .pipe(
        switchMap(() => this.state.inspect(this.skillId)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (value) => {
          const skill = value as ResearchSkill;
          this.resetFrom(skill);
          this.state.tree.update((tree) => ({
            ...tree,
            skills: tree.skills.map((row) => (row.id === skill.id ? skill : row)),
          }));
          this.saving.set(false);
          this.toasts.show('Activity links saved. Confirmed proficiency is unchanged.', 'success');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(researchError(error));
        },
      });
  }
}
