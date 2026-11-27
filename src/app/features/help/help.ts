import { Component, inject, signal } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { RouterLink } from '@angular/router';
import { Badge, Card, PageHeader } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { PLANNING_PROMPTS } from './planning-prompts';
@Component({
  selector: 'pq-help',
  standalone: true,
  imports: [RouterLink, Badge, Card, PageHeader, Icon],
  templateUrl: './help.html',
  styleUrl: './help.scss',
})
export class Help {
  readonly prompts = PLANNING_PROMPTS;
  private readonly toasts = inject(ToastService);
  readonly copied = signal('');
  readonly sections = [
    ['welcome', 'Welcome'],
    ['getting-started', 'Getting started'],
    ['roadmap-guide', 'Three-year roadmap'],
    ['weekly-guide', 'Weekly planning'],
    ['connected-guide', 'Goals & connections'],
    ['focus-guide', 'Research Focus Timer'],
    ['meetings-guide', 'Supervisor meetings'],
    ['skills-guide', 'Research Skill Tree'],
    ['gamification-guide', 'Gamification'],
    ['recovery-guide', 'Backup & recovery'],
    ['troubleshooting', 'Troubleshooting'],
    ['toolkit', 'ChatGPT toolkit'],
    ['examples', 'JSON examples'],
  ];
  readonly installation = `mkdir phd-quest
cd phd-quest
git clone https://github.com/ouahlineomaima/phd-quest-backend.git
git clone https://github.com/ouahlineomaima/phd-quest-frontend.git
docker volume create phd-quest_mongo_data
docker compose -f phd-quest-backend/infra/docker-compose.yml up -d --build --wait`;
  readonly serviceCheck = 'docker compose -f phd-quest-backend/infra/docker-compose.yml ps';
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
    this.toasts.show(
      id === 'setup' ? 'Setup commands copied.' : 'Full prompt copied. Paste it into ChatGPT.',
      'success',
    );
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
