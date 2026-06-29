import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AvailabilityStatus, PlayerFilters } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface FiltersPanelProps {
  filters: PlayerFilters;
  onFiltersChange: (filters: PlayerFilters) => void;
  onReset: () => void;
}

const POSITIONS = ['Forward', 'Winger', 'Midfielder', 'Defender', 'Goalkeeper'];

export function FiltersPanel({ filters, onFiltersChange, onReset }: FiltersPanelProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  const togglePosition = (position: string) => {
    onFiltersChange({
      ...filters,
      positions: filters.positions.includes(position)
        ? filters.positions.filter((p) => p !== position)
        : [...filters.positions, position],
    });
  };

  return (
    <View style={[styles.panel, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: cardForeground }]}>Filters</Text>
        <TouchableOpacity onPress={onReset} activeOpacity={0.7}>
          <Text style={[styles.resetText, { color: brand }]}>Reset</Text>
        </TouchableOpacity>
      </View>

      {/* Position Filter */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: mutedForeground }]}>Position</Text>
        <View style={styles.positionGrid}>
          {POSITIONS.map((position) => (
            <TouchableOpacity
              key={position}
              style={[
                styles.chip,
                {
                  backgroundColor: filters.positions.includes(position) ? brand : muted,
                  borderColor: border,
                },
              ]}
              onPress={() => togglePosition(position)}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.chipText, { color: filters.positions.includes(position) ? 'white' : cardForeground }]}
              >
                {position}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Verification Filter */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: mutedForeground }]}>Verification</Text>
        <View style={styles.row}>
          {[
            { label: 'All', value: null },
            { label: 'Verified', value: true },
            { label: 'Unverified', value: false },
          ].map((option) => (
            <TouchableOpacity
              key={option.label}
              style={[
                styles.option,
                {
                  backgroundColor: filters.verified === option.value ? brand : muted,
                  borderColor: border,
                },
              ]}
              onPress={() => onFiltersChange({ ...filters, verified: option.value })}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.optionText, { color: filters.verified === option.value ? 'white' : cardForeground }]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Availability Filter */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: mutedForeground }]}>Availability</Text>
        <View style={styles.row}>
          {[
            { label: 'All', value: null },
            { label: 'Available', value: 'available' as AvailabilityStatus },
            { label: 'Trialing', value: 'trialing' as AvailabilityStatus },
            { label: 'Contracted', value: 'contracted' as AvailabilityStatus },
          ].map((option) => (
            <TouchableOpacity
              key={option.label}
              style={[
                styles.availabilityOption,
                {
                  backgroundColor: filters.availabilityStatus === option.value ? brand : muted,
                  borderColor: border,
                },
              ]}
              onPress={() => onFiltersChange({ ...filters, availabilityStatus: option.value })}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.optionText,
                  { color: filters.availabilityStatus === option.value ? 'white' : cardForeground },
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Rating Filter */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: mutedForeground }]}>
          Minimum Rating: {filters.minRating === 0 ? 'Any' : filters.minRating.toFixed(1)}
        </Text>
        <View style={styles.row}>
          {[0, 3.0, 3.5, 4.0, 4.5].map((rating) => (
            <TouchableOpacity
              key={rating}
              style={[
                styles.ratingOption,
                {
                  backgroundColor: filters.minRating === rating ? brand : muted,
                  borderColor: border,
                },
              ]}
              onPress={() => onFiltersChange({ ...filters, minRating: rating })}
              activeOpacity={0.7}
            >
              <Ionicons name="star" size={16} color={filters.minRating === rating ? 'white' : '#fbbf24'} />
              <Text style={[styles.optionText, { color: filters.minRating === rating ? 'white' : cardForeground }]}>
                {rating === 0 ? 'Any' : `${rating}+`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  resetText: {
    fontSize: 14,
    fontWeight: '600',
  },
  section: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  positionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  option: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  availabilityOption: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  optionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  ratingOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
});
