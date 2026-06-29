import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { ErrorState } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib/api';
import { resolveBackendMediaUrl } from '@/lib/mediaUrls';
import type { PostResponse } from '@/types/post';

type MediaTab = 'all' | 'photos' | 'videos';

interface ProfileMediaScreenProps {
  playerId: string;
}

interface ProfileMediaItem {
  id: string;
  postId: string;
  type: 'image' | 'video';
  url: string;
  thumbnailUrl?: string | null;
  caption: string;
  createdAt: string;
}

const PAGE_SIZE = 24;
const tabs: { value: MediaTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'photos', label: 'Photos' },
  { value: 'videos', label: 'Videos' },
];

function isVideoUrl(url: string): boolean {
  return /\.(mp4|mov|m4v|avi|mkv|webm)(\?|#|$)/i.test(url);
}

function mapPostMedia(post: PostResponse): ProfileMediaItem[] {
  return (post.attachments ?? []).flatMap((attachment) => {
    const url = resolveBackendMediaUrl(attachment.url);
    if (!url) return [];

    const type = attachment.contentType === 'video' || isVideoUrl(url) ? 'video' : 'image';
    return [
      {
        id: attachment.id,
        postId: post.id,
        type,
        url,
        thumbnailUrl: resolveBackendMediaUrl(attachment.videoThumbnailUrl) ?? attachment.videoThumbnailUrl ?? null,
        caption: post.caption ?? '',
        createdAt: post.createdAt,
      },
    ];
  });
}

export function ProfileMediaScreen({ playerId }: ProfileMediaScreenProps) {
  const router = useRouter();
  const { token } = useAuth();
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const brand = useThemeColor({}, 'brand');

  const [activeTab, setActiveTab] = useState<MediaTab>('all');
  const [items, setItems] = useState<ProfileMediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    if (activeTab === 'photos') return items.filter((item) => item.type === 'image');
    if (activeTab === 'videos') return items.filter((item) => item.type === 'video');
    return items;
  }, [activeTab, items]);

  const loadPage = useCallback(
    async (nextPage: number, append: boolean) => {
      if (!playerId) {
        setError('Missing profile id.');
        setLoading(false);
        return;
      }

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const response = await api.posts.list(token ?? undefined, {
          page: nextPage,
          limit: PAGE_SIZE,
          userId: playerId,
        });
        const nextItems = (response.data ?? []).flatMap(mapPostMedia);

        setItems((prev) => {
          if (!append) return nextItems;
          const byId = new Map(prev.map((item) => [item.id, item]));
          nextItems.forEach((item) => byId.set(item.id, item));
          return Array.from(byId.values());
        });
        setPage(response.page ?? nextPage);
        setTotalPages(response.totalPages ?? 1);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load media');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [playerId, token],
  );

  useEffect(() => {
    void loadPage(1, false);
  }, [loadPage]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPage(1, false);
    setRefreshing(false);
  }, [loadPage]);

  const handleScroll = (event: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const nearBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 220;
    if (!nearBottom || loadingMore || page >= totalPages) return;
    void loadPage(page + 1, true);
  };

  if (loading && items.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor }]}>
        <ActivityIndicator size="large" color={brand} />
      </View>
    );
  }

  if (error && items.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor }]}>
        <ErrorState title="Unable to load media" message={error} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <View style={[styles.tabs, { backgroundColor: card, borderColor: border }]}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.value}
            style={[styles.tab, activeTab === tab.value && { backgroundColor: brand }]}
            onPress={() => setActiveTab(tab.value)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, { color: activeTab === tab.value ? '#ffffff' : textSecondary }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        onScroll={handleScroll}
        scrollEventThrottle={120}
      >
        {filteredItems.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name={activeTab === 'videos' ? 'videocam-outline' : 'images-outline'} size={42} color={textSecondary} />
            <Text style={[styles.emptyTitle, { color: textColor }]}>No media yet</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {filteredItems.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={[styles.cell, { backgroundColor: muted, borderColor: border }]}
                activeOpacity={0.86}
                onPress={() => router.push(`/post/${item.postId}`)}
              >
                {item.type === 'image' || item.thumbnailUrl ? (
                  <Image
                    source={{ uri: item.type === 'video' ? item.thumbnailUrl || item.url : item.url }}
                    style={styles.media}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                ) : (
                  <View style={styles.videoFallback}>
                    <Ionicons name="videocam" size={24} color={textSecondary} />
                  </View>
                )}
                {item.type === 'video' ? (
                  <View style={styles.badge}>
                    <Ionicons name="play" size={12} color="#ffffff" />
                  </View>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {loadingMore ? (
          <View style={styles.loadingMore}>
            <ActivityIndicator size="small" color={brand} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 8,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: 36,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
  },
  cell: {
    width: '32.7%',
    aspectRatio: 1,
    borderRadius: 3,
    borderWidth: 0.5,
    overflow: 'hidden',
    position: 'relative',
  },
  media: {
    width: '100%',
    height: '100%',
  },
  videoFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  loadingMore: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});
