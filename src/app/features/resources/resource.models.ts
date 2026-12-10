export interface ResourceCategory {
  id: string;
  editVersion: string;
  name: string;
  defaultKey: string | null;
  icon: string;
  color: string;
  sortOrder: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface ResourceRecord {
  id: string;
  editVersion: string;
  categoryId: string;
  title: string;
  url: string;
  normalizedUrl: string;
  provider: string;
  description: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  linkCounts?: { tasks: number; goals: number; total: number };
}
export interface ResourceTarget {
  targetType: 'task' | 'goal';
  targetRef: string;
}
export interface ResourceLink extends ResourceTarget {
  id: string;
  resourceId: string;
  createdAt: string;
  resource?: ResourceRecord;
  target?: { title: string; status: string; date: string | null } | null;
}
export interface Page<T> {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasPrevious: boolean;
    hasNext: boolean;
  };
}
export interface CategoryPage extends Page<ResourceCategory> {
  revision: number;
}
export interface ResourceFields {
  title: string;
  url: string;
  categoryId: string;
  provider?: string;
  description?: string;
}
export interface ResourceCreate extends ResourceFields {
  links?: ResourceTarget[];
  reuseExisting?: boolean;
  archivedResolution?: 'reuse' | 'restore';
}
export interface ResourceDeletePreview {
  id: string;
  editVersion: string;
  impact: { tasks: number; goals: number; total: number };
  revision: number;
  digest: string;
  confirmation: 'DELETE RESOURCE';
}
export interface ResourceImport {
  resources: {
    id: string;
    title: string;
    url: string;
    category: string;
    provider?: string;
    description?: string;
  }[];
  links?: {
    tasks?: { taskId: string; resourceIds: string[] }[];
    goals?: { goalId: string; resourceIds: string[] }[];
  };
}
export interface ResourceResolutions {
  categories?: {
    category: string;
    action: 'create' | 'map' | 'restore' | 'reuse';
    categoryId?: string;
  }[];
  archivedResources?: { resourceId: string; action: 'restore' | 'reuse' }[];
  goals?: { sourceId: string; goalId: string }[];
}
export interface ResourceImportPreview {
  proposedCategories: { name: string; nameKey: string }[];
  categories: { action: 'create' | 'reuse' | 'restore'; category: ResourceCategory }[];
  resources: {
    sourceId: string;
    action: 'create' | 'reuse' | 'restore';
    resource: ResourceRecord;
  }[];
  links: { resourceId: string; target: ResourceTarget; exists: boolean }[];
  conflicts: {
    code: string;
    id: string;
    message: string;
    resourceTitle?: string;
    existingCategory?: string;
    importedCategory?: string;
  }[];
}
export const RESOURCE_ICONS = [
  'sparkles',
  'book',
  'file',
  'notes',
  'video',
  'globe',
  'link',
  'folder',
] as const;
export const RESOURCE_COLORS = ['purple', 'cyan', 'gold', 'green'] as const;
export const resourceIcon = (icon: string) => icon;
export function detectedProvider(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const providers: [string[], string][] = [
      [['chatgpt.com', 'chat.openai.com'], 'ChatGPT'],
      [['claude.ai'], 'Claude'],
      [['gemini.google.com'], 'Gemini'],
      [['arxiv.org'], 'arXiv'],
      [['doi.org'], 'DOI'],
      [['youtube.com', 'youtu.be'], 'YouTube'],
      [['notion.so', 'notion.site'], 'Notion'],
      [['drive.google.com', 'docs.google.com'], 'Google Drive'],
      [['github.com'], 'GitHub'],
    ];
    return (
      providers.find(([domains]) =>
        domains.some((domain) => host === domain || host.endsWith('.' + domain)),
      )?.[1] ?? 'Website'
    );
  } catch {
    return '';
  }
}
export function safeResourceUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}
export const emptyPage = <T>(): Page<T> => ({
  items: [],
  pagination: { page: 1, pageSize: 5, total: 0, totalPages: 0, hasPrevious: false, hasNext: false },
});
