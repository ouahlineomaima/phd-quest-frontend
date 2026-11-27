import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toasts } from './shared/components/toasts';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Toasts],
  template: '<router-outlet /><pq-toasts />',
  styleUrl: './app.scss',
})
export class App {}
