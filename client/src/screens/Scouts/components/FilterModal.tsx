import { StyleSheet, Text, View } from 'react-native';

import { BottomSheetModal } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

import { FilterOptionData, FilterType } from '../types';
import { FilterOption } from './FilterOption';

interface FilterModalProps {
  visible: boolean;
  activeFilter: FilterType;
  onClose: () => void;
  onFilterSelect: (filter: FilterType) => void;
}

const filterOptions: FilterOptionData[] = [
  { id: 'all', label: 'All Scouts', description: 'Show all available scouts' },
  { id: 'verified', label: 'Verified Only', description: 'Show only verified scouts' },
  { id: 'topRated', label: 'Top Rated', description: 'Scouts with highest success rates' },
  { id: 'nearMe', label: 'Near Me', description: 'Scouts in your location' },
];

export function FilterModal({ visible, activeFilter, onClose, onFilterSelect }: FilterModalProps) {
  const colors = {
    text: useThemeColor({}, 'text'),
    muted: useThemeColor({}, 'textSecondary'),
    border: useThemeColor({}, 'border'),
    brand: useThemeColor({}, 'brand'),
    brandForeground: useThemeColor({}, 'brandForeground'),
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <Text style={[styles.title, { color: colors.text }]}>Filter Scouts</Text>

      <View style={styles.options}>
        {filterOptions.map((o) => (
          <FilterOption
            key={o.id}
            option={o}
            isActive={activeFilter === o.id}
            colors={colors}
            onPress={() => {
              onClose();
              onFilterSelect(o.id);
            }}
          />
        ))}
      </View>

      <View style={[styles.more, { borderTopColor: colors.border }]}>
        <Text style={[styles.moreTitle, { color: colors.text }]}>More Filters</Text>
        <Text style={[styles.moreDesc, { color: colors.muted }]}>
          Coming soon: Location range, Specialization, Experience level, and more
        </Text>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  options: {
    gap: 12,
    paddingHorizontal: 20,
  },
  more: {
    marginTop: 24,
    paddingTop: 24,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    gap: 8,
  },
  moreTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  moreDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
});
