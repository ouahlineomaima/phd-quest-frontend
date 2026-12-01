import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Brand } from '../../core/layout/brand';
import { ThemeSwitch } from '../../shared/components/theme-switch';

@Component({
  selector: 'pq-auth-shell',
  standalone: true,
  imports: [RouterLink, RouterOutlet, Brand, ThemeSwitch],
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.scss',
})
export class AuthShell {}
