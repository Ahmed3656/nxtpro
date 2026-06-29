import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { VideoView, useVideoPlayer } from 'expo-video';

import { useThemeColor } from '@/hooks/useThemeColor';
import { formatNumber, parsePostContent } from '@/utils';

import type { PostResponse } from '@/types';

interface VideoHighlightProps {
  post: PostResponse;
  onPress?: () => void;
}

function VideoPreview({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
  });

  return <VideoView player={player} style={styles.thumbnail} contentFit="cover" nativeControls={false} />;
}

export function VideoHighlight({ post, onPress }: VideoHighlightProps) {
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const text = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');

  const parsedContent = parsePostContent(post.caption);
  const title = parsedContent.title || 'Untitled Post';
  const views = post.viewsCount ?? 0;
  const mainAttachment = post.attachments?.[0];
  const hasMedia = Boolean(mainAttachment?.url);
  const thumbnailUrl = mainAttachment?.videoThumbnailUrl ?? null;

  return (
    <TouchableOpacity
      style={[styles.container, { backgroundColor: muted, borderColor: border }]}
      activeOpacity={0.8}
      onPress={onPress}
    >
      {hasMedia ? (
        <>
          <View style={styles.placeholder}>
            {thumbnailUrl ? (
              <Image source={{ uri: thumbnailUrl }} style={styles.thumbnail} resizeMode="cover" />
            ) : mainAttachment?.contentType === 'video' && mainAttachment.url ? (
              <VideoPreview url={mainAttachment.url} />
            ) : mainAttachment?.url ? (
              <Image source={{ uri: mainAttachment.url }} style={styles.thumbnail} resizeMode="cover" />
            ) : (
              <View style={styles.thumbnailFallback} />
            )}
          </View>
          <View style={styles.overlay}>
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Text style={styles.meta}>{formatNumber(views)} views</Text>
          </View>
        </>
      ) : (
        <View style={styles.textOnlyBody}>
          <Text style={[styles.textOnlyTitle, { color: text }]} numberOfLines={6}>
            {title}
          </Text>
          <Text style={[styles.textOnlyMeta, { color: textSecondary }]}>{formatNumber(views)} views</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  placeholder: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbnail: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  thumbnailFallback: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  overlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  title: {
    color: 'white',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  meta: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
  },
  textOnlyBody: {
    padding: 14,
    gap: 8,
  },
  textOnlyTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  textOnlyMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
});
