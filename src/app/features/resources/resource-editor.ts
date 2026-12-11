import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { ResourceData } from './resource-data';
import type { ResourceFields, ResourceRecord, ResourceTarget } from './resource.models';
import { detectedProvider, safeResourceUrl } from './resource.models';
import { FormValidation } from '../../shared/components/form-validation';
import { Icon } from '../../shared/components/icon/icon';
import { Disclosure } from '../../shared/components/disclosure';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
import { AuthSession } from '../../core/auth/auth-session';
import { Select } from '../../shared/components/select';
@Component({
  selector: 'pq-resource-editor',
  standalone: true,
  imports: [FormValidation, Icon, Disclosure, Select],
  templateUrl: './resource-editor.html',
  styleUrl: './resource-ui.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class ResourceEditor {
  readonly resource = input<ResourceRecord | null>(null);
  readonly target = input<ResourceTarget | null>(null);
  readonly closed = output<void>();
  readonly saved = output<ResourceRecord>();
  readonly data = inject(ResourceData);
  private readonly destroy = inject(DestroyRef);
  private readonly auth = inject(AuthSession);
  private readonly accountGeneration = this.auth.generation();
  private readonly alive = () =>
    !this.destroy.destroyed &&
    this.auth.generation() === this.accountGeneration &&
    this.auth.state().kind === 'authenticated';
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly form = signal<ResourceFields>({
    title: '',
    url: '',
    categoryId: '',
    provider: '',
    description: '',
  });
  readonly busy = signal(false);
  readonly error = signal('');
  readonly duplicate = signal(false);
  readonly duplicateResource = signal<ResourceRecord | null>(null);
  readonly categoriesReady = signal(false);
  readonly availableCategories = computed(() =>
    this.data
      .selectorCategories()
      .filter((row) => !row.archivedAt || row.id === this.resource()?.categoryId),
  );
  readonly categoryOptions = computed(() => [
    { value: '', label: 'Select category' },
    ...this.availableCategories().map((row) => ({
      value: row.id,
      label: row.name + (row.archivedAt ? ' (archived)' : ''),
    })),
  ]);
  private initial = '';
  private manualProvider = false;
  readonly dirty = computed(() => JSON.stringify(this.form()) !== this.initial);
  constructor() {
    afterNextRender(() => {
      const row = this.resource();
      this.form.set(
        row
          ? {
              title: row.title,
              url: row.url,
              categoryId: row.categoryId,
              provider: row.provider,
              description: row.description,
            }
          : { title: '', url: '', categoryId: '', provider: '', description: '' },
      );
      this.manualProvider = !!row;
      this.initial = JSON.stringify(this.form());
      this.loadCategories();
      this.dialog().nativeElement.showModal();
    });
  }
  loadCategories() {
    this.data
      .loadCategories()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => this.categoriesReady.set(true),
        error: (error: unknown) => this.error.set(researchError(error)),
      });
  }
  field(field: keyof ResourceFields, event: Event | string) {
    const value = typeof event === 'string' ? event : (event.target as HTMLInputElement).value;
    this.form.update((form) => ({
      ...form,
      [field]: value,
      ...(field === 'url' && !this.manualProvider ? { provider: detectedProvider(value) } : {}),
    }));
    if (field === 'provider') this.manualProvider = !!value.trim();
    this.duplicate.set(false);
    this.duplicateResource.set(null);
    this.error.set('');
  }
  detect() {
    this.manualProvider = false;
    this.form.update((form) => ({ ...form, provider: detectedProvider(form.url) }));
  }
  save(reuse?: 'reuse' | 'restore') {
    if (this.busy()) return;
    if (!safeResourceUrl(this.form().url)) {
      this.error.set('Use an HTTP or HTTPS URL without embedded credentials.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const input = {
      ...this.form(),
      provider: this.form().provider?.trim() || detectedProvider(this.form().url),
    };
    const row = this.resource();
    const request: Observable<ResourceRecord | { resource: ResourceRecord; reused: boolean }> = row
      ? this.data.edit(row, input)
      : this.data.create({
          ...input,
          ...(this.target() ? { links: [this.target()!] } : {}),
          ...(reuse ? { reuseExisting: true, archivedResolution: reuse } : {}),
        });
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (result) => {
        if (!this.alive()) return;
        const saved = 'resource' in result ? result.resource : result;
        this.busy.set(false);
        this.initial = JSON.stringify(this.form());
        this.toast.show(
          row
            ? 'Resource changes saved.'
            : 'resource' in result && result.reused
              ? 'Existing resource reused.'
              : 'Resource added.',
          'success',
        );
        this.saved.emit(saved);
        this.dialog().nativeElement.close();
        this.closed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(researchError(error));
        const body: unknown = error instanceof HttpErrorResponse ? error.error : null;
        if (
          !row &&
          error instanceof HttpErrorResponse &&
          error.status === 409 &&
          body !== null &&
          typeof body === 'object' &&
          'code' in body &&
          body.code === 'RESOURCE_DUPLICATE'
        ) {
          this.duplicate.set(true);
          this.error.set('');
          const details = 'details' in body && Array.isArray(body.details) ? body.details : [];
          const match = details.find(
            (item: unknown) => !!item && typeof item === 'object' && 'resourceId' in item,
          );
          const id = match && typeof match.resourceId === 'string' ? match.resourceId : '';
          if (id)
            this.data
              .detail(id)
              .pipe(takeUntilDestroyed(this.destroy))
              .subscribe({
                next: (existing) => this.duplicateResource.set(existing),
                error: (failure: unknown) => this.error.set(researchError(failure)),
              });
        }
      },
    });
  }
  close() {
    if (this.busy() || (this.dirty() && !window.confirm('Discard unsaved resource changes?')))
      return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  cancel(event: Event) {
    event.preventDefault();
    this.close();
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.dirty() || this.busy()) event.preventDefault();
  }
}
