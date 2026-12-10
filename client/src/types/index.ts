export type ThemeMode = 'system' | 'light' | 'dark';

export type ListColor =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet'
  | 'slate';

export interface User {
  id: number;
  email: string;
  displayName: string | null;
  autoParseLinks: boolean;
  showComposerByDefault: boolean;
  createdAt: string;
}

export interface AuthConfig {
  allowRegistration: boolean;
}

export interface ClipboardList {
  id: number;
  name: string;
  slug: string;
  color: ListColor;
  isDefault: boolean;
  sortOrder: number;
  clipCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClipMetadata {
  siteName?: string;
  byline?: string | null;
  excerpt?: string;
  wordCount?: number;
  readingMinutes?: number;
  isRawLink?: boolean;
  originalName?: string;
}

export interface ClipItem {
  id: number;
  listId: number;
  listName: string | null;
  listColor: ListColor;
  clipType: 'text' | 'link' | 'image';
  title: string | null;
  content: string;
  sourceUrl: string | null;
  metadata: ClipMetadata | null;
  mediaMime: string | null;
  mediaPath: string | null;
  mediaSizeBytes: number | null;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ApiTokenItem {
  id: number;
  name: string;
  tokenPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  rawToken?: string;
}

export type PageSizeOption = 20 | 50 | 100;

export interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
