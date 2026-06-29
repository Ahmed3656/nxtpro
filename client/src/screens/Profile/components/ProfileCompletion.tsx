import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface ProfileCompletionProps {
  completeness: number;
  missingItems?: { id: string; label: string; onPress?: () => void }[];
  onDismiss?: () => void;
}

export function ProfileCompletion({ completeness, missingItems = [], onDismiss }: ProfileCompletionProps) {
  const [showMissingItems, setShowMissingItems] = useState(false);

  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const muted = useThemeColor({}, 'muted');
  const success = useThemeColor({}, 'success');

  const getCompletionColor = (percentage: number): string => {
    if (percentage >= 90) return success;
    if (percentage >= 70) return brand;
    if (percentage >= 50) return '#f59e0b';
    return '#ef4444';
  };

  const completionColor = getCompletionColor(completeness);

  const content = (
    <View style={[styles.container, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="checkmark-circle-outline" size={20} color={completionColor} />
          <Text style={[styles.title, { color: cardForeground }]}>Profile Completion</Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={[styles.percentage, { color: completionColor }]}>{completeness}%</Text>
          {onDismiss && (
            <TouchableOpacity
              style={styles.dismissButton}
              onPress={onDismiss}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={14} color={mutedForeground} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      <View style={[styles.progressBar, { backgroundColor: muted }]}>
        <View style={[styles.progressFill, { backgroundColor: completionColor, width: `${completeness}%` }]} />
      </View>
      {completeness < 100 && (
        <>
          <Text style={[styles.hint, { color: mutedForeground }]}>
            {completeness >= 70
              ? 'Complete your profile to get more visibility'
              : 'Complete your profile to improve discoverability'}
          </Text>
          {missingItems.length > 0 && (
            <>
              <TouchableOpacity
                style={styles.ctaButton}
                onPress={() => setShowMissingItems((value) => !value)}
                activeOpacity={0.7}
              >
                <Text style={[styles.cta, { color: brand }]}> 
                  Tap to see {missingItems.length} item{missingItems.length !== 1 ? 's' : ''} to complete
                </Text>
                <Ionicons name={showMissingItems ? 'chevron-up' : 'chevron-down'} size={16} color={brand} />
              </TouchableOpacity>

              {showMissingItems && (
                <View style={[styles.missingItemsContainer, { borderColor: border }]}> 
                  {missingItems.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.missingItemRow}
                      onPress={item.onPress}
                      disabled={!item.onPress}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.missingItemText, { color: cardForeground }]}>{item.label}</Text>
                      <Ionicons name="arrow-forward" size={14} color={mutedForeground} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}
        </>
      )}
    </View>
  );

  return content;
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  percentage: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  dismissButton: {
    padding: 2,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  hint: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  cta: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  ctaButton: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  missingItemsContainer: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  missingItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  missingItemText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
