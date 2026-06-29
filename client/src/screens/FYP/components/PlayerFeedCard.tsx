import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';

import { Bookmark, Heart, MapPin, MessageCircle, Share2, Star } from '@/components/FeedIcons';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { ConnectionUiState } from '@/types';
import { connectionLabel } from '@/lib/api/connections';

import { Button } from './Button';
import { Card } from './Card';

interface PlayerFeedCardProps {
  id?: string;
  profileId?: string;
  profileRole?: 'player' | 'scout' | 'admin' | string | null;
  profilePictureUrl?: string | null;
  title?: string;
  name: string;
  position: string;
  age: number | string;
  location: string;
  rating: number;
  bio: string;
  stats: {
    goals?: number;
    assists?: number;
    matches?: number;
  };
  videoUrl?: string;
  attachments?: {
    url: string;
    contentType?: 'image' | 'video';
    videoThumbnailUrl?: string;
  }[];
  music?: {
    url: string;
    title?: string | null;
    artist?: string | null;
  } | null;
  verified?: boolean;
  initialLikeCount?: number;
  initialCommentCount?: number;
  initialIsLiked?: boolean;
  initialIsSaved?: boolean;
  isActive?: boolean;
  currentUserId?: string | null;
  connectionState?: ConnectionUiState;
  connectionBusy?: boolean;
  onConnect?: (targetUserId: string, targetRole: 'player' | 'scout') => Promise<void> | void;
  onLike?: (postId: string, nextLiked: boolean) => Promise<{ liked: boolean; likesCount: number }>;
  onBookmark?: (postId: string, nextSaved: boolean) => Promise<{ bookmarked: boolean }>;
  onShare?: (postId: string) => Promise<{ sharesCount: number }>;
  presentation?: 'feed' | 'reels';
  reelHeight?: number;
  onReelsBack?: () => void;
  onReelGestureLockChange?: (locked: boolean) => void;
}

type MediaPlayerControls = {
  muted?: boolean;
  pause?: () => void;
  play?: () => void;
  status?: string;
};

function safelySetMuted(player: unknown, muted: boolean): boolean {
  try {
    (player as MediaPlayerControls).muted = muted;
    return true;
  } catch {
    return false;
  }
}

function safelyCallPlayer(player: unknown, method: 'pause' | 'play'): boolean {
  try {
    const mediaPlayer = player as MediaPlayerControls;
    const control = mediaPlayer[method];
    if (typeof control === 'function') {
      mediaPlayer[method]?.();
    }
    return true;
  } catch {
    return false;
  }
}

function FypVideoMedia({
  url,
  shouldPlay,
  muted = true,
  onError,
  nativeControls = false,
}: {
  url: string;
  shouldPlay: boolean;
  muted?: boolean;
  onError?: () => void;
  nativeControls?: boolean;
}) {
  const [playbackStatus, setPlaybackStatus] = useState('loading');
  const player = useVideoPlayer(url, (p) => {
    try {
      p.loop = true;
      p.muted = muted;
    } catch {
      // Player setup can race with native teardown during fast navigation.
    }
  });

  useEffect(() => {
    const status = (player as MediaPlayerControls).status;
    if (status) {
      setPlaybackStatus(status);
    }
  }, [player]);

  useEffect(() => {
    safelySetMuted(player, muted);
    if (shouldPlay) {
      safelyCallPlayer(player, 'play');
    } else {
      safelyCallPlayer(player, 'pause');
    }

  }, [muted, playbackStatus, player, shouldPlay]);

  useEffect(() => () => {
    safelyCallPlayer(player, 'pause');
  }, [player]);

  useEffect(() => {
    const subscription = (player as any)?.addListener?.('statusChange', (event: { status?: string }) => {
      if (event.status) {
        setPlaybackStatus(event.status);
      }
      if (event.status === 'error') {
        onError?.();
      }
    });

    return () => {
      subscription?.remove?.();
    };
  }, [onError, player]);

  const isLoading = playbackStatus === 'loading' || playbackStatus === 'idle';

  return (
    <View style={styles.media}>
      <VideoView player={player} style={styles.media} contentFit="cover" nativeControls={nativeControls} />
      {isLoading ? (
        <View pointerEvents="none" style={styles.videoLoadingOverlay}>
          <ActivityIndicator color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}

function FypMusicAudio({
  url,
  shouldPlay,
  muted,
}: {
  url: string;
  shouldPlay: boolean;
  muted: boolean;
}) {
  const player = useVideoPlayer(url, (p) => {
    try {
      p.loop = true;
      p.muted = muted;
    } catch {
      // Audio player setup can race with native teardown during fast navigation.
    }
  });

  useEffect(() => {
    safelySetMuted(player, muted);
    if (shouldPlay && !muted) {
      safelyCallPlayer(player, 'play');
    } else {
      safelyCallPlayer(player, 'pause');
    }

  }, [muted, player, shouldPlay]);

  useEffect(() => () => {
    safelyCallPlayer(player, 'pause');
  }, [player]);

  return null;
}

function ZoomableReelImage({
  source,
  onLoadError,
  onGestureLockChange,
}: {
  source: string;
  onLoadError: () => void;
  onGestureLockChange: (locked: boolean) => void;
}) {
  const [zoomEnabled, setZoomEnabled] = useState(false);

  const updateGestureLock = (touchCount: number) => {
    const nextLocked = touchCount > 1;
    setZoomEnabled(nextLocked);
    onGestureLockChange(nextLocked);
  };

  return (
    <View
      style={styles.zoomHost}
      onTouchStart={(event) => {
        updateGestureLock(event.nativeEvent.touches.length);
      }}
      onTouchMove={(event) => {
        updateGestureLock(event.nativeEvent.touches.length);
      }}
      onTouchEnd={(event) => {
        if (event.nativeEvent.touches.length === 0) {
          setZoomEnabled(false);
          onGestureLockChange(false);
        }
      }}
      onTouchCancel={() => {
        setZoomEnabled(false);
        onGestureLockChange(false);
      }}
    >
      <ScrollView
        style={styles.zoomScroll}
        contentContainerStyle={styles.zoomContent}
        maximumZoomScale={3}
        minimumZoomScale={1}
        centerContent
        scrollEnabled={zoomEnabled}
        pinchGestureEnabled
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        bouncesZoom
      >
        <Image
          source={{ uri: source }}
          style={styles.media}
          contentFit="cover"
          cachePolicy="memory-disk"
          onError={onLoadError}
        />
      </ScrollView>
    </View>
  );
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials = parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
  return initials || 'NP';
}

function MediaFallback({ textColor }: { textColor: string }) {
  return (
    <View style={styles.mediaFallback}>
      <Text style={[styles.mediaFallbackText, { color: textColor }]}>Media unavailable</Text>
    </View>
  );
}

function VideoPoster({
  videoUrl,
  thumbnailUrl,
  textColor,
  onImageError,
}: {
  videoUrl: string;
  thumbnailUrl?: string;
  textColor: string;
  onImageError: () => void;
}) {
  if (thumbnailUrl) {
    return (
      <Image
        source={{ uri: thumbnailUrl }}
        style={styles.media}
        contentFit="cover"
        cachePolicy="memory-disk"
        onError={onImageError}
      />
    );
  }

  return (
    <View style={styles.media}>
      <FypVideoMedia url={videoUrl} shouldPlay={false} muted nativeControls={false} onError={onImageError} />
      <View pointerEvents="none" style={styles.videoPosterOverlay}>
        <Ionicons name="play" size={38} color={textColor} />
      </View>
    </View>
  );
}

export function PlayerFeedCard({
  id = '1',
  profileId,
  profileRole,
  profilePictureUrl,
  title,
  name,
  position,
  age,
  location,
  rating,
  bio,
  stats,
  verified,
  videoUrl,
  attachments,
  music,
  initialLikeCount = 124,
  initialCommentCount = 32,
  initialIsLiked = false,
  initialIsSaved = false,
  isActive = false,
  currentUserId,
  connectionState = 'unavailable',
  connectionBusy = false,
  onConnect,
  onLike,
  onBookmark,
  onShare,
  presentation = 'feed',
  reelHeight,
  onReelsBack,
  onReelGestureLockChange,
}: PlayerFeedCardProps) {
  const router = useRouter();

  const [liked, setLiked] = useState(initialIsLiked);
  const [saved, setSaved] = useState(initialIsSaved);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [commentCount] = useState(initialCommentCount);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [failedMedia, setFailedMedia] = useState<Record<string, boolean>>({});
  const [pausedMedia, setPausedMedia] = useState<Record<string, boolean>>({});
  const [reelMenuOpen, setReelMenuOpen] = useState(false);
  const [reelMuted, setReelMuted] = useState(false);
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);
  const [reelGestureLocked, setReelGestureLocked] = useState(false);
  const reelGestureLockedRef = useRef(false);
  const reelMenuAnim = useRef(new Animated.Value(0)).current;
  const [likePending, setLikePending] = useState(false);
  const [bookmarkPending, setBookmarkPending] = useState(false);
  const [sharePending, setSharePending] = useState(false);

  const profileNavId = profileId?.trim() || undefined;
  const targetRole = profileRole === 'player' || profileRole === 'scout' ? profileRole : undefined;
  const isOwnProfile = !!currentUserId && !!profileNavId && currentUserId === profileNavId;
  const connectLabel = connectionBusy ? '...' : connectionLabel(connectionState);
  const canConnect = !connectionBusy && connectionState === 'none' && !!profileNavId && !!targetRole && !isOwnProfile;
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isReels = presentation === 'reels';
  const mediaWidth = isReels ? screenWidth : Math.max(280, screenWidth - 20);
  const resolvedReelHeight = reelHeight ?? Math.max(560, screenHeight - 144);
  const mediaItems = useMemo(
    () =>
      (attachments?.length
        ? attachments.filter((item) => typeof item.url === 'string' && item.url.trim().length > 0)
        : videoUrl
          ? [{ url: videoUrl, contentType: 'video' as const }]
          : []),
    [attachments, videoUrl],
  );
  const isMultiAttachment = mediaItems.length > 1;
  const ageText = typeof age === 'number' ? `${age} years` : age;
  const initials = getInitials(name);
  const showRating = Number(rating) > 0;
  const showLocation = location.trim().length > 0;
  const metaParts = [position, ageText].map((value) => String(value ?? '').trim()).filter(Boolean);
  const hasMusic = Boolean(music?.url);
  const reelAudioLabel = hasMusic ? music?.title?.trim() || 'Selected audio' : 'Original audio';
  const musicLabel = hasMusic ? reelAudioLabel : 'Original audio';
  const musicArtist = music?.artist?.trim();
  const currentMedia = mediaItems[mediaIndex];
  const currentMediaKey = currentMedia ? `${mediaIndex}-${currentMedia.videoThumbnailUrl ?? currentMedia.url}` : '';
  const isCurrentMediaPaused = currentMediaKey ? Boolean(pausedMedia[currentMediaKey]) : false;

  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const destructive = useThemeColor({}, 'destructive');
  const success = useThemeColor({}, 'success');

  useEffect(() => {
    setLiked(initialIsLiked);
    setSaved(initialIsSaved);
    setLikeCount(initialLikeCount);
    setMediaIndex(0);
    setAvatarFailed(false);
    setFailedMedia({});
    setPausedMedia({});
    setReelMenuOpen(false);
    setReelGestureLocked(false);
    reelGestureLockedRef.current = false;
    onReelGestureLockChange?.(false);
  }, [id, initialIsLiked, initialIsSaved, initialLikeCount, onReelGestureLockChange]);

  useEffect(() => {
    if (mediaIndex >= mediaItems.length) {
      setMediaIndex(0);
    }
  }, [mediaIndex, mediaItems.length]);

  useEffect(() => {
    if (!reelMenuOpen) {
      reelMenuAnim.setValue(0);
      return;
    }

    Animated.spring(reelMenuAnim, {
      toValue: 1,
      damping: 13,
      stiffness: 220,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [reelMenuAnim, reelMenuOpen]);

  const handleConnect = () => {
    if (!profileNavId || !targetRole || !canConnect) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void onConnect?.(profileNavId, targetRole);
  };

  const handleProfilePress = () => {
    if (!profileNavId) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (profileRole === 'scout') {
      router.push(`/scout/${profileNavId}`);
      return;
    }
    router.push(`/profile/${profileNavId}`);
  };

  const handlePostPress = () => {
    router.push({
      pathname: '/post/[id]',
      params: {
        id,
        userName: name,
        userPosition: position,
        userLocation: location,
        userRating: String(rating),
        userAvatar: profilePictureUrl ?? '',
      },
    });
  };

  const handleLike = async () => {
    if (likePending) return;

    const nextLiked = !liked;
    const previousLiked = liked;
    const previousCount = likeCount;

    setLikePending(true);
    setLiked(nextLiked);
    setLikeCount(Math.max(0, previousCount + (nextLiked ? 1 : -1)));

    try {
      const result = onLike ? await onLike(id, nextLiked) : undefined;
      if (result) {
        setLiked(result.liked);
        setLikeCount(result.likesCount);
      }
    } catch {
      setLiked(previousLiked);
      setLikeCount(previousCount);
    } finally {
      setLikePending(false);
    }
  };

  const handleComment = () => {
    if (!currentUserId) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      router.push('/(auth)/login');
      return;
    }

    router.push({
      pathname: '/post/[id]',
      params: {
        id,
        userName: name,
        userPosition: position,
        userLocation: location,
        userRating: String(rating),
        userAvatar: profilePictureUrl ?? '',
        focusComment: 'true',
      },
    });
  };

  const handleMediaScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    if (!layoutMeasurement.width) return;
    setMediaIndex(Math.round(contentOffset.x / layoutMeasurement.width));
  };

  const handleBookmark = async () => {
    if (bookmarkPending) return;

    const nextSaved = !saved;
    const previousSaved = saved;

    setBookmarkPending(true);
    setSaved(nextSaved);

    try {
      const result = onBookmark ? await onBookmark(id, nextSaved) : undefined;
      if (result) {
        setSaved(result.bookmarked);
      }
    } catch {
      setSaved(previousSaved);
    } finally {
      setBookmarkPending(false);
    }
  };

  const handleShare = async () => {
    if (sharePending) return;

    setSharePending(true);
    try {
      await onShare?.(id);
    } finally {
      setSharePending(false);
    }
  };

  const toggleVideoPaused = (mediaKey: string) => {
    setPausedMedia((prev) => {
      const next = { ...prev };
      if (next[mediaKey]) {
        delete next[mediaKey];
      } else {
        next[mediaKey] = true;
      }
      return next;
    });
  };

  const setReelGestureLock = (locked: boolean) => {
    reelGestureLockedRef.current = locked;
    setReelGestureLocked(locked);
    onReelGestureLockChange?.(locked);
    if (locked) {
      setTouchStart(null);
    }
  };

  const handleReelTouchStart = (x: number, y: number, touchCount: number) => {
    if (touchCount > 1 || reelGestureLockedRef.current) {
      setReelGestureLock(true);
      return;
    }

    setTouchStart({ x, y });
  };

  const handleReelTouchMove = (touchCount: number) => {
    if (touchCount > 1) {
      setReelGestureLock(true);
    }
  };

  const handleReelTouchEnd = (x: number, y: number, touchCount: number) => {
    if (reelGestureLockedRef.current) {
      setTouchStart(null);
      if (touchCount === 0) {
        setReelGestureLock(false);
      }
      return;
    }

    if (!touchStart) return;

    const dx = x - touchStart.x;
    const dy = y - touchStart.y;
    setTouchStart(null);

    if (Math.abs(dx) < 92 || Math.abs(dx) < Math.abs(dy) * 1.2) return;

    const lastIndex = Math.max(0, mediaItems.length - 1);

    if (lastIndex === 0) {
      if (dx > 0) {
        onReelsBack?.();
        return;
      }

      if (dx < 0) {
        handleProfilePress();
      }

      return;
    }

    if (mediaIndex === 0 && dx > 0) {
      onReelsBack?.();
      return;
    }

    if (mediaIndex === lastIndex && dx < 0) {
      handleProfilePress();
    }
  };

  if (isReels) {
    return (
      <Card style={[styles.reelCard, { height: resolvedReelHeight }]}>
        <View
          style={styles.reelMediaLayer}
          onTouchStart={(event) =>
            handleReelTouchStart(event.nativeEvent.pageX, event.nativeEvent.pageY, event.nativeEvent.touches.length)
          }
          onTouchMove={(event) => handleReelTouchMove(event.nativeEvent.touches.length)}
          onTouchEnd={(event) =>
            handleReelTouchEnd(event.nativeEvent.pageX, event.nativeEvent.pageY, event.nativeEvent.touches.length)
          }
          onTouchCancel={() => setReelGestureLock(false)}
        >
          {mediaItems.length > 0 ? (
            <FlatList
              data={mediaItems}
              horizontal
              pagingEnabled
              keyExtractor={(_, index) => `${id}-reel-media-${index}`}
              scrollEnabled={!reelGestureLocked}
              renderItem={({ item, index }) => {
                const source = item.videoThumbnailUrl ?? item.url;
                const isVideo = item.contentType === 'video';
                const mediaKey = `${index}-${source}`;
                const isPaused = Boolean(pausedMedia[mediaKey]);
                const shouldMountVideo = isVideo && isActive && mediaIndex === index;
                const shouldPlayVideo = shouldMountVideo && !isPaused;

                return (
                  <View style={{ width: mediaWidth, height: '100%' }}>
                    {failedMedia[mediaKey] ? (
                      <MediaFallback textColor="#ffffff" />
                    ) : isVideo ? (
                      <TouchableOpacity
                        style={styles.reelVideoPressable}
                        activeOpacity={1}
                        onPress={() => {
                          if (shouldMountVideo) {
                            toggleVideoPaused(mediaKey);
                          }
                        }}
                      >
                        {shouldMountVideo ? (
                          <FypVideoMedia
                            url={item.url}
                            shouldPlay={shouldPlayVideo}
                            muted={hasMusic ? true : reelMuted}
                            onError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                          />
                        ) : (
                          <VideoPoster
                            thumbnailUrl={item.videoThumbnailUrl}
                            textColor="#ffffff"
                            onImageError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                          />
                        )}
                        {isPaused || !shouldMountVideo ? (
                          <View style={styles.reelPlayOverlay}>
                            <Ionicons name="play" size={44} color="#ffffff" />
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    ) : (
                      <ZoomableReelImage
                        source={source}
                        onGestureLockChange={setReelGestureLock}
                        onLoadError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                      />
                    )}
                  </View>
                );
              }}
              onMomentumScrollEnd={handleMediaScroll}
              showsHorizontalScrollIndicator={false}
            />
          ) : (
            <View style={styles.reelTextOnly}>
              {title ? (
                <Text style={styles.reelTextOnlyTitle} numberOfLines={4}>
                  {title}
                </Text>
              ) : null}
              <Text style={styles.reelTextOnlyBody} numberOfLines={8}>
                {bio || 'No caption provided.'}
              </Text>
            </View>
          )}
        </View>

        <View pointerEvents="none" style={styles.reelShade} />

        {mediaItems.length > 1 ? (
          <>
            <View style={styles.reelMediaCounter}>
              <Text style={styles.mediaCounterText}>
                {Math.min(mediaIndex + 1, mediaItems.length)}/{mediaItems.length}
              </Text>
            </View>
            <View style={styles.reelDotsRow}>
              {mediaItems.map((_, index) => (
                <View key={`${id}-reel-dot-${index}`} style={[styles.dot, index === mediaIndex ? styles.dotActive : null]} />
              ))}
            </View>
          </>
        ) : null}

        {hasMusic ? <FypMusicAudio url={music!.url} shouldPlay={isActive && !isCurrentMediaPaused} muted={reelMuted} /> : null}

        {mediaItems.some((item) => item.contentType === 'video') || hasMusic ? (
          <TouchableOpacity
            style={styles.reelSoundButton}
            activeOpacity={0.8}
            onPress={() => setReelMuted((mutedValue) => !mutedValue)}
          >
            <Ionicons name={reelMuted ? 'volume-mute' : 'volume-high'} size={18} color="#ffffff" />
          </TouchableOpacity>
        ) : null}

        <View style={styles.reelActionRail}>
          <TouchableOpacity style={styles.reelAvatarButton} onPress={handleProfilePress} activeOpacity={0.8}>
            {profilePictureUrl && !avatarFailed ? (
              <Image
                source={{ uri: profilePictureUrl }}
                style={styles.reelAvatarImage}
                contentFit="cover"
                cachePolicy="memory-disk"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <View style={[styles.reelAvatarImage, styles.avatarFallback]}>
                <Text style={styles.reelAvatarInitials}>{initials}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={handleLike} style={styles.reelActionButton} disabled={likePending}>
            <Heart size={30} color={liked ? destructive : '#ffffff'} fill={liked ? destructive : 'rgba(255,255,255,0.12)'} />
            <Text style={styles.reelActionText}>{likeCount}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.reelActionButton} onPress={handleComment}>
            <MessageCircle size={30} color="#ffffff" />
            <Text style={styles.reelActionText}>{commentCount}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.reelActionButton} onPress={handleShare} disabled={sharePending}>
            <Share2 size={29} color="#ffffff" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.reelActionButton} onPress={handleBookmark} disabled={bookmarkPending}>
            <Bookmark size={29} color={saved ? '#f59e0b' : '#ffffff'} fill={saved ? '#f59e0b' : 'rgba(255,255,255,0.12)'} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.reelActionButton} onPress={() => setReelMenuOpen((open) => !open)}>
            <Ionicons name="ellipsis-horizontal" size={30} color="#ffffff" />
          </TouchableOpacity>
        </View>

        {reelMenuOpen ? (
          <Animated.View
            style={[
              styles.reelOverflowMenu,
              {
                opacity: reelMenuAnim,
                transform: [
                  {
                    translateY: reelMenuAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-8, 0],
                    }),
                  },
                  {
                    scale: reelMenuAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.94, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.reelOverflowCaret} />
            <TouchableOpacity
              style={styles.reelOverflowItem}
              onPress={() => {
                setReelMenuOpen(false);
                handlePostPress();
              }}
            >
              <Ionicons name="document-text-outline" size={18} color="#111827" />
              <Text style={styles.reelOverflowText}>View original post</Text>
            </TouchableOpacity>
          </Animated.View>
        ) : null}

        <View style={styles.reelBottomInfo}>
          <TouchableOpacity style={styles.reelNameRow} onPress={handleProfilePress} activeOpacity={0.85}>
            <Text style={styles.reelName} numberOfLines={1}>
              {name}
            </Text>
            {verified ? (
              <View style={[styles.verifiedBadge, { backgroundColor: brand }]}>
                <Text style={styles.verifiedIcon}>{'\u2713'}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <Text style={styles.reelMeta} numberOfLines={1}>
            {[position, ageText].filter(Boolean).join(' | ')}
          </Text>

          {title ? (
            <Text style={styles.reelTitle} numberOfLines={2}>
              {title}
            </Text>
          ) : null}

          {bio ? (
            <Text style={styles.reelBio} numberOfLines={3}>
              {bio}
            </Text>
          ) : null}

          <View style={styles.reelMusicRow}>
            <View style={styles.reelMusicIcon}>
              <Ionicons name="musical-notes" size={12} color="#ffffff" />
            </View>
            <Text style={styles.reelMusicText} numberOfLines={1}>
              {musicArtist ? `${reelAudioLabel} - ${musicArtist}` : reelAudioLabel}
            </Text>
          </View>

          {!isOwnProfile && connectLabel !== 'Unavailable' ? (
            <TouchableOpacity
              style={[styles.reelConnectButton, !canConnect ? styles.reelConnectButtonDisabled : null]}
              onPress={handleConnect}
              disabled={!canConnect}
              activeOpacity={0.85}
            >
              <Text style={styles.reelConnectText}>{connectLabel}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      {/* HEADER - avatar & name navigate to profile, Connect is separate */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerProfile} onPress={handleProfilePress} activeOpacity={0.7}>
          <View style={[styles.avatarContainer, { backgroundColor: muted }]}>
            {profilePictureUrl && !avatarFailed ? (
              <Image
                source={{ uri: profilePictureUrl }}
                style={styles.avatar}
                contentFit="cover"
                cachePolicy="memory-disk"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: border }]}>
                <Text style={[styles.avatarInitials, { color: textSecondary }]}>{initials}</Text>
              </View>
            )}
          </View>
          <View style={styles.playerInfo}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: textColor }]}>{name}</Text>
              {verified && (
                <View style={[styles.verifiedBadge, { backgroundColor: brand }]}>
                  <Text style={styles.verifiedIcon}>{'\u2713'}</Text>
                </View>
              )}
            </View>
            {metaParts.length > 0 ? (
              <View style={styles.metaRow}>
                <Text style={[styles.metaText, { color: textSecondary }]} numberOfLines={1}>
                  {metaParts.join(' | ')}
                </Text>
              </View>
            ) : null}
            {showRating || showLocation ? (
              <View style={styles.headerStatsRow}>
                {showRating ? (
                  <View style={styles.ratingRow}>
                    <Star size={12} fill="#f59e0b" color="#f59e0b" />
                    <Text style={[styles.rating, { color: textSecondary }]}>{rating}</Text>
                  </View>
                ) : null}

                {showLocation ? (
                  <View style={styles.locationRow}>
                    <MapPin size={12} color={textSecondary} />
                    <Text style={[styles.locationText, { color: textSecondary }]} numberOfLines={1}>
                      {location}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </TouchableOpacity>
        {!isOwnProfile ? (
          <Button
            variant={connectionState === 'connected' ? 'default' : 'outline'}
            size="default"
            onPress={handleConnect}
            disabled={!canConnect}
            style={[
              styles.connectButton,
              connectionState === 'connected'
                ? { backgroundColor: success, borderWidth: 0 }
                : connectionState === 'unavailable' || connectionState === 'pending' || connectionState === 'requested'
                  ? { backgroundColor: muted, borderColor: border, borderWidth: 1 }
                  : { backgroundColor: 'transparent', borderColor: border, borderWidth: 1 },
            ]}
          >
            <Text
              style={[
                styles.connectButtonText,
                { color: connectionState === 'connected' ? 'white' : textColor },
                (connectionState === 'unavailable' || connectionState === 'pending' || connectionState === 'requested') && {
                  color: textSecondary,
                },
              ]}
              numberOfLines={1}
            >
              {connectLabel}
            </Text>
          </Button>
        ) : null}
      </View>

      {mediaItems.length > 0 && title ? (
        <TouchableOpacity style={styles.titleAboveMedia} onPress={handlePostPress} activeOpacity={0.9}>
          <Text style={[styles.postTitle, { color: textColor }]} numberOfLines={2}>
            {title}
          </Text>
        </TouchableOpacity>
      ) : null}

      {/* MEDIA */}
      {mediaItems.length > 0 ? (
        isMultiAttachment ? (
          <View style={[styles.mediaContainer, { backgroundColor: muted }]}>
            <FlatList
              data={mediaItems}
              horizontal
              pagingEnabled
              keyExtractor={(_, index) => `${id}-media-${index}`}
              renderItem={({ item, index }) => {
                const source = item.videoThumbnailUrl ?? item.url;
                const isVideo = item.contentType === 'video';
                const mediaKey = `${index}-${source}`;
                const shouldLoadVideo = isVideo && isActive && mediaIndex === index;

                return (
                  <View style={{ width: mediaWidth, height: '100%' }}>
                    {failedMedia[mediaKey] ? (
                      <MediaFallback textColor={textSecondary} />
                    ) : isVideo ? (
                      shouldLoadVideo ? (
                        <FypVideoMedia
                          url={item.url}
                          shouldPlay
                          nativeControls
                          onError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                        />
                      ) : (
                        <VideoPoster
                          videoUrl={item.url}
                          thumbnailUrl={item.videoThumbnailUrl}
                          textColor={textSecondary}
                          onImageError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                        />
                      )
                    ) : (
                      <Image
                        source={{ uri: source }}
                        style={styles.media}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        onError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                      />
                    )}
                  </View>
                );
              }}
              onMomentumScrollEnd={handleMediaScroll}
              showsHorizontalScrollIndicator={false}
            />

            <View style={styles.mediaCounter}>
              <Text style={styles.mediaCounterText}>
                {Math.min(mediaIndex + 1, mediaItems.length)}/{mediaItems.length}
              </Text>
            </View>
            <View style={styles.dotsRow}>
              {mediaItems.map((_, index) => (
                <View key={`${id}-dot-${index}`} style={[styles.dot, index === mediaIndex ? styles.dotActive : null]} />
              ))}
            </View>
          </View>
        ) : (
          <View style={[styles.mediaContainer, { backgroundColor: muted }]}>
            <FlatList
              data={mediaItems}
              horizontal
              pagingEnabled
              keyExtractor={(_, index) => `${id}-media-${index}`}
              renderItem={({ item, index }) => {
                const source = item.videoThumbnailUrl ?? item.url;
                const isVideo = item.contentType === 'video';
                const mediaKey = `${index}-${source}`;
                const shouldLoadVideo = isVideo && isActive && mediaIndex === index;

                return (
                  <View style={{ width: mediaWidth, height: '100%' }}>
                    {failedMedia[mediaKey] ? (
                      <MediaFallback textColor={textSecondary} />
                    ) : isVideo ? (
                      shouldLoadVideo ? (
                        <FypVideoMedia
                          url={item.url}
                          shouldPlay
                          nativeControls
                          onError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                        />
                      ) : (
                        <VideoPoster
                          videoUrl={item.url}
                          thumbnailUrl={item.videoThumbnailUrl}
                          textColor={textSecondary}
                          onImageError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                        />
                      )
                    ) : (
                      <Image
                        source={{ uri: source }}
                        style={styles.media}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        onError={() => setFailedMedia((prev) => ({ ...prev, [mediaKey]: true }))}
                      />
                    )}
                  </View>
                );
              }}
              onMomentumScrollEnd={handleMediaScroll}
              showsHorizontalScrollIndicator={false}
            />
          </View>
        )
      ) : null}

      {/* INFO */}
      <TouchableOpacity
        style={[styles.infoSection, mediaItems.length > 0 ? styles.infoSectionWithMedia : null]}
        onPress={handlePostPress}
        activeOpacity={0.9}
      >
        {mediaItems.length === 0 && title ? (
          <Text style={[styles.postTitle, { color: textColor }]} numberOfLines={2}>
            {title}
          </Text>
        ) : null}

        {position ? (
          <View style={[styles.rolePill, { borderColor: border }]}>
            <Text style={[styles.rolePillText, { color: textSecondary }]} numberOfLines={1}>
              {position}
            </Text>
          </View>
        ) : null}

        {bio ? (
          <Text style={[styles.bio, { color: textSecondary }]} numberOfLines={2}>
            {bio}
          </Text>
        ) : mediaItems.length === 0 ? (
          <Text style={[styles.bio, { color: textSecondary }]} numberOfLines={2}>
            No caption provided.
          </Text>
        ) : null}

        {hasMusic ? (
          <View style={[styles.feedMusicRow, { borderColor: border }]}>
            <Ionicons name="musical-notes" size={14} color={brand} />
            <Text style={[styles.feedMusicText, { color: textColor }]} numberOfLines={1}>
              {musicArtist ? `${musicLabel} - ${musicArtist}` : musicLabel}
            </Text>
          </View>
        ) : null}

        {stats.matches && (
          <Text style={[styles.matchesText, { color: textSecondary }]}>{stats.matches} matches played this season</Text>
        )}
      </TouchableOpacity>

      {/* ACTIONS */}
      <View style={[styles.actions, { borderTopColor: border }]}>
        <View style={styles.actionGroup}>
          <TouchableOpacity onPress={handleLike} style={styles.actionButton} disabled={likePending}>
            <Heart size={24} color={liked ? destructive : textColor} fill={liked ? destructive : 'none'} />
            <Text style={[styles.actionCount, { color: liked ? destructive : textColor }]}>{likeCount}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionButton} onPress={handleComment}>
            <MessageCircle size={24} color={textColor} />
            <Text style={[styles.actionCount, { color: textColor }]}>{commentCount}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionButton} onPress={handleShare} disabled={sharePending}>
            <Share2 size={24} color={textColor} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={handleBookmark} disabled={bookmarkPending}>
          <Bookmark size={24} color={saved ? '#f59e0b' : textColor} fill={saved ? '#f59e0b' : 'none'} />
        </TouchableOpacity>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    overflow: 'hidden',
    borderRadius: 8,
  },
  reelCard: {
    width: '100%',
    marginBottom: 0,
    borderRadius: 0,
    borderWidth: 0,
    overflow: 'hidden',
    backgroundColor: '#000000',
    elevation: 0,
  },
  reelMediaLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  reelVideoPressable: {
    width: '100%',
    height: '100%',
  },
  reelPlayOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
  },
  videoLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
  },
  zoomHost: {
    width: '100%',
    height: '100%',
  },
  zoomScroll: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  zoomContent: {
    width: '100%',
    height: '100%',
  },
  reelShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
  },
  reelTextOnly: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: '#111827',
  },
  reelTextOnlyTitle: {
    color: '#ffffff',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    marginBottom: 14,
  },
  reelTextOnlyBody: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 17,
    lineHeight: 24,
  },
  reelMediaCounter: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reelDotsRow: {
    position: 'absolute',
    top: 14,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reelSoundButton: {
    position: 'absolute',
    top: 48,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  reelActionRail: {
    position: 'absolute',
    right: 10,
    bottom: 88,
    alignItems: 'center',
    gap: 18,
    width: 56,
  },
  reelAvatarButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#ffffff',
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  reelAvatarImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#374151',
  },
  reelAvatarInitials: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  reelActionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  reelOverflowMenu: {
    position: 'absolute',
    right: 14,
    bottom: 24,
    minWidth: 190,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  reelOverflowCaret: {
    position: 'absolute',
    top: -5,
    right: 16,
    width: 12,
    height: 12,
    borderRadius: 2,
    backgroundColor: '#ffffff',
    transform: [{ rotate: '45deg' }],
  },
  reelOverflowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reelOverflowText: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '700',
  },
  reelActionText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowRadius: 3,
  },
  reelBottomInfo: {
    position: 'absolute',
    left: 14,
    right: 78,
    bottom: 18,
    gap: 6,
  },
  reelNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reelName: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
    maxWidth: '92%',
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowRadius: 4,
  },
  reelMeta: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 13,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowRadius: 4,
  },
  reelTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 21,
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowRadius: 4,
  },
  reelBio: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 14,
    lineHeight: 19,
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowRadius: 4,
  },
  reelMusicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    maxWidth: '100%',
    minHeight: 28,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.34)',
  },
  reelMusicIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  reelMusicText: {
    flexShrink: 1,
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowRadius: 4,
  },
  reelConnectButton: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 4,
  },
  reelConnectButtonDisabled: {
    borderColor: 'rgba(255, 255, 255, 0.48)',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  reelConnectText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  headerProfile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 14,
    fontWeight: '800',
  },
  playerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  verifiedBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedIcon: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 14,
  },
  headerStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  connectButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    width: 112,
    alignItems: 'center',
  },
  connectButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  mediaContainer: {
    width: '100%',
    aspectRatio: 4 / 5,
    position: 'relative',
    backgroundColor: '#000',
  },
  media: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  mediaFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
  },
  mediaFallbackText: {
    fontSize: 14,
    fontWeight: '700',
  },
  videoPosterOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.16)',
  },
  mediaCounter: {
    position: 'absolute',
    top: 12,
    left: 12,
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
  playIcon: {
    width: 0,
    height: 0,
    borderTopWidth: 16,
    borderTopColor: 'transparent',
    borderLeftWidth: 24,
    borderBottomWidth: 16,
    borderBottomColor: 'transparent',
    marginLeft: 4,
  },
  statsOverlay: {
    position: 'absolute',
    top: 16,
    right: 16,
    gap: 8,
  },
  statBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  statLabel: {
    fontSize: 12,
    color: '#ffffff',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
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
  infoSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  infoSectionWithMedia: {
    paddingTop: 10,
  },
  titleAboveMedia: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  postTitle: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    marginBottom: 8,
  },
  rolePill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
    maxWidth: '100%',
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '500',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rating: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: 12,
  },
  bio: {
    fontSize: 14,
    marginBottom: 8,
  },
  feedMusicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginBottom: 8,
  },
  feedMusicText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  matchesText: {
    fontSize: 12,
  },
});
