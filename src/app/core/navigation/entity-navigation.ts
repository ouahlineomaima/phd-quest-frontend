import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PlanningApi } from '../../features/weekly-plan/services/planning-api';
export interface EntityDestination {
  targetType: 'resource' | 'task' | 'goal';
  targetRef: string;
}
/** Internal navigation always passes through the existing authenticated route guards. */
@Injectable()
export class EntityNavigation {
  private readonly router = inject(Router);
  private readonly planning = inject(PlanningApi);
  open(entity: EntityDestination) {
    if (this.planning.dismissCurrent && !this.planning.dismissCurrent())
      return Promise.resolve(false);
    if (entity.targetType === 'resource')
      return this.router.navigate(['/app/resources'], {
        queryParams: { resource: entity.targetRef },
      });
    if (entity.targetType === 'goal')
      return this.router.navigate(['/app/goals'], { queryParams: { goal: entity.targetRef } });
    const [weekId, taskId] = entity.targetRef.split(':');
    return this.router.navigate(['/app/weekly-plan'], { queryParams: { weekId, task: taskId } });
  }
}
