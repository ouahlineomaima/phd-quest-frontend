import {
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { AfterViewInit, ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResearchApi, researchError } from '../../core/services/research-api';
import { FormValidation } from '../../shared/components/form-validation';
import { Icon } from '../../shared/components/icon/icon';
import { Switch } from '../../shared/components/switch';
import type { RoadmapCommand, RoadmapStructure } from './roadmap-management.models';
interface Preview {
  revision: number;
  digest: string;
  fingerprint?: string;
  blockers?: string[];
  inventory?: Record<string, number>;
  canConfirm?: boolean;
  alreadyMigrated?: boolean;
}
@Component({
  selector: 'pq-roadmap-editor',
  standalone: true,
  imports: [FormValidation, Icon, Switch],
  template: `<dialog
    #dialog
    class="pq-modal"
    tabindex="-1"
    aria-labelledby="roadmap-editor-title"
    (cancel)="cancel($event)"
    (keydown.escape)="cancel($event)"
  >
    <header class="pq-modal-header">
      <div>
        <h2 id="roadmap-editor-title">{{ heading() }}</h2>
        <p class="muted small">{{ context() }}</p>
      </div>
      <button
        type="button"
        class="icon-button"
        aria-label="Close roadmap editor"
        [disabled]="busy()"
        (click)="close()"
      >
        <pq-icon name="close" />
      </button>
    </header>
    <form
      id="roadmap-management-form"
      class="pq-modal-body compact-form stack"
      pqFormValidation
      (submit)="save($event)"
    >
      @if (error()) {
        <p class="warning" role="alert">{{ error() }}</p>
      }
      @if (upgrade()) {
        <p>
          Upgrade this workspace to flexible years and chapters. Existing record identities,
          evidence and history are preserved. Unverified historical links remain unverified.
        </p>
        <p class="muted small">
          Keep a verified recovery backup before upgrading a research workspace. Only this workspace
          is affected.
        </p>
        @if (preview()?.inventory; as inventory) {
          <p class="small">
            {{ inventory['levels'] }} chapters · {{ inventory['checkpoints'] }} checkpoints ·
            {{ inventory['goals'] }} goals · {{ inventory['skills'] }} skills ·
            {{ inventory['meetings'] }} meetings
          </p>
        }
        <label
          >Type UPGRADE ROADMAP to confirm<input
            name="confirmation"
            autocomplete="off"
            [value]="confirmation()"
            (input)="confirmation.set($any($event.target).value)"
        /></label>
      } @else if (destructive()) {
        <p>
          This permanently removes the selected
          {{
            command().type === 'delete-year'
              ? 'empty year'
              : command().type === 'delete-level'
                ? 'future chapter'
                : 'checkpoint'
          }}. Relationships and history are checked again when confirming.
        </p>
        @for (blocker of preview()?.blockers ?? []; track blocker) {
          <p class="warning" role="alert">{{ blocker }}</p>
        }
        @if (preview()?.canConfirm) {
          <label
            >Type DELETE to confirm<input
              name="confirmation"
              autocomplete="off"
              [value]="confirmation()"
              (input)="confirmation.set($any($event.target).value)"
          /></label>
        }
      } @else {
        @if (command().type !== 'setup') {
          <label
            >{{
              checkpoint()
                ? 'Checkpoint title'
                : command().type === 'add-year'
                  ? 'Year title'
                  : 'Chapter title'
            }}<input
              name="title"
              required
              [attr.maxlength]="checkpoint() ? 300 : 160"
              [value]="title()"
              (input)="title.set($any($event.target).value)"
              [disabled]="busy()"
          /></label>
          @if (command().type !== 'add-year') {
            <label
              >Description<textarea
                name="description"
                maxlength="3000"
                rows="3"
                [value]="description()"
                (input)="description.set($any($event.target).value)"
                [disabled]="busy()"
              ></textarea>
            </label>
          }
          @if (checkpoint()) {
            <pq-switch
              label="Required checkpoint"
              [checked]="mandatory()"
              [disabled]="busy()"
              (changed)="mandatory.set($event)"
            />
            <p class="muted small">
              A chapter needs at least one required checkpoint to complete. Its last required
              checkpoint is protected.
            </p>
          }
          @if (activation()) {
            <pq-switch
              label="Activate this chapter as the next research step"
              [checked]="activate()"
              [disabled]="busy()"
              (changed)="activate.set($event)"
            />
            <p class="muted small">
              Your journey is complete. Explicitly confirm activating the first new chapter.
            </p>
          }
        } @else {
          <p>
            Create Preparation Camp as a separate pre-PhD phase. Add research years and chapters in
            Manage roadmap.
          </p>
        }
      }
      @if (stale()) {
        <p class="warning">
          Your draft is retained. Refresh the revision and review it against the latest roadmap
          before submitting again.
        </p>
        <button type="button" class="button small" [disabled]="busy()" (click)="refresh()">
          Refresh and review
        </button>
      }
    </form>
    <footer class="pq-modal-footer">
      <button type="button" class="button" [disabled]="busy()" (click)="close()">Cancel</button
      ><button
        type="submit"
        form="roadmap-management-form"
        class="button"
        [class.destructive]="destructive()"
        [class.primary]="!destructive()"
        [disabled]="
          busy() ||
          stale() ||
          ((upgrade() || destructive()) && !confirmed()) ||
          (activation() && !activate())
        "
      >
        {{ busy() ? 'Working...' : action() }}
      </button>
    </footer>
  </dialog>`,
  styles: [
    `
      :host {
        display: contents;
      }
      dialog {
        width: min(560px, calc(100vw - 24px));
      }
      .pq-modal-body {
        overflow: auto;
        align-content: start;
      }
    `,
  ],
})
export class RoadmapEditor implements AfterViewInit {
  readonly command = input.required<RoadmapCommand>();
  readonly revision = input.required<number>();
  readonly context = input('');
  readonly activation = input(false);
  readonly upgrade = input(false);
  readonly closed = output<void>();
  readonly saved = output<RoadmapStructure>();
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly validation = viewChild(FormValidation);
  readonly title = signal('');
  readonly description = signal('');
  readonly mandatory = signal(true);
  readonly activate = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly stale = signal(false);
  readonly confirmation = signal('');
  readonly preview = signal<Preview | null>(null);
  private version = 0;
  private original = '';
  readonly destructive = computed(() => this.command().type.startsWith('delete-'));
  readonly checkpoint = computed(() => this.command().type.includes('checkpoint'));
  readonly heading = computed(() =>
    this.upgrade()
      ? 'Upgrade roadmap'
      : ((
          {
            setup: 'Set up your roadmap',
            'add-year': 'Add research year',
            'add-level': 'Add chapter',
            'add-checkpoint': 'Add checkpoint',
            'edit-checkpoint': 'Edit checkpoint',
            'delete-year': 'Delete empty year',
            'delete-level': 'Delete future chapter',
            'delete-checkpoint': 'Delete checkpoint',
          } as Partial<Record<RoadmapCommand['type'], string>>
        )[this.command().type] ?? 'Edit roadmap'),
  );
  readonly action = computed(() =>
    this.upgrade()
      ? 'Upgrade roadmap'
      : this.destructive()
        ? 'Confirm deletion'
        : this.command().type === 'setup'
          ? 'Set up roadmap'
          : this.command().type.startsWith('add-')
            ? this.heading()
            : 'Save changes',
  );
  readonly confirmed = computed(() =>
    this.upgrade()
      ? !!this.preview() && this.confirmation() === 'UPGRADE ROADMAP'
      : !!this.preview()?.canConfirm && this.confirmation() === 'DELETE',
  );
  ngAfterViewInit() {
    this.version = this.revision();
    this.title.set(this.command().title ?? '');
    this.description.set(this.command().description ?? '');
    this.mandatory.set(this.command().mandatory ?? true);
    this.original = this.draft();
    this.dialog().nativeElement.showModal();
    if (this.destructive() || this.upgrade()) this.loadPreview();
  }
  private draft() {
    return JSON.stringify([
      this.title(),
      this.description(),
      this.mandatory(),
      this.activate(),
      this.confirmation(),
    ]);
  }
  cancel(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.close();
  }
  close() {
    if (
      this.busy() ||
      (this.draft() !== this.original && !window.confirm('Discard unsaved roadmap changes?'))
    )
      return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  private loadPreview() {
    this.busy.set(true);
    this.api
      .change<Preview>(
        'POST',
        this.upgrade() ? 'roadmap/migration/preview' : 'roadmap/commands/preview',
        this.upgrade() ? {} : { revision: this.version, command: this.command() },
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.preview.set(value);
          this.version = value.revision;
          this.busy.set(false);
        },
        error: (error: unknown) => this.fail(error),
      });
  }
  refresh() {
    this.busy.set(true);
    this.api
      .get<RoadmapStructure>('roadmap/structure')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.version = value.revision;
          this.busy.set(false);
          this.stale.set(false);
          this.error.set('Latest revision loaded. Review your retained draft before saving.');
          this.confirmation.set('');
          if (this.destructive() || this.upgrade()) this.loadPreview();
        },
        error: (error: unknown) => this.fail(error),
      });
  }
  save(event: Event) {
    event.preventDefault();
    if (this.busy() || this.stale() || !this.validation()?.validate()) return;
    let command = this.command();
    if (!this.destructive() && !this.upgrade() && command.type !== 'setup')
      command = {
        ...command,
        title: this.title().trim(),
        ...(command.type !== 'add-year' ? { description: this.description().trim() } : {}),
        ...(this.checkpoint() ? { mandatory: this.mandatory() } : {}),
        ...(this.activation() ? { activate: this.activate() } : {}),
      };
    if ((this.destructive() || this.upgrade()) && !this.confirmed()) return;
    this.busy.set(true);
    this.error.set('');
    const proof = this.preview();
    const body = this.upgrade()
      ? {
          revision: this.version,
          digest: proof!.digest,
          fingerprint: proof!.fingerprint,
          confirmation: 'UPGRADE ROADMAP',
        }
      : {
          revision: this.version,
          command,
          ...(this.destructive() ? { digest: proof!.digest, confirmation: 'DELETE' } : {}),
        };
    this.api
      .change<RoadmapStructure>(
        'POST',
        this.upgrade()
          ? 'roadmap/migration/confirm'
          : this.destructive()
            ? 'roadmap/commands/confirm'
            : 'roadmap/commands',
        body,
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.busy.set(false);
          this.dialog().nativeElement.close();
          this.saved.emit(value);
          this.closed.emit();
        },
        error: (error: unknown) => this.fail(error),
      });
  }
  private fail(error: unknown) {
    this.busy.set(false);
    this.error.set(researchError(error));
    if ((error as { status?: number }).status === 409) this.stale.set(true);
    this.validation()?.serverErrors((error as { error?: { details?: unknown } }).error?.details);
  }
}
