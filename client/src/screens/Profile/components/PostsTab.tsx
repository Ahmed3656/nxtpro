import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

import { useThemeColor } from '@/hooks/useThemeColor';

interface ProfilePost {
  id: string;
  caption: string;
  createdAt: string;
  mediaUrls: string[];
}

interface PostsTabProps {
  posts: ProfilePost[];
  onPostPress: (post: ProfilePost) => void;
  isLoading?: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
}

const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm'];

function isVideoUrl(url: string): boolean {
  const normalized = url.toLowerCase();
  return VIDEO_EXTENSIONS.some((ext) => normalized.includes(ext));
}

export function PostsTab({
  posts,
  onPostPress,
  isLoading = false,
  isLoadingMore = false,
  hasMore = false,
}: PostsTabProps) {
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');

  if (isLoading) {
    return (
      <View style={styles.grid}>
        {Array.from({ length: 12 }).map((_, index) => (
          <View key={`post-skeleton-${index}`} style={[styles.gridCell, { backgroundColor: muted }]} />
        ))}
      </View>
    );
  }

  if (posts.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="grid-outline" size={46} color={mutedForeground} />
        <Text style={[styles.emptyText, { color: mutedForeground }]}>No posts yet</Text>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.grid}>
        {posts.map((post) => {
          const primaryMedia = post.mediaUrls[0] ?? null;
          const hasMedia = Boolean(primaryMedia);
          const isVideo = hasMedia ? isVideoUrl(primaryMedia) : false;
          const isCarousel = post.mediaUrls.length > 1;

          return (
            <TouchableOpacity
              key={post.id}
              style={[styles.gridCell, { borderColor: border }]}
              activeOpacity={0.85}
              onPress={() => onPostPress(post)}
            >
              {hasMedia && !isVideo ? (
                <Image source={{ uri: primaryMedia! }} style={styles.media} contentFit="cover" cachePolicy="memory-disk" />
              ) : (
                <View style={[styles.fallback, { backgroundColor: muted }]}>
                  <Ionicons
                    name={isVideo ? 'play-circle' : 'document-text-outline'}
                    size={24}
                    color={mutedForeground}
                  />
                  <Text style={[styles.fallbackCaption, { color: mutedForeground }]} numberOfLines={2}>
                    {post.caption || (isVideo ? 'Video post' : 'Text post')}
                  </Text>
                </View>
              )}

              {isVideo && hasMedia ? (
                <View style={styles.topRightBadge}>
                  <Ionicons name="play" size={12} color="white" />
                </View>
              ) : null}

              {isCarousel ? (
                <View style={styles.topRightBadge}>
                  <Ionicons name="copy-outline" size={12} color="white" />
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {isLoadingMore && (
        <View style={styles.loadingMore}>
          <ActivityIndicator size="small" color={cardForeground} />
        </View>
      )}

      {!isLoadingMore && hasMore && (
        <Text style={[styles.moreHint, { color: mutedForeground }]}>Scroll to load more posts</Text>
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
  gridCell: {
    width: '32.6%',
    aspectRatio: 1,
    borderRadius: 2,
    overflow: 'hidden',
    borderWidth: 0.5,
    position: 'relative',
  },
  media: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    gap: 6,
  },
  fallbackCaption: {
    fontSize: 10,
    textAlign: 'center',
    fontWeight: '600',
  },
  topRightBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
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
    marginTop: 10,
    fontSize: 16,
  },
});
