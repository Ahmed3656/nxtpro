import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { TYPE_CONFIGS } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { formatNumber, formatPercentage } from '@/utils';

import type { Event } from '@/types';

interface EventCardProps {
  event: Event;
  onPress?: () => void;
  onBookmark?: () => void;
  onShare?: () => void;
}

export function EventCard({ event, onPress, onBookmark, onShare }: EventCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  const config = TYPE_CONFIGS[event.event_type];
  const fillPercentage = event.max_participants ? (event.participant_count / event.max_participants) * 100 : 0;
  const isFillingFast = fillPercentage >= 90;
  const venueName = event.venue?.name || 'Venue TBA';

  const formatDateRange = (start: string, end: string) => {
    const startDate = new Date(start);
    const endDate = new Date(end);

    const startFormatted = startDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    if (start === end) {
      return `${startFormatted}, ${startDate.getFullYear()}`;
    }

    const endFormatted = endDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    return `${startFormatted}-${endFormatted}, ${startDate.getFullYear()}`;
  };

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: card, borderColor: border }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={[styles.typeIcon, { backgroundColor: config.color + '20' }]}>
        <Ionicons name={config.icon as any} size={28} color={config.color} />
      </View>

      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: cardForeground }]}>{event.title}</Text>
            <View style={[styles.typeBadge, { backgroundColor: config.color + '20' }]}>
              <Text style={[styles.typeBadgeText, { color: config.color }]}>{config.label}</Text>
            </View>
          </View>

          {isFillingFast && (
            <View style={[styles.statusBadge, { backgroundColor: '#ef4444' }]}>
              <Ionicons name="flame" size={12} color="white" />
              <Text style={styles.statusText}>Filling Fast</Text>
            </View>
          )}
        </View>

        <View style={styles.details}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={16} color={mutedForeground} />
            <Text style={[styles.detailText, { color: mutedForeground }]}>
              {formatDateRange(event.start_date, event.end_date)}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={16} color={mutedForeground} />
            <Text style={[styles.detailText, { color: mutedForeground }]}>{venueName}</Text>
          </View>
        </View>

        {event.max_participants && (
          <View style={styles.footer}>
            <View style={styles.participantsInfo}>
              <Ionicons name="people" size={16} color={brand} />
              <Text style={[styles.participantsText, { color: cardForeground }]}>
                {formatNumber(event.participant_count)}/{formatNumber(event.max_participants)} participants
              </Text>
            </View>

            <View style={styles.progressBarContainer}>
              <View style={[styles.progressBar, { backgroundColor: muted }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: config.color,
                      width: `${fillPercentage}%`,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.progressText, { color: mutedForeground }]}>
                {formatPercentage(fillPercentage)} full
              </Text>
            </View>
          </View>
        )}

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: config.color }]}
            onPress={onPress}
            activeOpacity={0.8}
          >
            <Text style={styles.actionButtonText}>View Details</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconButton, { backgroundColor: muted }]}
            onPress={onBookmark}
            activeOpacity={0.7}
          >
            <Ionicons name="bookmark-outline" size={18} color={brand} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconButton, { backgroundColor: muted }]}
            onPress={onShare}
            activeOpacity={0.7}
          >
            <Ionicons name="share-outline" size={18} color={brand} />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 16,
  },
  typeIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    gap: 12,
  },
  header: {
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: 'white',
    fontSize: 11,
    fontWeight: '600',
  },
  details: {
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 14,
  },
  footer: {
    gap: 8,
  },
  participantsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  participantsText: {
    fontSize: 13,
    fontWeight: '500',
  },
  progressBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    minWidth: 50,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
