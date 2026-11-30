import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { ThemeService } from '../../core/services/theme.service';
import { Brand } from '../../core/layout/brand';
import { Icon } from '../../shared/components/icon/icon';

@Component({
  selector: 'pq-auth-shell',
  standalone: true,
  imports: [RouterLink, RouterOutlet, Brand, Icon],
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.scss',
})
export class AuthShell {
  readonly theme = inject(ThemeService);
}
