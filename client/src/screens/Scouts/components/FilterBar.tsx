import { ScrollView, StyleSheet, View } from 'react-native';

import { FilterType } from '../types';
import { FilterButton } from './FilterButton';

interface FilterBarProps {
  activeFilter: FilterType;
  onFilterChange: (filter: FilterType) => void;
}

export function FilterBar({ activeFilter, onFilterChange }: FilterBarProps) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
        <FilterButton
          label="All"
          variant={activeFilter === 'all' ? 'default' : 'outline'}
          onPress={() => onFilterChange('all')}
        />
        <FilterButton
          label="Verified Only"
          variant={activeFilter === 'verified' ? 'default' : 'outline'}
          onPress={() => onFilterChange('verified')}
        />
        <FilterButton
          label="Top Rated"
          variant={activeFilter === 'topRated' ? 'default' : 'outline'}
          onPress={() => onFilterChange('topRated')}
        />
        <FilterButton
          label="Near Me"
          variant={activeFilter === 'nearMe' ? 'default' : 'outline'}
          onPress={() => onFilterChange('nearMe')}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  filtersScroll: {
    gap: 8,
  },
});
