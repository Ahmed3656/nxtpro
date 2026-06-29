import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

import { useThemeColor } from '@/hooks/useThemeColor';

interface PictureItem {
  id: string;
  postId: string;
  url: string;
  caption: string;
  createdAt: string;
}

interface PicturesTabProps {
  pictures: PictureItem[];
  onPicturePress: (picture: PictureItem) => void;
  isLoading?: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
}

export function PicturesTab({
  pictures,
  onPicturePress,
  isLoading = false,
  isLoadingMore = false,
  hasMore = false,
}: PicturesTabProps) {
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');

  if (isLoading) {
    return (
      <View style={styles.grid}>
        {Array.from({ length: 12 }).map((_, index) => (
          <View key={`picture-skeleton-${index}`} style={[styles.photoCell, { backgroundColor: muted }]} />
        ))}
      </View>
    );
  }

  if (pictures.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="images-outline" size={48} color={mutedForeground} />
        <Text style={[styles.emptyText, { color: mutedForeground }]}>No pictures yet</Text>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.grid}>
        {pictures.map((picture) => (
          <TouchableOpacity
            key={picture.id}
            style={[styles.photoCell, { borderColor: border }]}
            onPress={() => onPicturePress(picture)}
            activeOpacity={0.85}
          >
            <Image source={{ uri: picture.url }} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" />
            {picture.caption ? (
              <View style={styles.captionOverlay}>
                <Text style={styles.captionText} numberOfLines={1}>
                  {picture.caption}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>

      {isLoadingMore && (
        <View style={styles.loadingMore}>
          <ActivityIndicator size="small" color={cardForeground} />
        </View>
      )}

      {!isLoadingMore && hasMore && (
        <Text style={[styles.moreHint, { color: mutedForeground }]}>Scroll to load more photos</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  photoCell: {
    width: '32.6%',
    aspectRatio: 1,
    borderRadius: 2,
    overflow: 'hidden',
    borderWidth: 0.5,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  captionOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 6,
    paddingVertical: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
  },
  captionText: {
    color: 'white',
    fontSize: 10,
    fontWeight: '500',
  },
  loadingMore: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  moreHint: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  emptyText: {
    marginTop: 12,
    fontSize: 16,
  },
});
