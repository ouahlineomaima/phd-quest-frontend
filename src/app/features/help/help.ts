import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Badge, Card, PageHeader } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { PLANNING_PROMPTS } from './planning-prompts';
export function helpMatches(text: string, query: string) {
  const content = text.toLocaleLowerCase();
  return query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => content.includes(term));
}
@Component({
  selector: 'pq-help',
  standalone: true,
  imports: [RouterLink, Badge, Card, PageHeader, Icon],
  templateUrl: './help.html',
  styleUrl: './help.scss',
})
export class Help {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  readonly search = signal('');
  readonly selected = signal('welcome');
  private readonly index = signal<Record<string, string>>({});
  readonly prompts = PLANNING_PROMPTS;
  private readonly toasts = inject(ToastService);
  readonly copied = signal('');
  readonly sections = [
    ['welcome', 'Welcome'],
    ['getting-started', 'Getting started'],
    ['roadmap-guide', 'Research roadmap'],
    ['weekly-guide', 'Weekly planning'],
    ['connected-guide', 'Goals & connections'],
    ['resources-guide', 'Resources & references'],
    ['focus-guide', 'Research Focus Timer'],
    ['meetings-guide', 'Supervision'],
    ['skills-guide', 'Research Skill Tree'],
    ['gamification-guide', 'Gamification'],
    ['challenges-guide', 'Personal challenges'],
    ['activity-guide', 'Activity & streak calendar'],
    ['social-guide', 'Friends, competitions & notifications'],
    ['notification-guide', 'Notifications & reminders'],
    ['recovery-guide', 'Backup & recovery'],
    ['account-guide', 'Account & sessions'],
    ['troubleshooting', 'Troubleshooting'],
    ['toolkit', 'AI Agent Toolkit'],
    ['examples', 'JSON examples'],
  ];
  readonly results = computed(() => this.sections.filter(([id]) => this.matches(id)));
  constructor() {
    afterNextRender(() => {
      const text: Record<string, string> = {};
      this.element.nativeElement
        .querySelectorAll<HTMLElement>('section[data-help-topic]')
        .forEach((section) => {
          text[section.id] = section.textContent ?? '';
        });
      this.index.set(text);
      this.openFragment(this.route.snapshot.fragment);
    });
    this.route.fragment
      .pipe(takeUntilDestroyed())
      .subscribe((fragment) => this.openFragment(fragment));
  }
  matches(id: string) {
    return helpMatches(this.index()[id] ?? '', this.search());
  }
  visible(id: string) {
    return this.search().trim() ? this.matches(id) : this.selected() === id;
  }
  select(id: string) {
    this.search.set('');
    this.selected.set(id);
    void this.router.navigate([], { relativeTo: this.route, fragment: id, replaceUrl: true });
  }
  private openFragment(fragment: string | null) {
    if (!fragment) return;
    const id = fragment.startsWith('prompt-') ? 'toolkit' : fragment;
    if (!this.sections.some((section) => section[0] === id)) return;
    this.search.set('');
    this.selected.set(id);
    setTimeout(() => {
      if (this.destroy.destroyed) return;
      const target = this.element.nativeElement.querySelector<HTMLElement>(
        '#' + CSS.escape(fragment),
      );
      let parent = target?.parentElement;
      while (parent && parent !== this.element.nativeElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
        parent = parent.parentElement;
      }
      target?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  @HostListener('click', ['$event']) followSection(event: MouseEvent) {
    const anchor = event.target instanceof Element ? event.target.closest('a') : null;
    if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url = new URL(anchor.href);
    if (url.origin === location.origin && url.pathname === '/app/help' && url.hash) {
      event.preventDefault();
      const id = url.hash.slice(1);
      void this.router.navigate([], { relativeTo: this.route, fragment: id });
      this.openFragment(id);
    }
  }
  async copy(id: string, text: string) {
    this.copied.set('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
    } catch {
      if (!this.fallbackCopy(text)) {
        this.toasts.show(
          'Clipboard access is unavailable. Open the text and copy it manually.',
          'error',
        );
        return;
      }
    }
    this.copied.set(id);
    this.toasts.show('Full prompt copied. Paste it into your AI agent.', 'success');
  }
  private fallbackCopy(text: string): boolean {
    const previous = document.activeElement,
      area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    area.setAttribute('aria-hidden', 'true');
    document.body.appendChild(area);
    try {
      area.focus();
      area.select();
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      area.remove();
      if (previous instanceof HTMLElement) previous.focus();
    }
  }
}
