import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib';
import { getConnectionUiState } from '@/lib/api/connections';
import { resolveBackendMediaUrl } from '@/lib/mediaUrls';
import { getLastNonReelsTabHref } from '@/lib/navigation';
import { parsePostContent } from '@/utils';
import type { ConnectableRole, ConnectionsList } from '@/types';

import { PlayerFeedCard } from './components/PlayerFeedCard';
import { FeedHeaderSkeleton, PlayerFeedCardSkeleton } from './components/PlayerFeedCardSkeleton';

const PAGE_SIZE = 10;
type RawRecord = Record<string, unknown>;
type FeedPresentation = 'feed' | 'reels';

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null;
}

function pickString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return undefined;
}

function pickRecord(...values: unknown[]): RawRecord | undefined {
  return values.find(isRecord);
}

function inferContentType(url?: string, fallback?: unknown): 'image' | 'video' {
  const explicit = String(fallback ?? '').toLowerCase();
  if (explicit === 'video' || explicit === 'image') return explicit;
  return /\.(mp4|mov|webm|mkv|avi)(\?|#|$)/i.test(url ?? '') ? 'video' : 'image';
}

function formatRelativeTime(value?: string): string {
  if (!value) return 'Recently';

  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return 'Recently';

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (elapsedSeconds < 5) return 'Just now';
  if (elapsedSeconds < 60) return `${elapsedSeconds} second${elapsedSeconds === 1 ? '' : 's'} ago`;

  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  if (elapsedMinutes < 60) return `${elapsedMinutes} minute${elapsedMinutes === 1 ? '' : 's'} ago`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours} hour${elapsedHours === 1 ? '' : 's'} ago`;

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return `${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago`;

  const elapsedWeeks = Math.floor(elapsedDays / 7);
  if (elapsedWeeks < 5) return `${elapsedWeeks} week${elapsedWeeks === 1 ? '' : 's'} ago`;

  const elapsedMonths = Math.floor(elapsedDays / 30);
  if (elapsedMonths < 12) return `${elapsedMonths} month${elapsedMonths === 1 ? '' : 's'} ago`;

  const elapsedYears = Math.floor(elapsedDays / 365);
  return `${elapsedYears} year${elapsedYears === 1 ? '' : 's'} ago`;
}

function pickCreator(raw: RawRecord | undefined) {
  if (!raw) return undefined;
  const u = raw.author ?? raw.user ?? raw.creator;
  if (!isRecord(u)) return undefined;
  const o = u;
  const profile = pickRecord(o.profile, o.playerProfile, o.player_profile, o.scoutProfile, o.scout_profile);
  const id = String(o.id ?? o.userId ?? o.user_id ?? '').trim();
  const role = String(o.role ?? '').trim().toLowerCase();
  const profilePictureUrl = resolveBackendMediaUrl(
    pickString(
      o.profilePictureUrl,
      o.profile_picture_url,
      o.avatarUrl,
      o.avatar_url,
      profile?.profilePictureUrl,
      profile?.profile_picture_url,
      profile?.avatarUrl,
      profile?.avatar_url,
    ),
  );

  return {
    id: id || undefined,
    role: role || undefined,
    fullName: pickString(o.fullName, o.full_name, o.name, profile?.fullName, profile?.full_name, profile?.name),
    position: pickString(o.position, o.primary_position, profile?.position, profile?.primary_position, profile?.organization),
    profilePictureUrl: profilePictureUrl ?? undefined,
    isVerified: Boolean(o.isVerified ?? o.is_verified),
  };
}

function mapPostToPlayerCard(
  item: import('@/types/post').PostResponse | Record<string, unknown>,
): React.ComponentProps<typeof PlayerFeedCard> {
  const raw = item as Record<string, unknown>;
  const id = String(raw.id ?? '');
  const userId = String(raw.userId ?? raw.user_id ?? '').trim();
  const caption = (raw.caption as string) ?? '';
  const parsedContent = parsePostContent(caption);
  const likesCount = Number(raw.likesCount ?? raw.likes_count ?? 0);
  const commentsCount = Number(raw.commentsCount ?? raw.comments_count ?? 0);
  const isLiked = Boolean(raw.isLiked ?? raw.is_liked);
  const isBookmarked = Boolean(raw.isBookmarked ?? raw.is_bookmarked);
  const createdAt = String(raw.createdAt ?? raw.created_at ?? '');
  const musicRecord = isRecord(raw.music) ? raw.music : undefined;
  const musicUrl = resolveBackendMediaUrl(
    pickString(musicRecord?.url, musicRecord?.musicUrl, musicRecord?.music_url, raw.musicUrl, raw.music_url),
  );
  const music = musicUrl
    ? {
        url: musicUrl,
        title: pickString(musicRecord?.title, musicRecord?.musicTitle, musicRecord?.music_title, raw.musicTitle, raw.music_title),
        artist: pickString(
          musicRecord?.artist,
          musicRecord?.musicArtist,
          musicRecord?.music_artist,
          raw.musicArtist,
          raw.music_artist,
        ),
      }
    : null;
  const attachments = Array.isArray(raw.attachments) ? raw.attachments.filter(isRecord) : [];
  const mappedAttachments = attachments.flatMap((a) => {
    const url = resolveBackendMediaUrl(pickString(a.url, a.mediaUrl, a.media_url));
    const videoThumbnailUrl = resolveBackendMediaUrl(
      pickString(a.videoThumbnailUrl, a.video_thumbnail_url, a.thumbnailUrl, a.thumbnail_url),
    );
    const contentType = inferContentType(url ?? videoThumbnailUrl ?? undefined, a.contentType ?? a.content_type);
    if (contentType === 'video') {
      if (url) {
        return [
          {
            url,
            contentType,
            videoThumbnailUrl: videoThumbnailUrl ?? undefined,
          },
        ];
      }

      if (videoThumbnailUrl) {
        return [
          {
            url: videoThumbnailUrl,
            contentType: 'image' as const,
          },
        ];
      }

      return [];
    }

    const sourceUrl = url ?? videoThumbnailUrl;
    if (!sourceUrl) return [];

    return [
      {
        url: sourceUrl,
        contentType: 'image' as const,
        videoThumbnailUrl: videoThumbnailUrl ?? undefined,
      },
    ];
  });

  const creator = pickCreator(raw);
  const name = creator?.fullName ?? 'Unknown user';
  const position = creator?.position ?? '';
  const verified = creator?.isVerified ?? false;

  return {
    id,
    profileId: creator?.id || userId || undefined,
    profileRole: creator?.role ?? 'player',
    profilePictureUrl: creator?.profilePictureUrl ?? null,
    name,
    position,
    age: formatRelativeTime(createdAt),
    location: '',
    rating: 0,
    title: parsedContent.title || (parsedContent.body ? '' : 'Untitled Post'),
    bio: parsedContent.body,
    stats: {},
    attachments: mappedAttachments,
    music,
    verified,
    initialLikeCount: likesCount,
    initialCommentCount: commentsCount,
    initialIsLiked: isLiked,
    initialIsSaved: isBookmarked,
  };
}

interface FYPScreenProps {
  presentation?: FeedPresentation;
}

export function FYPScreen({ presentation = 'feed' }: FYPScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const isReels = presentation === 'reels';

  const { token, user } = useAuth();
  const { error: showError, info: showInfo, success: showSuccess, warning: showWarning } = useToast();
  const [players, setPlayers] = useState<React.ComponentProps<typeof PlayerFeedCard>[]>([]);
  const [connections, setConnections] = useState<ConnectionsList | null>(null);
  const [connectingIds, setConnectingIds] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const [listHeight, setListHeight] = useState(0);
  const [reelGestureLocked, setReelGestureLocked] = useState(false);
  const [isScreenFocused, setIsScreenFocused] = useState(true);
  const listRef = useRef<FlatList<React.ComponentProps<typeof PlayerFeedCard>> | null>(null);
  const loadingPageKeys = useRef(new Set<string>());
  const skeletonReelHeight = listHeight > 0 ? listHeight : windowHeight;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: isReels ? 85 : 75 }).current;
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: { isViewable?: boolean; item?: { id?: string } }[] }) => {
      const first = viewableItems.find((item) => item.isViewable && item.item?.id);
      setVisiblePostId(first?.item?.id ?? null);
      if (typeof (first as { index?: number } | undefined)?.index === 'number') {
        setVisibleIndex((first as { index: number }).index);
      }
    },
  ).current;

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      if (isReels && listHeight > 0 && players.length > 0) {
        requestAnimationFrame(() => {
          listRef.current?.scrollToIndex({
            index: Math.min(visibleIndex, players.length - 1),
            animated: false,
          });
        });
      }

      return () => {
        setIsScreenFocused(false);
        setVisiblePostId(null);
        setReelGestureLocked(false);
      };
    }, [isReels, listHeight, players.length, visibleIndex]),
  );

  const loadConnections = useCallback(async () => {
    if (!token || !user?.id) {
      setConnections(null);
      return;
    }

    try {
      const nextConnections = await api.connections.list(token);
      setConnections(nextConnections);
    } catch {
      setConnections(null);
    }
  }, [token, user?.id]);

  const loadPage = useCallback(
    async (pageNum: number, append: boolean) => {
      const pageKey = `${token ?? 'public'}:${pageNum}:${append ? 'append' : 'replace'}`;
      if (loadingPageKeys.current.has(pageKey)) return;
      loadingPageKeys.current.add(pageKey);

      if (!append) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      if (!append) setErrorMessage(null);
      try {
        const resp = await api.posts.fyp(token, {
          page: pageNum,
          limit: PAGE_SIZE,
        });
        const data = resp?.data ?? [];
        const resolvedPage = resp?.page ?? pageNum;
        const resolvedTotalPages = resp?.totalPages ?? Math.max(1, resolvedPage);
        setPage(resolvedPage);
        setTotalPages(resolvedTotalPages);

        const items = (Array.isArray(data) ? data : []).map((d) => mapPostToPlayerCard(d));

        if (append) {
          setPlayers((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const newItems = items.filter((p) => !seen.has(p.id));
            return [...prev, ...newItems];
          });
        } else {
          setPlayers(items);
          if (isReels) {
            setVisiblePostId(items[0]?.id ?? null);
            setVisibleIndex(0);
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to load your feed.';
        if (!append) {
          setPlayers([]);
          setErrorMessage(message);
        } else {
          showError(message);
        }
      } finally {
        loadingPageKeys.current.delete(pageKey);
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [isReels, showError, token],
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setPage(1);
    await Promise.all([loadPage(1, false), loadConnections()]);
    setRefreshing(false);
  }, [loadConnections, loadPage]);

  useEffect(() => {
    setPage(1);
    setTotalPages(1);
    loadPage(1, false);
    void loadConnections();
  }, [token, loadConnections, loadPage]);

  const hasMore = page < totalPages;

  const loadMore = useCallback(() => {
    if (loadingMore || loading || !hasMore) return;
    const next = page + 1;
    loadPage(next, true);
  }, [hasMore, loading, loadingMore, loadPage, page]);

  const handleFeedLike = useCallback(
    async (postId: string, nextLiked: boolean) => {
      if (!token) {
        showInfo('Sign in to like posts.');
        router.push('/(auth)/login');
        throw new Error('Please sign in to like posts');
      }

      const result = nextLiked ? await api.posts.like(token, postId) : await api.posts.unlike(token, postId);
      setPlayers((prev) =>
        prev.map((item) =>
          item.id === postId
            ? {
                ...item,
                initialIsLiked: result.liked,
                initialLikeCount: result.likesCount,
              }
            : item,
        ),
      );
      return result;
    },
    [router, showInfo, token],
  );

  const handleFeedBookmark = useCallback(
    async (postId: string, nextSaved: boolean) => {
      if (!token) {
        showInfo('Sign in to save posts.');
        router.push('/(auth)/login');
        throw new Error('Please sign in to bookmark posts');
      }

      const result = nextSaved ? await api.posts.bookmark(token, postId) : await api.posts.unbookmark(token, postId);
      setPlayers((prev) =>
        prev.map((item) =>
          item.id === postId
            ? {
                ...item,
                initialIsSaved: result.bookmarked,
              }
            : item,
        ),
      );
      return result;
    },
    [router, showInfo, token],
  );

  const handleFeedShare = useCallback(
    async (postId: string) => {
      if (!token) {
        showInfo('Sign in to share posts.');
        router.push('/(auth)/login');
        throw new Error('Please sign in to share posts');
      }
      return api.posts.share(token, postId);
    },
    [router, showInfo, token],
  );

  const handleConnect = useCallback(
    async (targetUserId: string, targetRole: 'player' | 'scout') => {
      if (!token || !user?.id) {
        showInfo('Sign in to connect.');
        router.push('/(auth)/login');
        return;
      }

      if (user.id === targetUserId) {
        showInfo('Connect is unavailable on your own profile.');
        return;
      }

      if (user.role !== 'player' && user.role !== 'scout') {
        showInfo('Connect is unavailable for this account role.');
        return;
      }

      const state = getConnectionUiState({
        connections,
        currentUserId: user.id,
        currentUserRole: user.role,
        targetUserId,
        targetRole,
      });

      if (state !== 'none') {
        showInfo(`${state === 'connected' ? 'You are already connected.' : 'A connection request already exists.'}`);
        return;
      }

      setConnectingIds((prev) => ({ ...prev, [targetUserId]: true }));
      try {
        await api.connections.connect(token, user.role as ConnectableRole, targetRole, targetUserId);
        showSuccess('Connection request sent.');
        await loadConnections();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to create connection request.';
        if (message.toLowerCase().includes('already exists')) {
          showWarning('A connection request already exists.');
          await loadConnections();
        } else {
          showError(message);
        }
      } finally {
        setConnectingIds((prev) => {
          const next = { ...prev };
          delete next[targetUserId];
          return next;
        });
      }
    },
    [connections, loadConnections, router, showError, showInfo, showSuccess, showWarning, token, user?.id, user?.role],
  );

  const renderItem = useCallback(
    ({ item }: { item: React.ComponentProps<typeof PlayerFeedCard> }) => {
      const targetUserId = item.profileId;
      const targetRole = item.profileRole === 'player' || item.profileRole === 'scout' ? item.profileRole : null;

      return (
        <PlayerFeedCard
          key={item.id}
          {...item}
          currentUserId={user?.id}
          connectionState={getConnectionUiState({
            connections,
            currentUserId: user?.id,
            currentUserRole: user?.role,
            targetUserId,
            targetRole,
          })}
          connectionBusy={targetUserId ? Boolean(connectingIds[targetUserId]) : false}
          isActive={isScreenFocused && visiblePostId === item.id}
          presentation={presentation}
          reelHeight={isReels && listHeight > 0 ? listHeight : undefined}
          onReelsBack={() => router.replace(getLastNonReelsTabHref())}
          onReelGestureLockChange={setReelGestureLocked}
          onConnect={handleConnect}
          onLike={handleFeedLike}
          onBookmark={handleFeedBookmark}
          onShare={handleFeedShare}
        />
      );
    },
    [
      connectingIds,
      connections,
      handleConnect,
      handleFeedBookmark,
      handleFeedLike,
      handleFeedShare,
      isReels,
      isScreenFocused,
      listHeight,
      presentation,
      router,
      user?.id,
      user?.role,
      visiblePostId,
    ],
  );

  const keyExtractor = useCallback((item: React.ComponentProps<typeof PlayerFeedCard>) => item.id ?? '', []);

  const renderFooter = () =>
    loadingMore ? (
      <View style={styles.footerSkeleton}>
        <PlayerFeedCardSkeleton />
      </View>
    ) : null;

  const renderFeedHeader = () =>
    isReels ? null : (
      <View style={[styles.feedHeader, { backgroundColor: cardColor, borderColor }]}>
        <View style={styles.feedHeaderTop}>
          <View style={[styles.feedAvatar, { backgroundColor: brand }]}>
            <Text style={styles.feedAvatarText}>{String(user?.name ?? 'N').charAt(0).toUpperCase()}</Text>
          </View>
          <TouchableOpacity
            style={[styles.feedComposer, { borderColor }]}
            activeOpacity={0.82}
            onPress={() => {
              if (token) {
                router.push('/post/create');
                return;
              }
              showInfo('Sign in to post.');
              router.push('/(auth)/login');
            }}
          >
            <Text style={[styles.feedComposerText, { color: textSecondary }]}>Share an update...</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.feedQuickActions}>
          <TouchableOpacity style={styles.feedQuickAction} onPress={() => router.push('/players')}>
            <Ionicons name="people-outline" size={18} color={brand} />
            <Text style={[styles.feedQuickActionText, { color: textColor }]}>Players</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.feedQuickAction} onPress={() => router.push('/events')}>
            <Ionicons name="calendar-outline" size={18} color={brand} />
            <Text style={[styles.feedQuickActionText, { color: textColor }]}>Events</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.feedQuickAction} onPress={() => router.push('/(tabs)/fyp')}>
            <Ionicons name="play-circle-outline" size={18} color={brand} />
            <Text style={[styles.feedQuickActionText, { color: textColor }]}>Reels</Text>
          </TouchableOpacity>
        </View>
      </View>
    );

  if (loading && players.length === 0) {
    return (
      <View
        style={[styles.container, { backgroundColor }]}
        onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
      >
        <View style={[styles.listContent, isReels ? styles.reelsListContent : null]}>
          {isReels ? (
            <>
              <PlayerFeedCardSkeleton presentation="reels" reelHeight={skeletonReelHeight} />
              <PlayerFeedCardSkeleton presentation="reels" reelHeight={skeletonReelHeight} />
            </>
          ) : (
            <>
              <FeedHeaderSkeleton />
              <PlayerFeedCardSkeleton />
              <PlayerFeedCardSkeleton />
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor }]}
      onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
    >
      <FlatList
        ref={listRef}
        data={players}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={[styles.listContent, isReels ? styles.reelsListContent : null]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        scrollEnabled={!isReels || !reelGestureLocked}
        pagingEnabled={isReels}
        snapToInterval={isReels && listHeight > 0 ? listHeight : undefined}
        decelerationRate={isReels ? 'fast' : 'normal'}
        snapToAlignment="start"
        disableIntervalMomentum={isReels}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        initialNumToRender={isReels ? 2 : 5}
        maxToRenderPerBatch={isReels ? 2 : 5}
        windowSize={isReels ? 3 : 7}
        removeClippedSubviews={isReels}
        getItemLayout={
          isReels && listHeight > 0
            ? (_data, index) => ({
                length: listHeight,
                offset: listHeight * index,
                index,
              })
            : undefined
        }
        onScrollToIndexFailed={(info) => {
          if (!isReels || listHeight <= 0) return;
          requestAnimationFrame(() => {
            listRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: false,
            });
          });
        }}
        ListHeaderComponent={renderFeedHeader}
        ListFooterComponent={isReels ? null : renderFooter}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: textSecondary }]}>
              {errorMessage ? `Unable to load ${isReels ? 'reels' : 'feed'}` : `No ${isReels ? 'reels' : 'posts'} yet`}
            </Text>
            <Text style={[styles.emptyText, { color: textSecondary }]}>
              {errorMessage ?? 'Check back soon or pull to refresh.'}
            </Text>
            {errorMessage ? (
              <TouchableOpacity style={styles.retryButton} onPress={() => void refresh()} activeOpacity={0.85}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        }
      />
      {isReels ? (
        <TouchableOpacity
          style={[styles.reelsBackButton, { top: Math.max(insets.top + 16, 56) }]}
          onPress={() => router.replace(getLastNonReelsTabHref())}
          activeOpacity={0.8}
        >
          <Ionicons name="chevron-back" size={28} color="#ffffff" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 16,
  },
  reelsListContent: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  footer: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  footerSkeleton: {
    paddingTop: 8,
  },
  feedHeader: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  feedHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedAvatarText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16,
  },
  feedComposer: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 42,
    justifyContent: 'center',
  },
  feedComposerText: {
    fontSize: 15,
    fontWeight: '500',
  },
  feedQuickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  feedQuickAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  feedQuickActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  reelsBackButton: {
    position: 'absolute',
    left: 12,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
  },
  empty: {
    paddingVertical: 48,
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 21,
  },
  retryButton: {
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: '#111827',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: {
    color: '#ffffff',
    fontWeight: '700',
  },
});
