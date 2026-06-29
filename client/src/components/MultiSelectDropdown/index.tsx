import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface MultiSelectDropdownProps {
  options: string[];
  selectedValues: string[];
  onToggle: (value: string) => void;
  maxHeight?: number;
}

export function MultiSelectDropdown({ options, selectedValues, onToggle, maxHeight = 240 }: MultiSelectDropdownProps) {
  const textColor = useThemeColor({}, 'text');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');

  return (
    <View style={[styles.container, { backgroundColor: card, borderColor: border, maxHeight }]}>
      <ScrollView style={[styles.scrollView, { maxHeight }]} nestedScrollEnabled={true} showsVerticalScrollIndicator={true}>
        {options.map((option) => {
          const isSelected = selectedValues.includes(option);
          return (
            <TouchableOpacity
              key={option}
              onPress={() => onToggle(option)}
              style={[styles.dropdownItem, isSelected && { backgroundColor: `${brand}15` }]}
            >
              <Text style={[styles.dropdownText, { color: textColor }]}>{option}</Text>
              {isSelected && <Ionicons name="checkmark-circle" size={20} color={brand} />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    zIndex: 1000,
    elevation: 24,
    boxShadow: '0px 2px 3.84px rgba(0, 0, 0, 0.25)',
  },
  scrollView: {
    maxHeight: 240,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  dropdownText: {
    fontSize: 16,
  },
});
