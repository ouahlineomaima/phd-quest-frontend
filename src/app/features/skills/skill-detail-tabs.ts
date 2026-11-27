export const SKILL_DETAIL_TABS = ['overview', 'activities', 'evidence', 'history'] as const;
export type SkillDetailTab = (typeof SKILL_DETAIL_TABS)[number];

export function skillTabForKey(tab: SkillDetailTab, key: string): SkillDetailTab | null {
  const index = SKILL_DETAIL_TABS.indexOf(tab);
  if (key === 'Home') return SKILL_DETAIL_TABS[0];
  if (key === 'End') return SKILL_DETAIL_TABS[SKILL_DETAIL_TABS.length - 1];
  if (key === 'ArrowRight') return SKILL_DETAIL_TABS[(index + 1) % SKILL_DETAIL_TABS.length];
  if (key === 'ArrowLeft')
    return SKILL_DETAIL_TABS[(index + SKILL_DETAIL_TABS.length - 1) % SKILL_DETAIL_TABS.length];
  return null;
}
