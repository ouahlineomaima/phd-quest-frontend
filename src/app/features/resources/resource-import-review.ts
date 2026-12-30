import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResearchApi, researchError } from '../../core/services/research-api';
import type { Goal } from '../../core/services/research-api';
import { ResourceData } from './resource-data';
import type { ResourceImportPreview, ResourceResolutions } from './resource.models';
import type { WeeklyImportInput } from '../weekly-plan/models/weekly-plan.models';
import { GoalPicker } from '../goals/goal-picker';
import { Disclosure } from '../../shared/components/disclosure';
import { Select } from '../../shared/components/select';
import { Badge } from '../../shared/components/ui';
@Component({
  selector: 'pq-resource-import-review',
  standalone: true,
  imports: [Disclosure, GoalPicker, Select, Badge],
  templateUrl: './resource-import-review.html',
  styleUrl: './resource-ui.scss',
})
export class ResourceImportReview {
  readonly plan = input.required<WeeklyImportInput>();
  readonly preview = input<ResourceImportPreview | null>(null);
  readonly resolutions = input<ResourceResolutions>({});
  readonly disabled = input(false);
  readonly mode = input<'conflicts' | 'validated'>('conflicts');
  readonly pending = input(false);
  readonly changed = output<ResourceResolutions>();
  readonly data = inject(ResourceData);
  readonly goals = signal<Goal[]>([]);
  readonly error = signal('');
  readonly categories = computed(() => [
    ...new Set(
      (this.preview()?.conflicts ?? []).flatMap((issue) => {
        if (!issue.code.startsWith('RESOURCE_CATEGORY')) return [];
        const source = this.plan().resourceImport?.resources.find(
          (row) => row.id === issue.id || row.category.trim().toLowerCase() === issue.id,
        );
        return source ? [source.category] : [];
      }),
    ),
  ]);
  readonly aliases = computed(() =>
    (this.plan().resourceImport?.links?.goals ?? []).filter(
      (row) =>
        this.resolutions().goals?.some((choice) => choice.sourceId === row.goalId) ||
        this.preview()?.conflicts.some(
          (issue) => issue.id === row.goalId && issue.code.startsWith('RESOURCE_TARGET'),
        ),
    ),
  );
  readonly archivedResources = computed(
    () =>
      this.plan().resourceImport?.resources.filter(
        (row) =>
          this.resolutions().archivedResources?.some((choice) => choice.resourceId === row.id) ||
          this.preview()?.conflicts.some(
            (issue) => issue.code === 'RESOURCE_ARCHIVED' && issue.id === row.id,
          ),
      ) ?? [],
  );
  constructor() {
    const destroy = inject(DestroyRef);
    this.data
      .loadCategories()
      .pipe(takeUntilDestroyed(destroy))
      .subscribe({ error: (error: unknown) => this.error.set(researchError(error)) });
    if (this.mode() === 'conflicts')
      inject(ResearchApi)
        .get<Goal[]>('goals')
        .pipe(takeUntilDestroyed(destroy))
        .subscribe({
          next: (goals) => this.goals.set(goals),
          error: (error: unknown) => this.error.set(researchError(error)),
        });
  }
  categoryValue(name: string) {
    const row = this.resolutions().categories?.find((row) => row.category === name);
    return row ? (row.action === 'map' ? 'map:' + row.categoryId : row.action) : '';
  }
  category(name: string, value: string) {
    const prior = (this.resolutions().categories ?? []).filter((row) => row.category !== name);
    if (!value) {
      this.changed.emit({ ...this.resolutions(), categories: prior });
      return;
    }
    const choice: NonNullable<ResourceResolutions['categories']>[number] = value.startsWith('map:')
      ? { category: name, action: 'map', categoryId: value.slice(4) }
      : { category: name, action: value as 'create' | 'restore' | 'reuse' };
    this.changed.emit({ ...this.resolutions(), categories: [...prior, choice] });
  }
  archivedValue(id: string) {
    return this.resolutions().archivedResources?.find((row) => row.resourceId === id)?.action ?? '';
  }
  archived(id: string, value: string) {
    const prior = (this.resolutions().archivedResources ?? []).filter(
      (row) => row.resourceId !== id,
    );
    this.changed.emit({
      ...this.resolutions(),
      archivedResources: value
        ? [...prior, { resourceId: id, action: value === 'restore' ? 'restore' : 'reuse' }]
        : prior,
    });
  }
  categoryOptions(name: string) {
    const match = this.data
      .categories()
      .find((row) => row.name.toLowerCase() === name.trim().toLowerCase());
    const hasMetadataConflict = this.preview()?.conflicts.some(
      (issue) =>
        issue.code === 'RESOURCE_CATEGORY_CONFLICT' &&
        this.plan().resourceImport?.resources.some(
          (row) => row.id === issue.id && row.category === name,
        ),
    );
    return [
      { value: '', label: 'Choose a resolution' },
      ...(!match ? [{ value: 'create', label: 'Create custom category' }] : []),
      ...(match?.archivedAt
        ? [{ value: 'restore', label: 'Restore matching archived category' }]
        : []),
      ...(match || hasMetadataConflict
        ? [{ value: 'reuse', label: 'Preserve saved category and metadata' }]
        : []),
      ...this.data
        .selectorCategories()
        .filter((row) => !row.archivedAt)
        .map((row) => ({ value: 'map:' + row.id, label: 'Map to ' + row.name })),
    ];
  }
  categoryIssues(name: string) {
    return (
      this.preview()?.conflicts.filter(
        (issue) =>
          issue.code.startsWith('RESOURCE_CATEGORY') &&
          this.plan().resourceImport?.resources.some(
            (row) =>
              row.category === name &&
              (row.id === issue.id || name.trim().toLowerCase() === issue.id),
          ),
      ) ?? []
    );
  }
  unhandledIssues() {
    return (
      this.preview()?.conflicts.filter(
        (issue) =>
          !issue.code.startsWith('RESOURCE_CATEGORY') &&
          issue.code !== 'RESOURCE_ARCHIVED' &&
          !this.aliases().some((row) => row.goalId === issue.id),
      ) ?? []
    );
  }
  selectedGoal(id: string) {
    const value = this.resolutions().goals?.find((row) => row.sourceId === id)?.goalId;
    return value ? [value] : [];
  }
  mapGoal(id: string, values: string[]) {
    const prior = (this.resolutions().goals ?? []).filter((row) => row.sourceId !== id);
    this.changed.emit({
      ...this.resolutions(),
      goals: values.length ? [...prior, { sourceId: id, goalId: values[0] }] : prior,
    });
  }
  resourceTitle(id: string) {
    return (
      this.preview()?.resources.find((row) => row.resource.id === id)?.resource.title ?? 'Resource'
    );
  }
  targetTitle(type: string, ref: string) {
    if (type === 'goal')
      return this.goals().find((goal) => goal.id === ref)?.title ?? 'Imported Weekly Goal';
    return (
      this.plan().tasks.find((task) => this.plan().weekId + ':' + task.id === ref)?.title ??
      'Existing task'
    );
  }
}
