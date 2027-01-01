export const NAVIGATION = [
  {
    path: '/app/dashboard',
    title: 'Dashboard',
    label: 'Dashboard',
    icon: 'dashboard',
    group: 'Workspace',
  },
  {
    path: '/app/weekly-plan',
    title: 'Weekly plan',
    label: 'Weekly plan',
    icon: 'calendar',
    group: 'Workspace',
  },
  { path: '/app/focus', title: 'Focus', label: 'Focus', icon: 'clock', group: 'Workspace' },
  { path: '/app/goals', title: 'Goals', label: 'Goals', icon: 'target', group: 'Research' },
  { path: '/app/roadmap', title: 'Roadmap', label: 'Roadmap', icon: 'roadmap', group: 'Research' },
  {
    path: '/app/skills',
    title: 'Research Skill Tree',
    label: 'Skill Tree',
    icon: 'skills',
    group: 'Research',
  },
  {
    path: '/app/supervisor-meetings',
    title: 'Supervision',
    label: 'Supervision',
    icon: 'meetings',
    group: 'Research',
  },
  {
    path: '/app/resources',
    title: 'Resources',
    label: 'Resources',
    icon: 'link',
    group: 'Research',
  },
  {
    path: '/app/activity',
    title: 'Activity',
    label: 'Activity',
    icon: 'calendar',
    group: 'Progress',
  },
  {
    path: '/app/achievements',
    title: 'Achievements',
    label: 'Achievements',
    icon: 'trophy',
    group: 'Progress',
  },
  {
    path: '/app/challenges',
    title: 'Challenges',
    label: 'Challenges',
    icon: 'flag',
    group: 'Progress',
  },
  {
    path: '/app/settings',
    title: 'Settings',
    label: 'Settings',
    icon: 'settings',
    group: 'Utility',
  },
  { path: '/app/friends', title: 'Friends', label: 'Friends', icon: 'meetings', group: 'Social' },
  {
    path: '/app/competitions',
    title: 'Competitions',
    label: 'Competitions',
    icon: 'trophy',
    group: 'Social',
  },
  {
    path: '/app/help',
    title: 'Help & Guide',
    label: 'Help & Guide',
    icon: 'book',
    group: 'Utility',
  },
] as const;

export const NAVIGATION_GROUPS = ['Workspace', 'Research', 'Progress', 'Social'].map((title) => ({
  title,
  links: NAVIGATION.filter((link) => link.group === title),
}));

// Retain route metadata for page titles/breadcrumbs; these links live in the profile menu.
export const PROFILE_NAVIGATION = NAVIGATION.filter((link) => link.group === 'Utility');
