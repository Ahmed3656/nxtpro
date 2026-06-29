import React from 'react';

import { Ionicons } from '@expo/vector-icons';

export interface FeedIconProps {
  size?: number;
  color?: string;
  fill?: string | 'none';
}

export function MapPin({ size = 24, color = '#0a0a0a' }: FeedIconProps) {
  return <Ionicons name="location-outline" size={size} color={color} />;
}

export function Star({ size = 24, color = '#0a0a0a', fill = 'none' }: FeedIconProps) {
  return <Ionicons name={fill !== 'none' ? 'star' : 'star-outline'} size={size} color={color} />;
}

export function Heart({ size = 24, color = '#0a0a0a', fill = 'none' }: FeedIconProps) {
  return <Ionicons name={fill !== 'none' ? 'heart' : 'heart-outline'} size={size} color={color} />;
}

export function MessageCircle({ size = 24, color = '#0a0a0a' }: FeedIconProps) {
  return <Ionicons name="chatbubble-outline" size={size} color={color} />;
}

export function Share2({ size = 24, color = '#0a0a0a' }: FeedIconProps) {
  return <Ionicons name="share-outline" size={size} color={color} />;
}

export function Bookmark({ size = 24, color = '#0a0a0a', fill = 'none' }: FeedIconProps) {
  return <Ionicons name={fill !== 'none' ? 'bookmark' : 'bookmark-outline'} size={size} color={color} />;
}
