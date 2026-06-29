import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { FilterOptionData } from '../types';

interface FilterOptionProps {
  option: FilterOptionData;
  isActive: boolean;
  onPress: () => void;
  colors: {
    text: string;
    muted: string;
    border: string;
    brand: string;
    brandForeground: string;
  };
}

export function FilterOption({ option, isActive, onPress, colors }: FilterOptionProps) {
  return (
    <TouchableOpacity
      style={[
        styles.filterOption,
        { borderColor: colors.border },
        isActive && {
          borderColor: colors.brand,
          backgroundColor: colors.brand + '10',
        },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.content}>
        <Text style={[styles.label, { color: colors.text }]}>{option.label}</Text>
        <Text style={[styles.desc, { color: colors.muted }]}>{option.description}</Text>
      </View>

      {isActive && (
        <View style={[styles.check, { backgroundColor: colors.brand }]}>
          <Text style={[styles.checkTxt, { color: colors.brandForeground }]}>✓</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  filterOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
  },
  desc: {
    fontSize: 13,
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
