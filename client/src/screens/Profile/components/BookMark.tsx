import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

export interface BookmarkItem {
  id: string;
  title: string;
  date: string;
  type: string;
}

interface BookmarksTabProps {
  bookmarks: BookmarkItem[];
}

export function BookmarksTab({ bookmarks }: BookmarksTabProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.header, { borderBottomColor: border }]}>
        <Ionicons name="bookmark" size={24} color={brand} />
        <Text style={[styles.headerText, { color: cardForeground }]}>Bookmarks</Text>
      </View>

      {bookmarks.length > 0 ? (
        bookmarks.map((bookmark) => (
          <View key={bookmark.id} style={[styles.bookmarkCard, { backgroundColor: card, borderColor: border }]}>
            <View style={styles.bookmarkText}>
              <Text style={[styles.bookmarkTitle, { color: cardForeground }]}>{bookmark.title}</Text>
              <Text style={[styles.bookmarkDate, { color: mutedForeground }]}>{bookmark.date}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: brand }]}>
              <Text style={styles.badgeText}>{bookmark.type}</Text>
            </View>
          </View>
        ))
      ) : (
        <View style={styles.empty}>
          <Ionicons name="bookmark-outline" size={48} color={mutedForeground} />
          <Text style={[styles.emptyText, { color: mutedForeground }]}>No bookmarks yet</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
    borderBottomWidth: 1,
    paddingBottom: 8,
  },
  headerText: {
    fontSize: 20,
    fontWeight: '600',
  },
  bookmarkCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  bookmarkText: {
    flex: 1,
  },
  bookmarkTitle: {
    fontSize: 16,
    fontWeight: '500',
  },
  bookmarkDate: {
    fontSize: 12,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: 'white',
  },
  empty: {
    marginTop: 48,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 8,
    fontSize: 14,
  },
});
