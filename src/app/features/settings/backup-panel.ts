import { Notification } from '../../shared/components/notification';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { ElementRef } from '@angular/core';
import { researchErrorDetails } from '../../core/services/research-api';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timeout } from 'rxjs';
import { Loading } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Router } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { watchResearchChanges } from '../../core/auth/research-scope';
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
interface BackupPreview {
  socialImpact?: {
    policy: 'withdraw-unfinished-competitions';
    competitions: number;
    message: string;
  };
  exportedAt: string;
  schemaVersion: number;
  settings: { timezone: string };
  preparationCampAdded?: boolean;
  goalMigration?: { created: number; reused: number; validated: number; taskAssociations: number };
  counts: Record<string, number>;
  digest: string;
  revision: number;
}
@Component({
  selector: 'pq-backup-panel',
  standalone: true,
  imports: [Notification, Loading, Icon],
  templateUrl: './backup-panel.html',
  styleUrl: './backup-panel.scss',
})
export class BackupPanel {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('restoreDialog');
  private source: unknown;
  private sequence = 0;
  readonly stage = signal<
    'idle' | 'reading' | 'validating' | 'preview' | 'restoring' | 'error' | 'success'
  >('idle');
  readonly busy = computed(() => ['reading', 'validating', 'restoring'].includes(this.stage()));
  readonly exporting = signal(false);
  readonly exportMessage = signal('');
  readonly exportFailed = signal(false);
  readonly preview = signal<BackupPreview | null>(null);
  readonly error = signal('');
  readonly filename = signal('');
  confirmation = '';
  constructor() {
    watchResearchChanges(() => {
      if (this.stage() === 'preview') {
        this.preview.set(null);
        this.confirmation = '';
        this.fail('Research changed. Validate the backup again before restoring.');
      }
    });
    this.destroy.onDestroy(() => {
      this.sequence++;
      this.source = undefined;
      this.preview.set(null);
      this.confirmation = '';
    });
  }
  readonly sections = [
    ['weeklyPlans', 'Weekly plans'],
    ['xpTransactions', 'XP transactions'],
    ['dailyActivity', 'Activity days'],
    ['roadmapLevels', 'Roadmap levels (including preparation)'],
    ['roadmapState', 'Roadmap years and flexible structure'],
    ['goals', 'Goals'],
    ['achievements', 'Achievements'],
    ['focusSessions', 'Saved focus sessions'],
    ['supervisors', 'Supervisor profiles'],
    ['supervisorMeetings', 'Meetings (including preparation and follow-up actions)'],
    ['skillCategories', 'Skill categories'],
    ['researchSkills', 'Research skills (including history and evidence)'],
    ['skillTreeState', 'Skill Tree initialization state'],
    ['resourceCategories', 'Resource categories'],
    ['resources', 'Resources'],
    ['resourceLinks', 'Resource associations'],
  ];
  export() {
    if (this.exporting() || this.busy()) return;
    this.exporting.set(true);
    this.exportMessage.set('');
    this.exportFailed.set(false);
    this.http
      .get<{ exportedAt: string }>('/api/backup/export')
      .pipe(timeout(60000), takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (backup) => {
          const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
          const url = URL.createObjectURL(blob),
            link = document.createElement('a');
          link.href = url;
          link.download = 'phd-quest-backup-' + backup.exportedAt.slice(0, 10) + '.json';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.exporting.set(false);
          this.exportMessage.set('Backup download started. Keep the JSON file somewhere safe.');
        },
        error: (e) => {
          this.exporting.set(false);
          this.exportFailed.set(true);
          this.exportMessage.set(this.message(e));
        },
      });
  }
  async choose(event: Event) {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0];
    input.value = '';
    if (!file || this.busy() || this.exporting()) return;
    const sequence = ++this.sequence;
    this.source = undefined;
    this.preview.set(null);
    this.confirmation = '';
    this.error.set('');
    this.filename.set(file.name);
    this.stage.set('reading');
    this.dialog().nativeElement.showModal();
    if (!file.name.toLowerCase().endsWith('.json') || file.size > MAX_BACKUP_BYTES) {
      this.fail('Choose a JSON backup file no larger than 20 MiB.');
      return;
    }
    let source: unknown;
    try {
      source = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    } catch {
      if (sequence === this.sequence)
        this.fail('The file could not be read as JSON. Select a valid exported backup.');
      return;
    }
    if (sequence !== this.sequence || this.destroy.destroyed) return;
    this.source = source;
    this.validate();
  }
  validate() {
    if (this.source === undefined || this.stage() === 'restoring' || this.stage() === 'validating')
      return;
    this.confirmation = '';
    this.preview.set(null);
    this.error.set('');
    this.stage.set('validating');
    this.http
      .post<BackupPreview>('/api/backup/preview', { backup: this.source })
      .pipe(timeout(60000), takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (preview) => {
          this.preview.set(preview);
          this.stage.set('preview');
        },
        error: (e) => this.fail(this.message(e)),
      });
  }
  restore() {
    const preview = this.preview();
    if (this.stage() !== 'preview' || !preview || this.confirmation !== 'REPLACE ALL DATA') return;
    this.stage.set('restoring');
    this.error.set('');
    this.http
      .post('/api/backup/import', {
        backup: this.source,
        confirmation: this.confirmation,
        digest: preview.digest,
        revision: preview.revision,
      })
      .pipe(timeout(90000), takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.stage.set('success');
          this.source = undefined;
          this.confirmation = '';
          this.preview.set(null);
          this.dialog().nativeElement.close();
          const state = this.auth.state(),
            owner = state.kind === 'authenticated' ? state.workspace.id : null;
          void this.auth.researchReset().then(() => {
            const next = this.auth.state();
            if (next.kind === 'authenticated' && next.workspace.id === owner)
              void this.router.navigateByUrl('/app/dashboard');
          });
        },
        error: (e) => {
          this.confirmation = '';
          this.fail(
            this.message(e) + ' Reload the workspace to check its saved state before trying again.',
          );
        },
      });
  }
  canValidate() {
    return this.source !== undefined;
  }
  close() {
    if (this.busy()) return;
    this.sequence++;
    this.dialog().nativeElement.close();
    this.source = undefined;
    this.preview.set(null);
    this.confirmation = '';
    this.stage.set('idle');
  }
  reload() {
    void this.router.navigateByUrl('/app/dashboard');
  }
  private fail(message: string) {
    this.error.set(message);
    this.stage.set('error');
  }
  private message(error: unknown) {
    return researchErrorDetails(error);
  }
}
