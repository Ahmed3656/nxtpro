import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PlayerSortOption, PlayerSortOptionItem } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { BottomSheetModal } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

interface SortModalProps {
  visible: boolean;
  onClose: () => void;
  currentSort: PlayerSortOption;
  onSortChange: (sort: PlayerSortOption) => void;
}

const SORT_OPTIONS: PlayerSortOptionItem[] = [
  { label: 'AI Score (Highest)', value: 'ai_score_desc' },
  { label: 'AI Score (Lowest)', value: 'ai_score_asc' },
  { label: 'Rating (Highest)', value: 'avg_rating_desc' },
  { label: 'Rating (Lowest)', value: 'avg_rating_asc' },
  { label: 'Most Matches', value: 'matches_desc' },
  { label: 'Most Goals', value: 'goals_desc' },
  { label: 'Name (A-Z)', value: 'name_asc' },
  { label: 'Name (Z-A)', value: 'name_desc' },
];

export function SortModal({ visible, onClose, currentSort, onSortChange }: SortModalProps) {
  const cardForeground = useThemeColor({}, 'cardForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  const handleSelect = (value: PlayerSortOption) => {
    onSortChange(value);
    onClose();
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <View style={styles.container}>
        <Text style={[styles.title, { color: cardForeground }]}>Sort By</Text>

        <View style={styles.options}>
          {SORT_OPTIONS.map((option) => {
            const isSelected = currentSort === option.value;

            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.option, { borderColor: border }]}
                onPress={() => handleSelect(option.value)}
                activeOpacity={0.7}
              >
                <Text style={[styles.optionText, { color: isSelected ? brand : cardForeground }]}>{option.label}</Text>
                {isSelected && <Ionicons name="checkmark" size={24} color={brand} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  options: {
    gap: 4,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
  },
  optionText: {
    fontSize: 16,
  },
});
