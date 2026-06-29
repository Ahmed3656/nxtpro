import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';

import { useThemeColor } from '@/hooks/useThemeColor';

import { formatNumber } from '../../../utils/numbers';

import type { Video } from '@/types';

interface VideosTabProps {
  videos: Video[];
  onVideoPress: (video: Video) => void;
  isLoading?: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
}

function VideoPreview({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
  });

  return <VideoView player={player} style={styles.thumbnail} contentFit="cover" nativeControls={false} />;
}

export function VideosTab({
  videos,
  onVideoPress,
  isLoading = false,
  isLoadingMore = false,
  hasMore = false,
}: VideosTabProps) {
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (isLoading) {
    return (
      <View style={styles.grid}>
        {Array.from({ length: 12 }).map((_, index) => (
          <View key={`video-skeleton-${index}`} style={[styles.mediaCell, { backgroundColor: muted }]} />
        ))}
      </View>
    );
  }

  if (videos.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="videocam-outline" size={48} color={mutedForeground} />
        <Text style={[styles.emptyText, { color: mutedForeground }]}>No videos yet</Text>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.grid}>
        {videos.map((video) => (
          <TouchableOpacity
            key={video.id}
            style={[styles.mediaCell, { borderColor: border }]}
            onPress={() => onVideoPress(video)}
            activeOpacity={0.85}
          >
            {video.video_thumbnail_url ? (
              <Image
                source={{ uri: video.video_thumbnail_url }}
                style={styles.thumbnail}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
            ) : (
              <VideoPreview url={video.url} />
            )}

            <View style={styles.playBadge}>
              <Ionicons name="play" size={12} color="white" />
            </View>
            <View style={styles.durationBadge}>
              <Text style={styles.durationText}>{formatDuration(video.video_duration)}</Text>
            </View>
            <View style={styles.metaOverlay}>
              <Text style={styles.overlayText} numberOfLines={1}>
                {video.title || 'Video'}
              </Text>
              <Text style={styles.overlaySubText}>{formatNumber(video.views_count)} views</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {isLoadingMore && (
        <View style={styles.loadingMore}>
          <ActivityIndicator size="small" color={cardForeground} />
        </View>
      )}

      {!isLoadingMore && hasMore && (
        <Text style={[styles.moreHint, { color: mutedForeground }]}>Scroll to load more videos</Text>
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
  mediaCell: {
    width: '32.6%',
    aspectRatio: 1,
    borderRadius: 2,
    overflow: 'hidden',
    borderWidth: 0.5,
    position: 'relative',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  thumbnailFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  durationText: {
    color: 'white',
    fontSize: 10,
    fontWeight: '700',
  },
  metaOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
  },
  overlayText: {
    color: 'white',
    fontSize: 10,
    fontWeight: '600',
  },
  overlaySubText: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 9,
    marginTop: 2,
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
