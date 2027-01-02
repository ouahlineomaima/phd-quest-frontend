import { FocusTimer } from '../services/focus-timer.service';
import type { ElementRef } from '@angular/core';
import { Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeSwitch } from '../../shared/components/theme-switch';
import { NAVIGATION, NAVIGATION_GROUPS } from '../navigation/navigation';
import { Popover } from '../../shared/components/popover';
import { Tooltip } from '../../shared/components/tooltip';
import { Brand } from './brand';
import { HealthService } from '../services/health.service';
import { GamificationHeader } from './gamification-header';
import { PlanningEditor } from '../../features/weekly-plan/components/planning-editor';
import { PlanningApi } from '../../features/weekly-plan/services/planning-api';
import { GamificationState } from '../services/gamification.service';
import { AchievementsState } from '../services/achievements.service';
import { AuthSession } from '../auth/auth-session';
import { ResearchScope, PRIVATE_RESEARCH_PROVIDERS } from '../auth/research-scope';
import { AccountMenu } from '../../features/account/account-menu';
import { ResourceData } from '../../features/resources/resource-data';
import { NotificationBell } from '../../features/social/notification-bell';

@Component({
  selector: 'pq-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Icon,
    Brand,
    GamificationHeader,
    PlanningEditor,
    AccountMenu,
    ThemeSwitch,
    Popover,
    Tooltip,
    NotificationBell,
  ],
  providers: PRIVATE_RESEARCH_PROVIDERS,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: {
    '[attr.data-private-generation]': 'scope.generation',
    '[class.collapsed]': 'collapsed() && !mobile()',
    '[class.skills-layout]': "page() === 'Research Skill Tree'",
    '(document:keydown.escape)': 'closeDrawer()',
  },
})
export class Shell {
  readonly scope = inject(ResearchScope);
  readonly auth = inject(AuthSession);
  readonly planning = inject(PlanningApi);
  readonly calendar = inject(GamificationState);
  private readonly achievements = inject(AchievementsState);
  readonly quickOpen = signal(false);
  private readonly quick = viewChild<Popover>('quickMenu');
  readonly focus = inject(FocusTimer);
  readonly links = NAVIGATION;
  readonly groups = NAVIGATION_GROUPS;
  readonly health = inject(HealthService);
  readonly collapsed = signal(false);
  readonly drawer = signal(false);
  readonly mobile = signal(window.matchMedia('(max-width: 760px)').matches);
  readonly page = signal('Dashboard');
  readonly meetingDetail = signal(false);
  private readonly player = viewChild(GamificationHeader);
  private readonly sidebar = viewChild<ElementRef<HTMLElement>>('sidebar');
  private readonly menu = viewChild<ElementRef<HTMLButtonElement>>('menu');

  constructor() {
    inject(ResourceData)
      .loadCategories()
      .pipe(takeUntilDestroyed())
      .subscribe({
        error: () => {
          /* Resource views provide contextual retry; never block the shell. */
        },
      });
    this.scope.achievementsChanged
      .pipe(takeUntilDestroyed())
      .subscribe((silent) => this.achievements.changed(silent));
    const router = inject(Router);
    const title = inject(Title);
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => {
      this.mobile.set(media.matches);
      this.drawer.set(false);
    };
    media.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => media.removeEventListener('change', update));
    const selectPage = (url: string) => {
      const path = url.split(/[?#]/)[0];
      const name =
        this.links.find(
          (link) =>
            link.path === path ||
            (link.path === '/app/weekly-plan' &&
              /^\/app\/weekly-plan\/[a-f0-9]{24}\/review$/.test(path)) ||
            (link.path === '/app/supervisor-meetings' &&
              /^\/app\/supervisor-meetings\/[a-f0-9]{24}$/.test(path)),
        )?.title ??
        (path === '/app/roadmap/manage'
          ? 'Manage roadmap'
          : path === '/app/account'
            ? 'Account'
            : path === '/app/setup'
              ? 'Journey setup'
              : path === '/app/notifications'
                ? 'Notifications'
                : 'Page not found');
      this.page.set(name);
      this.meetingDetail.set(/^\/app\/supervisor-meetings\/[a-f0-9]{24}$/.test(path));
      title.setTitle(`${name} - PhD Quest`);
      this.closeDrawer();
      this.player()?.close(false);
    };
    selectPage(router.url);
    router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) selectPage(event.urlAfterRedirects);
    });
  }
  openDrawer() {
    this.player()?.close(false);
    this.drawer.set(true);
    requestAnimationFrame(() =>
      this.scope.active()
        ? this.sidebar()?.nativeElement.querySelector<HTMLButtonElement>('.drawer-close')?.focus()
        : undefined,
    );
  }
  closeDrawer() {
    const restore = this.drawer() && this.mobile();
    this.drawer.set(false);
    if (restore)
      requestAnimationFrame(() => {
        if (this.scope.active() && !this.drawer() && this.mobile())
          this.menu()?.nativeElement.focus();
      });
  }
  trapFocus(event: KeyboardEvent) {
    if (!this.mobile() || !this.drawer() || event.key !== 'Tab') return;
    const items = [
      ...(this.sidebar()?.nativeElement.querySelectorAll<HTMLElement>('a, button') ?? []),
    ].filter((item) => item.getClientRects().length > 0 && !item.hasAttribute('disabled'));
    if (!items?.length) return;
    const first = items[0],
      last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  toggleQuick(event: Event) {
    this.closeDrawer();
    this.player()?.close(false);
    this.quick()?.toggle(event.currentTarget as HTMLElement);
  }
  closeQuick() {
    this.quick()?.close(false);
  }
  quickCreate(kind: 'create-task' | 'create-plan' | 'create-goal') {
    this.closeQuick();
    this.planning.open(kind, { date: this.calendar.summary()?.todayActivity.date });
  }
}
