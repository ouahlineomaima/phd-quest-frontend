import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { Brand } from '../../core/layout/brand';
import { ThemeService } from '../../core/services/theme.service';
import { Icon } from '../../shared/components/icon/icon';
import { ProductVideo } from './product-video';
import type { ProductVideoAsset } from './product-video';

@Component({
  selector: 'pq-landing',
  standalone: true,
  imports: [RouterLink, Brand, Icon, ProductVideo],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthSession);
  readonly signedIn = computed(() => this.auth.state().kind === 'authenticated');
  readonly year = new Date().getFullYear();
  readonly productVideo: ProductVideoAsset | null = null;
  readonly features = [
    {
      icon: 'target',
      title: 'Stay focused',
      text: 'Turn big ideas into clear weekly plans, connected goals and focused research sessions.',
    },
    {
      icon: 'trophy',
      title: 'Track progress',
      text: 'See your effort add up through XP, daily streaks and meaningful achievements.',
    },
    {
      icon: 'skills',
      title: 'Build your skills',
      text: 'Map your research development with a Skill Tree, evidence and proficiency milestones.',
    },
    {
      icon: 'calendar',
      title: 'Stay organized',
      text: 'Keep your roadmap, supervisors and meeting follow-ups together in one workspace.',
    },
  ];
  readonly steps = [
    {
      icon: 'graduation',
      title: 'Create your account',
      text: 'Use email and password or Google to access your personal research workspace.',
    },
    {
      icon: 'roadmap',
      title: 'Set up your journey',
      text: 'Choose the default journey, restore a research backup or begin with an empty workspace.',
    },
    {
      icon: 'sparkles',
      title: 'Make progress',
      text: 'Plan your next steps, record your focus and recognize the work you put in.',
    },
  ];
  readonly faqs = [
    {
      question: 'What is PhD Quest?',
      answer:
        'PhD Quest is a personal workspace for your doctoral research: planning, goals, focus sessions, a research roadmap, skills and supervisor meetings, with XP, streaks and achievements to make progress visible.',
    },
    {
      question: 'How do I get started?',
      answer:
        'Create an account with email and password or Google. Once signed in, choose the default journey, restore your research backup or continue with an empty workspace. Already have an account? Sign in to pick up where you left off.',
    },
    {
      question: 'Can I bring my existing research?',
      answer:
        'Yes. You can preview and restore a compatible PhD Quest research backup during setup or from Settings. Restoration requires your explicit confirmation. You can also plan manually and connect your tasks, goals and roadmap as you go.',
    },
    {
      question: 'Is the dashboard preview my research data?',
      answer:
        'No. This page uses fictional example data only. Your research pages require sign-in and are scoped to your workspace. You can switch between dark and light themes using the theme button above.',
    },
  ];

  constructor() {
    // Reuse identity bootstrap for the dashboard link; the preview never loads
    // dashboard, plans, goals, skills or any other private research records.
    void this.auth.bootstrap();
  }
}
