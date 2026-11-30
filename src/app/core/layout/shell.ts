import { GoalDetails } from '../../features/goals/goal-details';
import { FocusTimer } from '../services/focus-timer.service';
import type { ElementRef } from '@angular/core';
import { Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { Icon } from '../../shared/components/icon/icon';
import { ThemeService } from '../services/theme.service';
import { NAVIGATION } from '../navigation/navigation';
import { Brand } from './brand';
import { HealthService } from '../services/health.service';
import { GamificationHeader } from './gamification-header';
import { PlanningEditor } from '../../features/weekly-plan/components/planning-editor';
import { PlanningApi } from '../../features/weekly-plan/services/planning-api';
import { GamificationState } from '../services/gamification.service';
import { AuthSession } from '../auth/auth-session';
import { ResearchScope, PRIVATE_RESEARCH_PROVIDERS } from '../auth/research-scope';
import { AccountMenu } from '../../features/account/account-menu';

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
    GoalDetails,
    AccountMenu,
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
  readonly quickOpen = signal(false);
  readonly quickTop = signal(60);
  private readonly quick = viewChild<ElementRef<HTMLElement>>('quick');
  readonly focus = inject(FocusTimer);
  readonly theme = inject(ThemeService);
  readonly links = NAVIGATION;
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
            (link.path === '/app/supervisor-meetings' &&
              /^\/app\/supervisor-meetings\/[a-f0-9]{24}$/.test(path)),
        )?.title ??
        (path === '/app/account'
          ? 'Account'
          : path === '/app/setup'
            ? 'Journey setup'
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
        ? this.sidebar()?.nativeElement.querySelector<HTMLAnchorElement>('a')?.focus()
        : undefined,
    );
  }
  closeDrawer() {
    if (this.drawer() && this.mobile()) this.menu()?.nativeElement.focus();
    this.drawer.set(false);
  }
  trapFocus(event: KeyboardEvent) {
    if (!this.mobile() || !this.drawer() || event.key !== 'Tab') return;
    const items = this.sidebar()?.nativeElement.querySelectorAll<HTMLElement>('a, button');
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
    const menu = this.quick()?.nativeElement;
    if (!menu) return;
    if (menu.matches(':popover-open')) {
      menu.hidePopover();
      return;
    }
    this.quickTop.set(
      Math.max(
        8,
        Math.min(
          window.innerHeight - 200,
          (event.currentTarget as HTMLElement).getBoundingClientRect().bottom + 10,
        ),
      ),
    );
    menu.showPopover();
    menu.querySelector<HTMLButtonElement>('button')?.focus();
  }
  closeQuick() {
    const menu = this.quick()?.nativeElement;
    if (menu?.matches(':popover-open')) menu.hidePopover();
  }
  quickCreate(kind: 'create-task' | 'create-plan' | 'create-goal') {
    this.closeQuick();
    this.planning.open(kind, { date: this.calendar.summary()?.todayActivity.date });
  }
}
