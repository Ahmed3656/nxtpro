import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';

import { EmptyState, ErrorState, ListSkeleton } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib';
import { resolveBackendMediaUrl } from '@/lib/mediaUrls';
import type { PostResponse } from '@/types/post';
import { parsePostContent } from '@/utils';

type BookmarkTabType = 'posts' | 'players' | 'scouts';

export default function BookmarksScreen() {
  const router = useRouter();
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<BookmarkTabType>('posts');
  const [bookmarkedPosts, setBookmarkedPosts] = useState<PostResponse[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isRefreshingPosts, setIsRefreshingPosts] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const backgroundColor = useThemeColor({}, 'background');
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const muted = useThemeColor({}, 'muted');

  const loadBookmarkedPosts = useCallback(
    async (refresh = false) => {
      if (!token) {
        setBookmarkedPosts([]);
        setIsLoadingPosts(false);
        setPostsError('Sign in to see bookmarked posts');
        return;
      }

      if (refresh) {
        setIsRefreshingPosts(true);
      } else {
        setIsLoadingPosts(true);
      }

      try {
        const response = await api.posts.bookmarks(token, { page: 1, limit: 50 });
        setBookmarkedPosts(response.data ?? []);
        setPostsError(null);
      } catch (err) {
        setBookmarkedPosts([]);
        setPostsError(err instanceof Error ? err.message : 'Unable to load bookmarked posts');
      } finally {
        setIsLoadingPosts(false);
        setIsRefreshingPosts(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (activeTab === 'posts') {
      void loadBookmarkedPosts();
    }
  }, [activeTab, loadBookmarkedPosts]);

  const handleUnbookmarkPost = async (postId: string) => {
    if (!token) return;
    const previous = bookmarkedPosts;
    setBookmarkedPosts((posts) => posts.filter((post) => post.id !== postId));

    try {
      await api.posts.unbookmark(token, postId);
    } catch {
      setBookmarkedPosts(previous);
    }
  };

  const tabs: { value: BookmarkTabType; label: string; icon: string }[] = [
    { value: 'posts', label: 'Posts', icon: 'document-text' },
    { value: 'players', label: 'Players', icon: 'people' },
    { value: 'scouts', label: 'Scouts', icon: 'search' },
  ];

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <View style={[styles.tabsContainer, { backgroundColor: card, borderBottomColor: border }]}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.value}
            style={[styles.tab, activeTab === tab.value && { borderBottomColor: brand }]}
            onPress={() => setActiveTab(tab.value)}
            activeOpacity={0.7}
          >
            <Ionicons name={tab.icon as any} size={18} color={activeTab === tab.value ? brand : mutedForeground} />
            <Text style={[styles.tabText, { color: activeTab === tab.value ? brand : mutedForeground }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          activeTab === 'posts' ? (
            <RefreshControl refreshing={isRefreshingPosts} onRefresh={() => void loadBookmarkedPosts(true)} />
          ) : undefined
        }
      >
        {activeTab === 'posts' && (
          <>
            {isLoadingPosts ? (
              <ListSkeleton count={5} lines={2} avatarSize={64} avatarShape="rounded" showTrailing variant="card" />
            ) : postsError ? (
              <ErrorState
                title="Unable to load posts"
                message={postsError}
                actionLabel="Try again"
                onAction={() => void loadBookmarkedPosts()}
              />
            ) : bookmarkedPosts.length === 0 ? (
              <EmptyState
                icon="document-text-outline"
                title="No bookmarked posts"
                message="Posts you bookmark will appear here"
              />
            ) : (
              <View style={styles.postsList}>
                {bookmarkedPosts.map((post) => {
                  const parsed = parsePostContent(post.caption);
                  const attachment = post.attachments?.[0];
                  const thumbnailUrl = resolveBackendMediaUrl(attachment?.videoThumbnailUrl) ?? resolveBackendMediaUrl(attachment?.url);

                  return (
                    <TouchableOpacity
                      key={post.id}
                      style={[styles.postCard, { backgroundColor: card, borderColor: border }]}
                      onPress={() => router.push(`/post/${post.id}`)}
                      activeOpacity={0.85}
                    >
                      <View style={[styles.postThumb, { backgroundColor: muted }]}>
                        {thumbnailUrl ? (
                          <Image
                            source={{ uri: thumbnailUrl }}
                            style={styles.postThumbImage}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                          />
                        ) : (
                          <Ionicons name="document-text-outline" size={24} color={mutedForeground} />
                        )}
                      </View>
                      <View style={styles.postInfo}>
                        <Text style={[styles.postTitle, { color: cardForeground }]} numberOfLines={1}>
                          {parsed.title || 'Untitled Post'}
                        </Text>
                        {parsed.body ? (
                          <Text style={[styles.postBody, { color: mutedForeground }]} numberOfLines={2}>
                            {parsed.body}
                          </Text>
                        ) : null}
                        <View style={styles.postStats}>
                          <Text style={[styles.postStatText, { color: mutedForeground }]}>{post.likesCount} likes</Text>
                          <Text style={[styles.postStatText, { color: mutedForeground }]}>
                            {post.commentsCount} comments
                          </Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={styles.unbookmarkButton}
                        onPress={() => void handleUnbookmarkPost(post.id)}
                        hitSlop={8}
                      >
                        <Ionicons name="bookmark" size={22} color="#f59e0b" />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}

        {activeTab === 'players' && (
          <EmptyState
            icon="people-outline"
            title="No bookmarked players"
            message="Players you bookmark will appear here"
          />
        )}

        {activeTab === 'scouts' && (
          <EmptyState
            icon="search-outline"
            title="No bookmarked scouts"
            message="Scouts you bookmark will appear here"
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingHorizontal: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 16,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
  },
  postsList: {
    gap: 12,
  },
  postCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    gap: 12,
  },
  postThumb: {
    width: 64,
    height: 64,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postThumbImage: {
    width: '100%',
    height: '100%',
  },
  postInfo: {
    flex: 1,
    minWidth: 0,
  },
  postTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  postBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  postStats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  postStatText: {
    fontSize: 12,
    fontWeight: '500',
  },
  unbookmarkButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
