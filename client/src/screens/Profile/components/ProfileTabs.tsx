import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

import type { TabType } from '../PlayerProfileScreen';

interface ProfileTabsProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const tabs: { value: TabType; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'posts', label: 'Posts' },
  { value: 'stats', label: 'Stats' },
];

export function ProfileTabs({ activeTab, onTabChange }: ProfileTabsProps) {
  const brand = useThemeColor({}, 'brand');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const card = useThemeColor({}, 'card');

  return (
    <View style={[styles.tabs, { borderBottomColor: border, backgroundColor: card }]}>
      {tabs.map((tab) => (
        <TouchableOpacity
          key={tab.value}
          style={[styles.tab, activeTab === tab.value && { borderBottomColor: brand }]}
          onPress={() => onTabChange(tab.value)}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabText, { color: activeTab === tab.value ? brand : mutedForeground }]}>
            {tab.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: 24,
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
