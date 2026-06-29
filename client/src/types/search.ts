export type BaseSearchResult = {
  id: string | number;
  title: string;
  subtitle?: string;
  meta?: string;
  avatarUrl?: string | null;
};

export type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

export interface SearchConfig<T extends BaseSearchResult> {
  searchFn: (query: string) => Promise<T[]>;
  onSelectResult?: (item: T) => void;
  renderResult?: (item: T) => React.ReactNode;
  emptyMessage?: string;
  errorMessage?: string;
}

export interface SkeletonConfig {
  count?: number;
  showAvatar?: boolean;
  lines?: 1 | 2 | 3;
}
