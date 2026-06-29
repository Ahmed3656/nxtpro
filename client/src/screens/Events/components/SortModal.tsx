import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { BottomSheetModal } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

export interface SortOption {
  id: string;
  label: string;
  icon: string;
}

interface SortModalProps {
  visible: boolean;
  onClose: () => void;
  selectedSort: string;
  onSelectSort: (sortId: string) => void;
}

export const SORT_OPTIONS: SortOption[] = [
  { id: 'date-asc', label: 'Date (Earliest First)', icon: 'calendar-outline' },
  { id: 'date-desc', label: 'Date (Latest First)', icon: 'calendar' },
  { id: 'participants-asc', label: 'Participants (Low to High)', icon: 'people-outline' },
  { id: 'participants-desc', label: 'Participants (High to Low)', icon: 'people' },
  { id: 'availability-asc', label: 'Availability (Most Spots)', icon: 'trending-up-outline' },
  { id: 'availability-desc', label: 'Availability (Least Spots)', icon: 'trending-down-outline' },
  { id: 'title-asc', label: 'Title (A-Z)', icon: 'text-outline' },
  { id: 'title-desc', label: 'Title (Z-A)', icon: 'text' },
];

export function SortModal({ visible, onClose, selectedSort, onSelectSort }: SortModalProps) {
  const colors = {
    text: useThemeColor({}, 'text'),
    muted: useThemeColor({}, 'textSecondary'),
    border: useThemeColor({}, 'border'),
    brand: useThemeColor({}, 'brand'),
    brandForeground: useThemeColor({}, 'brandForeground'),
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <Text style={[styles.title, { color: colors.text }]}>Sort Events By</Text>

      <ScrollView style={styles.optionsContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.options}>
          {SORT_OPTIONS.map((option) => {
            const isSelected = selectedSort === option.id;

            return (
              <TouchableOpacity
                key={option.id}
                style={[
                  styles.option,
                  { borderColor: colors.border },
                  isSelected && {
                    borderColor: colors.brand,
                    backgroundColor: colors.brand + '10',
                  },
                ]}
                onPress={() => {
                  onClose();
                  onSelectSort(option.id);
                }}
                activeOpacity={0.7}
              >
                <View style={styles.content}>
                  <View style={styles.labelRow}>
                    <Ionicons
                      name={option.icon as any}
                      size={18}
                      color={isSelected ? colors.brand : colors.muted}
                      style={styles.icon}
                    />
                    <Text style={[styles.label, { color: colors.text }]}>{option.label}</Text>
                  </View>
                </View>

                {isSelected && (
                  <View style={[styles.check, { backgroundColor: colors.brand }]}>
                    <Text style={[styles.checkTxt, { color: colors.brandForeground }]}>✓</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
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
  optionsContainer: {
    paddingHorizontal: 20,
  },
  options: {
    gap: 12,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  content: {
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  icon: {
    marginRight: 4,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  checkTxt: {
    fontSize: 14,
    fontWeight: 'bold',
  },
});
