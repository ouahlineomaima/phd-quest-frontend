import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class PresentationContext {
  readonly tab = crypto.randomUUID();
  readonly committed = new Subject<string>();
  readonly accountingChanged = new Subject<void>();
}
