import { ResearchPreferences } from './research-preferences';
import { BackupPanel } from './backup-panel';
import { Component, inject } from '@angular/core';
import { Badge, Card, Loading, PageHeader, SectionHeading } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeSwitch } from '../../shared/components/theme-switch';
import { HealthService } from '../../core/services/health.service';
import { GamificationState } from '../../core/services/gamification.service';
import { NotificationPreferences } from './notification-preferences';
@Component({
  selector: 'pq-settings',
  standalone: true,
  imports: [
    Badge,
    Card,
    Loading,
    PageHeader,
    SectionHeading,
    Icon,
    BackupPanel,
    ThemeSwitch,
    NotificationPreferences,
    ResearchPreferences,
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  readonly health = inject(HealthService);
  readonly gamification = inject(GamificationState);
}
