import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface DropdownProps {
  options: string[];
  selectedValue?: string;
  onSelect: (value: string) => void;
  maxHeight?: number;
}

export function Dropdown({ options, selectedValue, onSelect, maxHeight = 240 }: DropdownProps) {
  const textColor = useThemeColor({}, 'text');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');

  return (
    <View style={[styles.container, { backgroundColor: card, borderColor: border, maxHeight }]}>
      <ScrollView style={[styles.scrollView, { maxHeight }]} nestedScrollEnabled showsVerticalScrollIndicator={true}>
        {options.map((option) => (
          <TouchableOpacity
            key={option}
            onPress={() => onSelect(option)}
            style={[styles.dropdownItem, option === selectedValue && { backgroundColor: `${brand}15` }]}
          >
            <Text style={[styles.dropdownText, { color: textColor }]}>{option}</Text>
            {option === selectedValue && <Ionicons name="checkmark" size={20} color={brand} />}
          </TouchableOpacity>
        ))}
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
