import { DestroyRef, Injectable, inject, effect } from '@angular/core';
import { Router } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';
import type { NoticePresentation } from './social.models';
import { AuthSession } from '../../core/auth/auth-session';
import { Celebrations } from '../../core/services/celebrations';
import type { NoticePage } from './social.models';
export function desktopContent(notice: NoticePresentation, detailed = false) {
  const title =
    notice.desktopTitle ?? (notice.milestone ? 'Research milestone' : 'PhD Quest update');
  const summary =
    title === 'New friend request'
      ? 'Open PhD Quest to respond.'
      : title.includes('ready')
        ? 'Review and validate manually in PhD Quest.'
        : title.includes('task')
          ? title
          : 'Open PhD Quest for details.';
  return {
    title,
    body: (detailed ? notice.title + '. ' + summary : summary)
      .split('')
      .map((char) => (char.charCodeAt(0) < 32 ? ' ' : char))
      .join('')
      .slice(0, 220),
  };
}
@Injectable({ providedIn: 'root' })
export class NotificationDelivery {
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly desktop = new Set<Notification>();
  private readonly effects = inject(Celebrations);
  private details = false;
  configure(value: NoticePage['experience']) {
    if (value) {
      this.effects.configure(value.celebrations);
      this.effects.configureReminder(value.reminderSound);
      this.details = value.desktopDetails;
    }
  }
  constructor() {
    const auth = inject(AuthSession);
    effect(() => {
      auth.generation();
      this.clear();
      this.effects.reset();
      this.details = false;
    });
    inject(DestroyRef).onDestroy(() => this.clear());
  }
  clear() {
    for (const item of this.desktop) item.close();
    this.desktop.clear();
  }
  present(notice: NoticePresentation) {
    if (notice.toast) {
      if (notice.milestone)
        this.toast.showAchievement({
          code: 'research:' + notice.id,
          title: notice.title,
          description: notice.description,
          icon: notice.route === '/app/challenges' ? 'medal' : 'trophy',
          label: notice.route === '/app/challenges' ? 'Challenge completed' : 'Research milestone',
          route: notice.route,
        });
      else if (notice.reminderKind && notice.reminderKind in reminderPresentation) {
        const meta = reminderPresentation[notice.reminderKind];
        this.toast.showReminder({
          id: notice.id,
          title: notice.title,
          description:
            notice.reminderKind === 'tasks'
              ? 'Choose one small task and keep your momentum.'
              : notice.description,
          category: meta.category,
          icon: meta.icon,
          route: notice.route,
          action: meta.action,
          sound: notice.reminderSoundAllowed === true,
        });
      } else
        this.toast.showReadiness(
          notice.title + ' — ' + notice.description,
          notice.positive ? 'success' : 'info',
        );
    }
    if (notice.desktop && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const detailed = notice.desktopDetails ?? this.details;
        const content = desktopContent(notice, detailed);
        const item = new Notification(content.title, { body: content.body, tag: notice.id });
        this.desktop.add(item);
        item.onclose = () => this.desktop.delete(item);
        item.onclick = () => {
          window.focus();
          void this.router.navigateByUrl('/app/notifications');
          item.close();
        };
        // Native platforms may retain notifications after page teardown; close ours explicitly.
        setTimeout(() => {
          item.close();
          this.desktop.delete(item);
        }, 30000);
      } catch {
        /* Unsupported page-based notifications remain in the center. */
      }
    }
  }
}
export const reminderPresentation = {
  tasks: { category: 'Daily tasks', icon: 'check', action: "View today's tasks" },
  streak: { category: 'Streak at risk', icon: 'flame', action: 'View activity' },
  goals: { category: 'Goal deadline', icon: 'target', action: 'View goal' },
  meetings: { category: 'Supervisor meeting', icon: 'calendar', action: 'View meeting' },
  competitions: { category: 'Competition deadline', icon: 'trophy', action: 'View competition' },
} as const;
