import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';
import { resolveBackendMediaUrl } from '@/lib/mediaUrls';
import { parsePostContent } from '@/utils';
import type { CommentResponse } from '@/types/post';

interface Comment {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string | null;
  content: string;
  timestamp: string;
  likes: number;
  isLiked: boolean;
}

function mapComment(comment: CommentResponse, currentUserId?: string): Comment {
  const shortUserId = comment.userId.slice(0, 6).toUpperCase();
  const userName =
    comment.userId === currentUserId
      ? 'You'
      : comment.userName || `User ${shortUserId}`;

  return {
    id: comment.id,
    userId: comment.userId,
    userName,
    userAvatar: resolveBackendMediaUrl(comment.userAvatarUrl) ?? null,
    content: comment.content,
    timestamp: formatRelativeTime(comment.createdAt),
    likes: 0,
    isLiked: false,
  };
}

type PostAttachment = {
  id: string;
  postId: string;
  contentType: 'image' | 'video';
  url: string;
  position: number;
  videoDuration?: number;
  videoThumbnailUrl?: string | null;
};

type ExpoVideoModule = {
  VideoView: React.ComponentType<{
    player: unknown;
    style?: unknown;
    contentFit?: 'contain' | 'cover' | 'fill';
    nativeControls?: boolean;
    allowsFullscreen?: boolean;
    allowsPictureInPicture?: boolean;
  }>;
  useVideoPlayer: (source: string | null, setup?: (player: { loop: boolean }) => void) => unknown;
};

let expoVideoModule: ExpoVideoModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  expoVideoModule = require('expo-video') as ExpoVideoModule;
} catch {
  expoVideoModule = null;
}

function safelyPlayVideo(player: unknown): boolean {
  try {
    const videoPlayer = player as { play?: () => void };
    if (typeof videoPlayer.play === 'function') {
      videoPlayer.play.call(videoPlayer);
    }
    return true;
  } catch {
    return false;
  }
}

function VideoAttachment({ url }: { url: string }) {
  const module = expoVideoModule;
  const [started, setStarted] = useState(false);
  if (!module) return null;

  const player = module.useVideoPlayer(url, (p) => {
    p.loop = false;
  });

  const startVideo = () => {
    const startedNow = safelyPlayVideo(player);
    setStarted(true);
    if (!startedNow) {
      setTimeout(() => safelyPlayVideo(player), 150);
    }
  };

  return (
    <View style={styles.media}>
      <module.VideoView
        player={player}
        style={styles.media}
        contentFit="contain"
        nativeControls
        allowsFullscreen
        allowsPictureInPicture
      />

      {!started ? (
        <TouchableOpacity style={styles.videoIndicatorBadge} onPress={startVideo} activeOpacity={0.85}>
          <Ionicons name="play" size={18} color="#fff" />
          <Text style={styles.videoIndicatorText}>Play Video</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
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

function AttachmentSlide({
  item,
  width,
  border,
  textSecondary,
}: {
  item: PostAttachment;
  width: number;
  border: string;
  textSecondary: string;
}) {
  const isVideo = item.contentType === 'video';
  const isGif = item.contentType === 'image' && /\.gif(\?|#|$)/i.test(item.url);

  return (
    <View style={[styles.mediaPage, { width }]}>
      {isVideo && expoVideoModule ? (
        <VideoAttachment url={item.url} />
      ) : isVideo ? (
        <View style={[styles.media, styles.noVideoWrapper]}>
          <Ionicons name="videocam-outline" size={28} color={textSecondary} />
          <Text style={[styles.noVideoText, { color: textSecondary }]}>Video unavailable</Text>
        </View>
      ) : (
        <Image source={{ uri: item.url }} contentFit="contain" style={styles.media} cachePolicy="memory-disk" />
      )}

      {isGif ? (
        <View style={styles.mediaTypeBadge}>
          <Text style={styles.mediaTypeBadgeText}>GIF</Text>
        </View>
      ) : null}

      {!isVideo && !item.url ? (
        <View style={[styles.noMediaOverlay, { borderColor: border }]}>
          <Ionicons name="image-outline" size={24} color={textSecondary} />
        </View>
      ) : null}
    </View>
  );
}

export default function PostScreen() {
  const screenWidth = Dimensions.get('window').width;
  const router = useRouter();
  const params = useLocalSearchParams();
  const { token, user } = useAuth();
  const toast = useToast();

  const backgroundColor = useThemeColor({}, 'background');
  const card = useThemeColor({}, 'card');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const muted = useThemeColor({}, 'muted');
  const destructive = useThemeColor({}, 'destructive');

  type PostApiItem = {
    id: string;
    userId?: string;
    user_id?: string;
    author?: {
      id?: string;
      name?: string;
      profilePictureUrl?: string | null;
      profile_picture_url?: string | null;
      position?: string | null;
      isVerified?: boolean;
    } | null;
    caption?: string;
    likesCount?: number;
    commentsCount?: number;
    viewsCount?: number;
    sharesCount?: number;
    isLiked?: boolean;
    isBookmarked?: boolean;
    music?: {
      url: string;
      title: string | null;
      artist: string | null;
      durationMs: number | null;
    } | null;
    attachments?: {
      id: string;
      postId: string;
      contentType: 'image' | 'video';
      url: string;
      position: number;
      videoDuration?: number;
      videoThumbnailUrl?: string | null;
    }[];
    createdAt?: string;
    updatedAt?: string;
  };

  const postId = useMemo(() => String(params.id || params.postId || ''), [params.id, params.postId]);
  const [post, setPost] = useState<PostApiItem | null>(null);
  const [isLoadingPost, setIsLoadingPost] = useState(true);
  const [postError, setPostError] = useState<string | null>(null);

  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [postLiked, setPostLiked] = useState(false);
  const [postLikes, setPostLikes] = useState(0);
  const [postSaved, setPostSaved] = useState(false);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [isLikePending, setIsLikePending] = useState(false);
  const [isBookmarkPending, setIsBookmarkPending] = useState(false);
  const [isSharePending, setIsSharePending] = useState(false);
  const [isReportPending, setIsReportPending] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isMusicEditorOpen, setIsMusicEditorOpen] = useState(false);
  const [musicUrlInput, setMusicUrlInput] = useState('');
  const [musicTitleInput, setMusicTitleInput] = useState('');
  const [musicArtistInput, setMusicArtistInput] = useState('');
  const [isSavingMusic, setIsSavingMusic] = useState(false);

  const loadPost = useCallback(async () => {
    if (!postId) {
      setPostError('Missing post id');
      setIsLoadingPost(false);
      return;
    }

    try {
      setIsLoadingComments(true);
      const [data, commentPage] = await Promise.all([
        api.posts.get(token ?? undefined, postId),
        api.posts.listComments(token ?? undefined, postId, { page: 1, limit: 50 }),
      ]);
      setPost(data as PostApiItem);
      setPostLikes((data as PostApiItem).likesCount ?? 0);
      setPostLiked(Boolean((data as PostApiItem).isLiked));
      setPostSaved(Boolean((data as PostApiItem).isBookmarked));
      setComments((commentPage.data ?? []).map((comment) => mapComment(comment, user?.id)));
      setPostError(null);
      setCommentsError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load post';
      setPostError(message);
      setCommentsError(message);
    } finally {
      setIsLoadingPost(false);
      setIsLoadingComments(false);
    }
  }, [postId, token, user?.id]);

  useEffect(() => {
    void loadPost();
  }, [loadPost]);

  const displayUserId = (post?.userId ?? post?.user_id ?? 'user').slice(0, 6).toUpperCase();
  const displayUserName = post?.author?.name || (params.userName as string) || `Player ${displayUserId}`;
  const displayUserPosition = post?.author?.position || (params.userPosition as string) || 'Football Player';
  const displayUserAvatar =
    resolveBackendMediaUrl(post?.author?.profilePictureUrl) ??
    resolveBackendMediaUrl(post?.author?.profile_picture_url) ??
    resolveBackendMediaUrl(params.userAvatar) ??
    null;
  const displayUserLocation = (params.userLocation as string) || '';
  const parsedRating = Number(params.userRating ?? NaN);
  const displayUserRating = Number.isFinite(parsedRating) && parsedRating > 0 ? parsedRating : null;
  const parsedPost = useMemo(() => parsePostContent(post?.caption), [post?.caption]);
  const displayTitle = parsedPost.title || 'Untitled Post';
  const displayBody = parsedPost.body;
  const displayTimestamp = formatRelativeTime(post?.createdAt);
  const mediaItems = useMemo(
    () =>
      (post?.attachments ?? []).flatMap((item) => {
        const url = resolveBackendMediaUrl(item.url);
        const videoThumbnailUrl = resolveBackendMediaUrl(item.videoThumbnailUrl);
        if (!url) return [];
        return [{ ...item, url, videoThumbnailUrl }];
      }),
    [post?.attachments],
  );
  const hasMedia = mediaItems.length > 0;
  const commentTotal = post?.commentsCount ?? comments.length;
  const isOwnPost = Boolean(user?.id && post && (post.userId ?? post.user_id) === user.id);
  const postMusic = post?.music?.url ? post.music : null;
  const musicLabel = postMusic?.title?.trim() || 'Original audio';
  const musicArtist = postMusic?.artist?.trim();

  useEffect(() => {
    setMusicUrlInput(postMusic?.url ?? '');
    setMusicTitleInput(postMusic?.title ?? '');
    setMusicArtistInput(postMusic?.artist ?? '');
    setIsMusicEditorOpen(false);
  }, [post?.id, postMusic?.artist, postMusic?.title, postMusic?.url]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPost();
    setRefreshing(false);
  }, [loadPost]);

  const handleMediaScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const width = event.nativeEvent.layoutMeasurement.width;
    if (!width) return;
    const nextIndex = Math.round(offsetX / width);
    setMediaIndex(nextIndex);
  };

  const handlePostLike = async () => {
    if (!post || isLikePending) return;
    if (!token) {
      toast.info('Sign in to like posts.');
      router.push('/(auth)/login');
      return;
    }

    const nextLiked = !postLiked;
    const previousLiked = postLiked;
    const previousLikes = postLikes;
    const optimisticLikes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));

    setIsLikePending(true);
    setPostLiked(nextLiked);
    setPostLikes(optimisticLikes);

    try {
      const result = nextLiked ? await api.posts.like(token, post.id) : await api.posts.unlike(token, post.id);
      setPostLiked(result.liked);
      setPostLikes(result.likesCount);
      setPost((prev) => (prev ? { ...prev, likesCount: result.likesCount, isLiked: result.liked } : prev));
    } catch (err) {
      setPostLiked(previousLiked);
      setPostLikes(previousLikes);
      toast.error(err instanceof Error ? err.message : 'Unable to update like');
    } finally {
      setIsLikePending(false);
    }
  };

  const handleBookmark = async () => {
    if (!post || isBookmarkPending) return;
    if (!token) {
      toast.info('Sign in to save posts.');
      router.push('/(auth)/login');
      return;
    }

    const nextSaved = !postSaved;
    const previousSaved = postSaved;

    setIsBookmarkPending(true);
    setPostSaved(nextSaved);

    try {
      const result = nextSaved ? await api.posts.bookmark(token, post.id) : await api.posts.unbookmark(token, post.id);
      setPostSaved(result.bookmarked);
      setPost((prev) => (prev ? { ...prev, isBookmarked: result.bookmarked } : prev));
    } catch (err) {
      setPostSaved(previousSaved);
      toast.error(err instanceof Error ? err.message : 'Unable to update bookmark');
    } finally {
      setIsBookmarkPending(false);
    }
  };

  const handleShare = async () => {
    if (!post || isSharePending) return;
    if (!token) {
      toast.info('Sign in to share posts.');
      router.push('/(auth)/login');
      return;
    }

    setIsSharePending(true);
    try {
      const result = await api.posts.share(token, post.id);
      setPost((prev) => (prev ? { ...prev, sharesCount: result.sharesCount } : prev));
      toast.success('Share recorded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to share post');
    } finally {
      setIsSharePending(false);
    }
  };

  const saveMusic = async (remove = false) => {
    if (!post || !token || isSavingMusic) return;

    const trimmedUrl = musicUrlInput.trim();
    if (!remove && trimmedUrl && !/\.(mp3|m4a|aac|wav|ogg|oga|flac|webm)(\?|#|$)/i.test(trimmedUrl)) {
      toast.error('Music URL must point to a supported audio file.');
      return;
    }

    setIsSavingMusic(true);
    try {
      const updated = await api.posts.update(token, post.id, {
        musicUrl: remove ? null : trimmedUrl || null,
        musicTitle: remove ? null : musicTitleInput.trim() || null,
        musicArtist: remove ? null : musicArtistInput.trim() || null,
      });
      setPost(updated as PostApiItem);
      setIsMusicEditorOpen(false);
      toast.success(remove ? 'Music removed.' : 'Music updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update music');
    } finally {
      setIsSavingMusic(false);
    }
  };

  const submitReport = async () => {
    if (!post || isReportPending) return;
    if (!token) {
      toast.info('Sign in to report posts.');
      router.push('/(auth)/login');
      return;
    }

    setIsReportPending(true);
    try {
      await api.posts.report(token, {
        postId: post.id,
        title: 'Reported post',
        description: `Reported from post detail for post ${post.id}`,
      });
      toast.success('Report submitted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to report post');
    } finally {
      setIsReportPending(false);
    }
  };

  const handleReport = () => {
    Alert.alert('Report post', 'Submit this post for review?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Report', style: 'destructive', onPress: () => void submitReport() },
    ]);
  };

  const handleAddComment = async () => {
    const content = commentText.trim();
    if (!content || !post || isSubmittingComment) return;
    if (!token) {
      toast.info('Sign in to comment.');
      router.push('/(auth)/login');
      return;
    }

    setIsSubmittingComment(true);
    try {
      const created = await api.posts.createComment(token, post.id, { content });
      setComments((prev) => [mapComment(created, user?.id), ...prev]);
      setPost((prev) =>
        prev
          ? {
              ...prev,
              commentsCount: (prev.commentsCount ?? 0) + 1,
            }
          : prev,
      );
      setCommentText('');
      setCommentsError(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  if (isLoadingPost) {
    return (
      <View style={[styles.centered, { backgroundColor }]}>
        <ActivityIndicator size="large" color={textColor} />
      </View>
    );
  }

  if (postError || !post) {
    return (
      <View style={[styles.centered, { backgroundColor }]}>
        <Text style={[styles.errorTitle, { color: textColor }]}>Unable to load post</Text>
        <Text style={[styles.errorText, { color: textSecondary }]}>{postError ?? 'Post not found'}</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Post Header - navigate to profile */}
        <TouchableOpacity
          style={[styles.header, { backgroundColor: card, borderBottomColor: border }]}
          onPress={() => router.push(`/profile/${post.userId ?? post.user_id ?? post.id}`)}
          activeOpacity={0.7}
        >
          <View style={[styles.avatar, { backgroundColor: muted }]}>
            {displayUserAvatar ? (
              <Image source={{ uri: displayUserAvatar }} contentFit="cover" style={styles.avatarImage} cachePolicy="memory-disk" />
            ) : (
              <View style={[styles.avatarPlaceholder, { backgroundColor: border }]} />
            )}
          </View>
          <View style={styles.headerInfo}>
            <Text style={[styles.userName, { color: textColor }]}>{displayUserName}</Text>
            <Text style={[styles.userPosition, { color: textSecondary }]}>
              {displayUserPosition} | {displayTimestamp}
            </Text>
            {displayUserRating || displayUserLocation ? (
              <View style={styles.headerMetaRow}>
                {displayUserRating ? (
                  <View style={styles.headerMetaItem}>
                    <Ionicons name="star" size={12} color="#f59e0b" />
                    <Text style={[styles.headerMetaText, { color: textSecondary }]}> {displayUserRating}</Text>
                  </View>
                ) : null}

                {displayUserLocation ? (
                  <View style={styles.headerMetaItem}>
                    <Ionicons name="location-outline" size={12} color={textSecondary} />
                    <Text style={[styles.headerMetaText, { color: textSecondary }]} numberOfLines={1}>
                      {displayUserLocation}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </TouchableOpacity>

        {hasMedia ? (
          <View style={styles.titleAboveMedia}>
            <Text style={[styles.postTitle, { color: textColor }]}>{displayTitle}</Text>
          </View>
        ) : null}

        {/* Post Media */}
        {hasMedia ? (
          <View style={[styles.mediaContainer, { backgroundColor: muted }]}>
            <>
              <FlatList
                data={mediaItems}
                horizontal
                pagingEnabled
                keyExtractor={(item) => item.id}
                onMomentumScrollEnd={handleMediaScroll}
                renderItem={({ item }) => {
                  return (
                    <AttachmentSlide item={item} width={screenWidth} border={border} textSecondary={textSecondary} />
                  );
                }}
                showsHorizontalScrollIndicator={false}
              />

              {mediaItems.length > 1 ? (
                <>
                  <View style={styles.mediaCounter}>
                    <Text style={styles.mediaCounterText}>
                      {Math.min(mediaIndex + 1, mediaItems.length)}/{mediaItems.length}
                    </Text>
                  </View>
                  <View style={styles.dotsRow}>
                    {mediaItems.map((item, index) => (
                      <View key={item.id} style={[styles.dot, index === mediaIndex ? styles.dotActive : null]} />
                    ))}
                  </View>
                </>
              ) : null}
            </>
          </View>
        ) : null}

        {hasMedia ? (
          <View style={styles.statsStrip}>
            <View style={styles.statBadgeInline}>
              <Text style={[styles.statValueInline, { color: textColor }]}>{mediaItems.length}</Text>
              <Text style={[styles.statLabelInline, { color: textSecondary }]}>Attachments</Text>
            </View>
            <View style={styles.statBadgeInline}>
              <Text style={[styles.statValueInline, { color: textColor }]}>{post.viewsCount ?? 0}</Text>
              <Text style={[styles.statLabelInline, { color: textSecondary }]}>Views</Text>
            </View>
            <View style={styles.statBadgeInline}>
              <Text style={[styles.statValueInline, { color: textColor }]}>{post.sharesCount ?? 0}</Text>
              <Text style={[styles.statLabelInline, { color: textSecondary }]}>Shares</Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.captionContainer, hasMedia ? styles.captionContainerWithMedia : null]}>
          {!hasMedia ? <Text style={[styles.postTitle, { color: textColor }]}>{displayTitle}</Text> : null}
          {displayBody ? <Text style={[styles.captionText, { color: textColor }]}>{displayBody}</Text> : null}
          {!hasMedia ? (
            <View style={styles.textPostMetaRow}>
              <Text style={[styles.textPostMetaText, { color: textSecondary }]}>{post.viewsCount ?? 0} views</Text>
              <Text style={[styles.textPostMetaText, { color: textSecondary }]}>{post.sharesCount ?? 0} shares</Text>
            </View>
          ) : null}
        </View>

        {(postMusic || isOwnPost) ? (
          <View style={[styles.musicCard, { backgroundColor: card, borderColor: border }]}>
            <View style={styles.musicRow}>
              <View style={[styles.musicIcon, { backgroundColor: `${brand}18` }]}>
                <Ionicons name="musical-notes" size={16} color={brand} />
              </View>
              <View style={styles.musicTextWrap}>
                <Text style={[styles.musicTitle, { color: textColor }]} numberOfLines={1}>
                  {postMusic ? (musicArtist ? `${musicLabel} - ${musicArtist}` : musicLabel) : 'No music selected'}
                </Text>
                {postMusic ? (
                  <Text style={[styles.musicUrl, { color: textSecondary }]} numberOfLines={1}>
                    {postMusic.url}
                  </Text>
                ) : null}
              </View>
              {isOwnPost ? (
                <TouchableOpacity style={styles.musicEditButton} onPress={() => setIsMusicEditorOpen((open) => !open)}>
                  <Text style={[styles.musicEditText, { color: brand }]}>{isMusicEditorOpen ? 'Close' : 'Edit'}</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {isOwnPost && isMusicEditorOpen ? (
              <View style={styles.musicEditor}>
                <TextInput
                  style={[styles.musicInput, { color: textColor, borderColor: border }]}
                  placeholder="Audio file URL"
                  placeholderTextColor={textSecondary}
                  value={musicUrlInput}
                  onChangeText={setMusicUrlInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={styles.musicEditorMetaRow}>
                  <TextInput
                    style={[styles.musicInput, styles.musicMetaInput, { color: textColor, borderColor: border }]}
                    placeholder="Track title"
                    placeholderTextColor={textSecondary}
                    value={musicTitleInput}
                    onChangeText={setMusicTitleInput}
                    maxLength={160}
                  />
                  <TextInput
                    style={[styles.musicInput, styles.musicMetaInput, { color: textColor, borderColor: border }]}
                    placeholder="Artist"
                    placeholderTextColor={textSecondary}
                    value={musicArtistInput}
                    onChangeText={setMusicArtistInput}
                    maxLength={160}
                  />
                </View>
                <View style={styles.musicEditorActions}>
                  {postMusic ? (
                    <TouchableOpacity
                      style={[styles.musicSecondaryButton, { borderColor }]}
                      onPress={() => void saveMusic(true)}
                      disabled={isSavingMusic}
                    >
                      <Text style={[styles.musicSecondaryText, { color: destructive }]}>Remove</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    style={[styles.musicPrimaryButton, { backgroundColor: brand }]}
                    onPress={() => void saveMusic(false)}
                    disabled={isSavingMusic}
                  >
                    <Text style={styles.musicPrimaryText}>{isSavingMusic ? 'Saving...' : 'Save'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Post Actions */}
        <View style={[styles.actions, { borderBottomColor: border }]}>
          <View style={styles.actionGroup}>
            <TouchableOpacity onPress={handlePostLike} style={styles.actionButton} disabled={isLikePending}>
              <Ionicons
                name={postLiked ? 'heart' : 'heart-outline'}
                size={24}
                color={postLiked ? destructive : textColor}
              />
              <Text style={[styles.actionCount, { color: postLiked ? destructive : textColor }]}>{postLikes}</Text>
            </TouchableOpacity>
            <View style={styles.actionButton}>
              <Ionicons name="chatbubble-outline" size={24} color={textColor} />
              <Text style={[styles.actionCount, { color: textColor }]}>{commentTotal}</Text>
            </View>
            <TouchableOpacity style={styles.actionButton} onPress={handleShare} disabled={isSharePending}>
              <Ionicons name="share-outline" size={24} color={textColor} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={handleReport} disabled={isReportPending}>
              <Ionicons name="flag-outline" size={22} color={textColor} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={handleBookmark} disabled={isBookmarkPending}>
            <Ionicons
              name={postSaved ? 'bookmark' : 'bookmark-outline'}
              size={24}
              color={postSaved ? '#f59e0b' : textColor}
            />
          </TouchableOpacity>
        </View>

        {/* Comments Section */}
        <View style={styles.commentsSection}>
          <Text style={[styles.commentsTitle, { color: textColor }]}>Comments ({commentTotal})</Text>

          {isLoadingComments ? (
            <View style={styles.commentsStatus}>
              <ActivityIndicator size="small" color={textColor} />
            </View>
          ) : commentsError ? (
            <Text style={[styles.commentsStatusText, { color: textSecondary }]}>{commentsError}</Text>
          ) : comments.length === 0 ? (
            <Text style={[styles.commentsStatusText, { color: textSecondary }]}>No comments yet</Text>
          ) : (
            comments.map((comment) => (
              <View key={comment.id} style={[styles.commentItem, { borderBottomColor: border }]}>
                <View style={[styles.commentAvatar, { backgroundColor: brand }]}>
                  {comment.userAvatar ? (
                    <Image source={{ uri: comment.userAvatar }} style={styles.commentAvatarImage} contentFit="cover" />
                  ) : (
                    <Text style={styles.commentAvatarText}>{comment.userName.charAt(0)}</Text>
                  )}
                </View>
                <View style={styles.commentContent}>
                  <View style={styles.commentHeader}>
                    <Text style={[styles.commentUserName, { color: textColor }]}>{comment.userName}</Text>
                    <Text style={[styles.commentTimestamp, { color: textSecondary }]}>{comment.timestamp}</Text>
                  </View>
                  <Text style={[styles.commentText, { color: textColor }]}>{comment.content}</Text>
                  <View style={styles.commentActions}>
                    <View style={styles.commentLikeButton}>
                      <Ionicons name="heart-outline" size={16} color={textSecondary} />
                      <Text style={[styles.commentLikeCount, { color: textSecondary }]}>{comment.likes}</Text>
                    </View>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Comment Input */}
      <View style={[styles.commentInputContainer, { backgroundColor: card, borderTopColor: border }]}>
        <View style={[styles.currentUserAvatar, { backgroundColor: brand }]}>
          <Text style={styles.currentUserAvatarText}>{(user?.name ?? 'You').charAt(0).toUpperCase()}</Text>
        </View>
        <TextInput
          style={[styles.commentInput, { backgroundColor: muted, color: textColor }]}
          placeholder="Add a comment..."
          placeholderTextColor={textSecondary}
          value={commentText}
          onChangeText={setCommentText}
          multiline
          maxLength={500}
        />
        <TouchableOpacity
          style={[styles.sendButton, { backgroundColor: commentText.trim() && !isSubmittingComment ? brand : muted }]}
          onPress={handleAddComment}
          disabled={!commentText.trim() || isSubmittingComment}
        >
          {isSubmittingComment ? (
            <ActivityIndicator size="small" color={textSecondary} />
          ) : (
            <Ionicons name="send" size={20} color={commentText.trim() ? 'white' : textSecondary} />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
  },
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    marginRight: 12,
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  headerInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  userPosition: {
    fontSize: 14,
  },
  headerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  headerMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerMetaText: {
    fontSize: 12,
  },
  mediaContainer: {
    width: '100%',
    aspectRatio: 4 / 5,
    position: 'relative',
    backgroundColor: '#000',
  },
  mediaPage: {
    width: '100%',
    height: '100%',
  },
  captionContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  captionContainerWithMedia: {
    paddingTop: 14,
  },
  titleAboveMedia: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  postTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    marginBottom: 6,
  },
  captionText: {
    fontSize: 14,
    lineHeight: 20,
  },
  textPostMetaRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 16,
  },
  textPostMetaText: {
    fontSize: 12,
    fontWeight: '500',
  },
  musicCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    gap: 10,
  },
  musicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  musicIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  musicTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  musicUrl: {
    marginTop: 2,
    fontSize: 11,
  },
  musicEditButton: {
    minHeight: 34,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  musicEditText: {
    fontSize: 13,
    fontWeight: '800',
  },
  musicEditor: {
    gap: 8,
  },
  musicInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
  },
  musicEditorMetaRow: {
    flexDirection: 'row',
    gap: 8,
  },
  musicMetaInput: {
    flex: 1,
  },
  musicEditorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  musicSecondaryButton: {
    minHeight: 38,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicSecondaryText: {
    fontSize: 13,
    fontWeight: '800',
  },
  musicPrimaryButton: {
    minHeight: 38,
    borderRadius: 8,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicPrimaryText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  media: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  noMediaOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  mediaTypeBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  mediaTypeBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  videoIndicatorBadge: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -44 }, { translateY: -18 }],
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  videoIndicatorText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  mediaCounter: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  mediaCounterText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  dotsRow: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  dotActive: {
    width: 14,
    borderRadius: 4,
    backgroundColor: '#fff',
  },
  noMediaText: {
    marginTop: 6,
    fontSize: 12,
  },
  noVideoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  noVideoText: {
    marginTop: 8,
    fontSize: 12,
  },
  statsStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  statBadgeInline: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statValueInline: {
    fontSize: 18,
    fontWeight: '700',
  },
  statLabelInline: {
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionCount: {
    fontSize: 14,
    fontWeight: '500',
  },
  commentsSection: {
    paddingTop: 16,
  },
  commentsTitle: {
    fontSize: 18,
    fontWeight: '600',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  commentsStatus: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  commentsStatusText: {
    paddingHorizontal: 16,
    paddingVertical: 24,
    textAlign: 'center',
    fontSize: 14,
  },
  commentItem: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  commentAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  commentAvatarImage: {
    width: '100%',
    height: '100%',
  },
  commentAvatarText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  commentContent: {
    flex: 1,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  commentUserName: {
    fontSize: 14,
    fontWeight: '600',
  },
  commentTimestamp: {
    fontSize: 12,
  },
  commentText: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  commentLikeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  commentLikeCount: {
    fontSize: 12,
  },
  replyButton: {
    fontSize: 12,
    fontWeight: '500',
  },
  commentInputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  currentUserAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentUserAvatarText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  commentInput: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    paddingTop: 8,
    fontSize: 14,
    maxHeight: 100,
    minHeight: 36,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
