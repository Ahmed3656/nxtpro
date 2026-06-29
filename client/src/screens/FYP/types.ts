export type FilterType = 'all' | 'verified' | 'topRated' | 'nearMe';

export interface FilterOptionData {
  id: FilterType;
  label: string;
  description: string;
}
