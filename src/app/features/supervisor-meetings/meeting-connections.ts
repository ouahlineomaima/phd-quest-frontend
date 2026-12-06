import { Component, DestroyRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { ResearchApi, researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { ResearchReferences } from '../../shared/state/research-references';
import { ReferenceStatusNotice } from '../../shared/components/reference-status';
import { Disclosure } from '../../shared/components/disclosure';
import { FormValidation } from '../../shared/components/form-validation';
import { CheckpointPicker } from '../../shared/components/checkpoint-picker';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { GoalPicker } from '../goals/goal-picker';
import { MeetingsFacade } from './meetings-facade';
import type { CheckpointRef, Meeting } from './meeting.models';

type LinkDraft = Pick<Meeting, 'goalIds' | 'checkpointRefs' | 'documents'>;
const draftOf = (meeting: LinkDraft): LinkDraft => ({
  goalIds: [...meeting.goalIds],
  checkpointRefs: meeting.checkpointRefs.map(
    ({ levelNumber, checkpointId, checkpointIdentity, levelId }) => ({
      levelNumber,
      checkpointId,
      ...(checkpointIdentity ? { checkpointIdentity } : {}),
      ...(levelId ? { levelId } : {}),
    }),
  ),
  documents: meeting.documents.map((d) => ({ ...d })),
});
const fingerprint = (draft: LinkDraft) =>
  JSON.stringify({
    ...draft,
    goalIds: [...draft.goalIds].sort(),
    checkpointRefs: [...draft.checkpointRefs].sort((a, b) =>
      (a.levelNumber + ':' + a.checkpointId).localeCompare(b.levelNumber + ':' + b.checkpointId),
    ),
  });
@Component({
  selector: 'pq-meeting-connections',
  standalone: true,
  imports: [
    Disclosure,
    FormValidation,
    ReferenceStatusNotice,
    CheckpointPicker,
    Icon,
    Tooltip,
    GoalPicker,
  ],
  template: `<details pqDisclosure (toggle)="opened($event)">
    <summary (click)="guardCollapse($event)">
      Manage research connections
      <span class="disclosure-count">{{ selectionCount() }} selected</span>
    </summary>
    <form
      pqFormValidation
      #validation="pqFormValidation"
      class="pq-disclosure-body stack"
      (submit)="$event.preventDefault(); validation.validate() && save()"
    >
      <div
        class="link-toolbar"
        data-pq-context-actions
        role="group"
        aria-label="Research connection editing actions"
      >
        <span role="status" [class.unsaved]="dirty()">{{
          dirty() ? 'Unsaved changes' : 'Saved connections'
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
            type="submit"
            class="button small primary"
            [disabled]="
              saving() ||
              !!meeting().archivedAt ||
              !dirty() ||
              stale() ||
              !refs.goals.ready() ||
              !refs.roadmap.ready()
            "
          >
            Save links
          </button>
        </div>
      </div>
      @if (error()) {
        <p class="warning" role="alert">{{ error() }}</p>
      }
      @if (stale()) {
        <p class="warning" role="alert">
          This meeting changed. Cancel to refresh saved connections, then review your selections
          before saving.
        </p>
      }
      @if (meeting().archivedAt) {
        <p class="warning" role="alert">
          This meeting was archived. Your draft is retained for review; connections are read-only.
        </p>
      }
      <fieldset [disabled]="saving() || !!meeting().archivedAt" class="stack">
        <details pqDisclosure open>
          <summary>Goals ({{ draft().goalIds.length }})</summary>
          <div class="pq-disclosure-body stack">
            <pq-reference-status label="Goals" [status]="refs.goals" /><pq-goal-picker
              context="meeting"
              [embedded]="true"
              [scrollable]="false"
              [goals]="refs.goals.data()"
              [selected]="draft().goalIds"
              [disabled]="saving() || !refs.goals.ready()"
              (changed)="goalsChanged($event)"
            />
            @for (id of missingGoals(); track id) {
              <label class="check-option"
                ><input type="checkbox" checked (change)="removeGoal(id)" />Unavailable goal /
                retained historical link</label
              >
            }
          </div>
        </details>
        <details pqDisclosure>
          <summary>Roadmap checkpoints ({{ draft().checkpointRefs.length }})</summary>
          <div class="pq-disclosure-body stack">
            <pq-reference-status label="Roadmap" [status]="refs.roadmap" /><pq-checkpoint-picker
              [levels]="refs.roadmap.data()"
              [selected]="selectedKeys()"
              [blocked]="blockedKeys()"
              [disabled]="saving() || !refs.roadmap.ready()"
              (changed)="checkpointsChanged($event)"
            />
            @for (ref of historicalRefs(); track ref.levelNumber + ':' + ref.checkpointId) {
              <label class="check-option"
                ><input type="checkbox" checked (change)="removeCheckpoint(ref)" /><span
                  >{{ historicalTitle(ref)
                  }}<small class="muted"
                    >Unverified or unavailable history. Remove and save before explicitly linking
                    the current checkpoint.</small
                  ></span
                ></label
              >
            }
          </div>
        </details>
        <details pqDisclosure>
          <summary>Supporting documents ({{ draft().documents.length }})</summary>
          <div class="pq-disclosure-body stack">
            @for (document of draft().documents; track $index) {
              <div class="document">
                <label
                  >Document label<input
                    required
                    maxlength="160"
                    [value]="document.label"
                    (input)="documentChanged($index, 'label', $any($event.target).value)" /></label
                ><label
                  >Document URL<input
                    required
                    type="url"
                    pattern="https?://.*"
                    maxlength="2048"
                    [value]="document.url"
                    (input)="documentChanged($index, 'url', $any($event.target).value)" /></label
                ><button
                  type="button"
                  class="icon-button compact destructive"
                  aria-label="Remove document link"
                  pqTooltip="Remove document link"
                  (click)="removeDocument($index)"
                >
                  <pq-icon name="trash" />
                </button>
              </div>
            }
            <button
              type="button"
              class="button small"
              [disabled]="draft().documents.length >= 50"
              (click)="addDocument()"
            >
              Add document link
            </button>
          </div>
        </details>
      </fieldset>
    </form>
  </details>`,
  styleUrl: './supervisor-meetings.scss',
  styles: [
    `
      .link-toolbar {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-8);
        flex-wrap: wrap;
        padding-block: var(--space-8);
        background: var(--surface);
        border-bottom: 1px solid var(--border);
        font-size: var(--text-caption);
      }
      .actions {
        display: flex;
        gap: var(--space-8);
      }
      .unsaved {
        color: var(--warning);
      }
      fieldset {
        border: 0;
        padding: 0;
        min-width: 0;
      }
      .check-option small {
        display: block;
      }
    `,
  ],
})
export class MeetingConnections {
  readonly meeting = input.required<Meeting>();
  readonly refs = inject(ResearchReferences);
  private readonly api = inject(ResearchApi);
  private readonly state = inject(MeetingsFacade);
  private readonly destroy = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  private readonly validation = viewChild(FormValidation);
  readonly active = signal(false);
  readonly selectionCount = computed(() =>
    this.active()
      ? this.draft().goalIds.length + this.draft().checkpointRefs.length
      : this.meeting().goalIds.length + this.meeting().checkpointRefs.length,
  );
  readonly saving = signal(false);
  readonly error = signal('');
  readonly draft = signal<LinkDraft>({ goalIds: [], checkpointRefs: [], documents: [] });
  private readonly baseline = signal('');
  private readonly version = signal('');
  readonly dirty = computed(() => this.active() && fingerprint(this.draft()) !== this.baseline());
  readonly stale = computed(() => this.active() && this.meeting().editVersion !== this.version());
  readonly missingGoals = computed(() =>
    this.refs.goals.ready()
      ? this.draft().goalIds.filter((id) => !this.refs.goals.data().some((g) => g.id === id))
      : [],
  );
  readonly blockedKeys = computed(() => {
    const blocked = new Set(
      this.meeting()
        .linkedCheckpoints.filter((ref) => ref.resolution !== 'resolved')
        .map((ref) => ref.levelNumber + ':' + ref.checkpointId),
    );
    if (this.refs.roadmap.ready())
      for (const ref of this.meeting().checkpointRefs) {
        const level = this.refs.roadmap
          .data()
          .find((level) =>
            ref.levelId ? level.id === ref.levelId : level.levelNumber === ref.levelNumber,
          );
        const cp = level?.checkpoints.find((cp) => cp.id === ref.checkpointId);
        if (!cp || !ref.checkpointIdentity || cp.checkpointIdentity !== ref.checkpointIdentity)
          blocked.add(ref.levelNumber + ':' + ref.checkpointId);
      }
    return [...blocked];
  });
  readonly historicalRefs = computed(() =>
    this.draft().checkpointRefs.filter((ref) =>
      this.blockedKeys().includes(ref.levelNumber + ':' + ref.checkpointId),
    ),
  );
  readonly selectedKeys = computed(() =>
    this.draft()
      .checkpointRefs.filter(
        (ref) => !this.blockedKeys().includes(ref.levelNumber + ':' + ref.checkpointId),
      )
      .map((ref) => ref.levelNumber + ':' + ref.checkpointId),
  );
  opened(event: Event) {
    if ((event.target as HTMLDetailsElement).open && !this.active()) {
      this.reset(this.meeting());
      this.active.set(true);
      this.refs.goals.load();
      this.refs.roadmap.load();
    }
  }
  private reset(meeting: Meeting) {
    this.draft.set(draftOf(meeting));
    this.baseline.set(fingerprint(this.draft()));
    this.version.set(meeting.editVersion);
    this.error.set('');
    this.validation()?.reset();
  }
  cancel() {
    if (!this.saving()) this.reset(this.meeting());
  }
  goalsChanged(ids: string[]) {
    this.draft.update((d) => ({ ...d, goalIds: ids }));
  }
  removeGoal(id: string) {
    this.goalsChanged(this.draft().goalIds.filter((value) => value !== id));
  }
  historicalTitle(ref: CheckpointRef) {
    return (
      this.meeting().linkedCheckpoints.find(
        (c) => c.levelNumber === ref.levelNumber && c.checkpointId === ref.checkpointId,
      )?.title ?? 'Unavailable checkpoint'
    );
  }
  removeCheckpoint(ref: CheckpointRef) {
    this.draft.update((d) => ({
      ...d,
      checkpointRefs: d.checkpointRefs.filter((value) => value !== ref),
    }));
  }
  checkpointsChanged(keys: string[]) {
    const historical = this.historicalRefs();
    const selected = keys.flatMap((key) => {
      if (this.blockedKeys().includes(key)) return [];
      const level = this.refs.roadmap
        .data()
        .find((l) => l.checkpoints.some((c) => l.levelNumber + ':' + c.id === key));
      const checkpoint = level?.checkpoints.find((c) => level.levelNumber + ':' + c.id === key);
      if (!level || !checkpoint) return [];
      const prior = this.draft().checkpointRefs.find(
        (ref) => ref.levelNumber + ':' + ref.checkpointId === key,
      );
      return [
        prior ?? {
          levelNumber: level.levelNumber,
          levelId: level.id,
          checkpointId: checkpoint.id,
          checkpointIdentity: checkpoint.checkpointIdentity,
        },
      ];
    });
    this.draft.update((d) => ({ ...d, checkpointRefs: [...historical, ...selected] }));
  }
  documentChanged(index: number, field: 'label' | 'url', value: string) {
    this.draft.update((d) => ({
      ...d,
      documents: d.documents.map((entry, i) =>
        i === index ? { ...entry, [field]: value } : entry,
      ),
    }));
  }
  addDocument() {
    this.draft.update((d) => ({ ...d, documents: [...d.documents, { label: '', url: '' }] }));
  }
  removeDocument(index: number) {
    this.draft.update((d) => ({ ...d, documents: d.documents.filter((_, i) => i !== index) }));
  }
  guardCollapse(event: Event) {
    if (
      (event.currentTarget as HTMLElement).closest('details')?.open &&
      (this.saving() ||
        (this.dirty() &&
          !window.confirm('Hide unsaved research connections? Your draft will be retained.')))
    )
      event.preventDefault();
  }
  canLeave() {
    return (
      !this.saving() && (!this.dirty() || window.confirm('Discard unsaved research connections?'))
    );
  }
  save() {
    if (
      this.saving() ||
      !this.dirty() ||
      this.stale() ||
      this.meeting().archivedAt ||
      !this.refs.goals.ready() ||
      !this.refs.roadmap.ready()
    )
      return;
    this.saving.set(true);
    this.error.set('');
    const id = this.meeting().id;
    this.state
      .change('PATCH', 'supervisor-meetings/' + id, draftOf(this.draft()), this.version())
      .pipe(
        switchMap(() => this.api.meeting(id)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (meeting) => {
          this.reset(meeting);
          this.state.current.set(meeting);
          this.saving.set(false);
          this.toasts.show('Research connections saved.', 'success');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(researchError(error));
        },
      });
  }
}
