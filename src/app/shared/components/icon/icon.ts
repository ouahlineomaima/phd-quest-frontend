import { Component, computed, input } from '@angular/core';

const paths: Record<string, readonly string[]> = {
  warning: [
    'M10.3 3.9 1.8 18.5A1.7 1.7 0 0 0 3.3 21h17.4a1.7 1.7 0 0 0 1.5-2.5L13.7 3.9a2 2 0 0 0-3.4 0Z',
    'M12 9v5M12 17v.1',
  ],
  medal: [
    'M8 2H3l5 9M16 2h5l-5 9M12 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z',
    'm12 12 1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L9 14.3l2-.3Z',
  ],
  snowflake: [
    'M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7',
    'm9 4 3 3 3-3M9 20l3-3 3 3M3.6 10.3l4.1-1.1-1.1-4.1M17.4 18.9l-1.1-4.1 4.1-1.1M6.6 18.9l1.1-4.1-4.1-1.1M20.4 10.3l-4.1-1.1 1.1-4.1',
  ],
  flag: ['M4 22V3M4 3c5-4 10 4 16 0v11c-6 4-11-4-16 0'],
  gift: ['M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C3 8 5 1 9 3l3 5Zm0 0c9 0 7-7 3-5l-3 5Z'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'],
  'arrow-up': ['M12 20V4M5 11l7-7 7 7'],
  external: ['M14 3h7v7M21 3 10 14M10 3H3v18h18v-7'],
  unlink: ['M9 15l6-6M8 16l-2 2a4 4 0 0 1-6-6l4-4M16 8l2-2a4 4 0 0 1 6 6l-4 4M3 3l18 18'],
  file: ['M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6'],
  notes: ['M4 3h16v18H4zM8 7h8M8 11h8M8 15h5'],
  clipboard: ['M9 4H5v17h14V4h-4', 'M9 2h6v4H9zM8 11h8M8 15h6'],
  video: ['M3 5h12v14H3zM15 10l6-4v12l-6-4'],
  folder: ['M3 5h7l2 3h9v12H3z'],
  circle: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'],
  bolt: ['m13 2-9 12h7l-1 8 10-12h-7Z'],
  search: ['M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15', 'm16 16 5 5'],
  refresh: ['M20 11a8 8 0 1 0-2.3 6.3', 'M20 4v7h-7'],
  user: ['M20 21v-2a7 7 0 0 0-14 0v2', 'M13 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
  'sign-out': ['M9 4H4v16h5', 'M10 12h11m-4-4 4 4-4 4'],
  more: ['M5 12h.01M12 12h.01M19 12h.01'],
  edit: ['m16 3 5 5-12 12-6 1 1-6Z', 'm14 5 5 5'],
  copy: ['M8 8h13v13H8z', 'M16 8V3H3v13h5'],
  trash: ['M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7'],
  archive: ['M3 3h18v5H3zM5 8v13h14V8M10 12h4'],
  play: ['m8 4 12 8-12 8Z'],
  pause: ['M8 5v14M16 5v14'],
  stop: ['M6 6h12v12H6z'],
  coffee: [
    'M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z',
    'M17 9h2a3 3 0 0 1 0 6h-2M3 22h16M7 2v3M11 2v3M15 2v3',
  ],
  mail: ['M3 5h18v14H3z', 'm3 5 9 7 9-7'],
  link: [
    'm9 15 6-6M8 16l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 8l2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0',
  ],
  shield: ['M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6Z', 'm8 12 3 3 5-6'],
  monitor: ['M3 3h18v14H3zM12 17v4M8 21h8'],
  globe: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', 'M3 12h18M12 3c6 5 6 13 0 18-6-5-6-13 0-18'],
  timer: ['M10 2h4M12 6a8 8 0 1 1-8 8 8 8 0 0 1 8-8M12 10v4l3 2'],
  graduation: ['m2 9 10-6 10 6-10 6Z', 'M6 12v6c4 3 8 3 12 0v-6M22 9v9'],
  'chevron-down': ['m6 9 6 6 6-6'],
  'chevron-up': ['m6 15 6-6 6 6'],
  'chevron-left': ['m15 6-6 6 6 6'],
  'chevron-right': ['m9 6 6 6-6 6'],
  'task-plus': ['M4 5h10M4 11h8M4 17h8M18 12v10M13 17h10'],
  'calendar-plus': [
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z',
    'M12 12v6M9 15h6',
  ],
  skills: [
    'M12 3v6M5 14V9h14v5M12 9v5',
    'M3 14h4v6H3zM10 14h4v6h-4zM17 14h4v6h-4z',
    'M10 1h4v4h-4z',
  ],
  meetings: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    'M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  ],
  dashboard: ['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
  calendar: [
    'M8 2v4M16 2v4M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z',
    'M7 14h3M14 14h3M7 18h3',
  ],
  roadmap: ['M4 20h4V10h8V4h4', 'M4 17v6M1 20h6M17 4h6M20 1v6'],
  target: ['M21 12a9 9 0 1 1-9-9', 'M17 12a5 5 0 1 1-5-5', 'm12 12 9-9M16 3h5v5'],
  trophy: [
    'M8 3h8v6a4 4 0 0 1-8 0Z',
    'M8 5H4v3a4 4 0 0 0 5 4M16 5h4v3a4 4 0 0 1-5 4M12 13v6M8 21h8M9 19h6',
  ],
  settings: [
    'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z',
    'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  ],
  sun: [
    'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
    'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  ],
  moon: ['M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  close: ['m6 6 12 12M6 18 18 6'],
  arrow: ['M4 12h15m-5-5 5 5-5 5'],
  'arrow-left': ['M20 12H4', 'm10 6-6 6 6 6'],
  chevron: ['m9 5 7 7-7 7'],
  collapse: ['M9 3v18M3 3h18v18H3z', 'm16 9-3 3 3 3'],
  flame: ['M12 2c2 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-6 4-8 0 3 1 4 2 4 2-3 2-5 1-9Z'],
  clock: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', 'M12 7v5l3 2'],
  check: ['m5 12 4 4L19 6'],
  lock: ['M5 10h14v11H5z', 'M8 10V7a4 4 0 0 1 8 0v3'],
  book: ['M12 5v16M3 3c4 0 6 0 9 2 3-2 5-2 9-2v16c-4 0-6 0-9 2-3-2-5-2-9-2Z'],
  sparkles: ['m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z'],
  plus: ['M12 5v14M5 12h14'],
  upload: ['M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6'],
  download: ['M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4'],
  info: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', 'M12 11v6M12 7v.1'],
};

@Component({
  selector: 'pq-icon',
  standalone: true,
  host: {
    '[class.streak-flame]': "name() === 'flame' && active() !== null",
    '[class.flame-active]': "name() === 'flame' && active() === true",
  },
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    @for (path of lines(); track $index) {
      <path [attr.d]="path" />
    }
  </svg>`,
  styles: [
    ':host{display:inline-flex;width:20px;height:20px;flex-shrink:0}svg{width:100%;height:100%}',
    `
      :host(.streak-flame) {
        color: var(--muted);
        opacity: 0.4;
      }
      :host(.flame-active) {
        color: var(--xp-gold);
        opacity: 1;
      }
      :host(.flame-active) svg {
        fill: currentColor;
        filter: drop-shadow(0 0 3px color-mix(in srgb, var(--xp-gold) 35%, transparent));
      }
    `,
  ],
})
export class Icon {
  readonly name = input('sparkles');
  // Decorative flames, such as achievement badges, keep their existing styling by default.
  readonly active = input<boolean | null>(null);
  readonly lines = computed(() => paths[this.name()] ?? paths['sparkles']);
}
