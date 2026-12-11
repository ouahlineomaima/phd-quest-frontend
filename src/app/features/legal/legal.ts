import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Brand } from '../../core/layout/brand';
import { ThemeSwitch } from '../../shared/components/theme-switch';

@Component({
  selector: 'pq-legal',
  imports: [RouterLink, Brand, ThemeSwitch],
  templateUrl: './legal.html',
  styleUrls: ['../landing/landing.scss', './legal.scss'],
})
export class Legal {
  private readonly route = inject(ActivatedRoute);
  private readonly data = toSignal(this.route.data, { initialValue: this.route.snapshot.data });
  readonly privacy = computed(() => this.data()['legal'] === 'privacy');
  readonly supportEmail = 'support@phd-quest.com';
  readonly year = new Date().getFullYear();
}
