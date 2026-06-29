import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface TimelineItem {
  id?: string;
  year: string;
  title: string;
  club: string;
  description?: string;
}

interface Props {
  data: TimelineItem[];
  isOwnProfile?: boolean;
  onAdd?: () => void;
  onEdit?: (item: TimelineItem) => void;
  onDelete?: (item: TimelineItem) => void;
}

export const CareerTimeline: React.FC<Props> = ({ data, isOwnProfile = false, onAdd, onEdit, onDelete }) => {
  const textColor = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'textSecondary');
  const border = useThemeColor({}, 'border');
  const background = useThemeColor({}, 'card');

  return (
    <View style={[styles.card, { borderColor: border, backgroundColor: background }]}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: textColor }]}>Career Timeline</Text>
        {isOwnProfile ? (
          <TouchableOpacity onPress={onAdd} activeOpacity={0.75}>
            <Text style={[styles.editText, { color: textColor }]}>Add</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {data.length === 0 && (
        <Text style={[styles.emptyText, { color: muted }]}>
          {isOwnProfile ? 'Add clubs, academies, trials, or major career steps.' : 'No career timeline entries yet.'}
        </Text>
      )}

      {data.map((item, index) => (
        <View key={item.id ?? index} style={styles.row}>
          <View style={styles.yearContainer}>
            <Text style={[styles.year, { color: muted }]}>{item.year}</Text>
          </View>

          <View style={styles.lineContainer}>
            <View style={[styles.lineDot, { backgroundColor: border }]} />
            <View style={[styles.line, { backgroundColor: border }]} />
          </View>

          <View style={styles.content}>
            <Text style={[styles.title, { color: textColor }]}>{item.title}</Text>
            <Text style={[styles.club, { color: muted }]}>{item.club}</Text>

            {item.description ? <Text style={[styles.desc, { color: muted }]}>{item.description}</Text> : null}
            {isOwnProfile ? (
              <View style={styles.itemActions}>
                <TouchableOpacity onPress={() => onEdit?.(item)} activeOpacity={0.75}>
                  <Text style={[styles.itemActionText, { color: textColor }]}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => onDelete?.(item)} activeOpacity={0.75}>
                  <Text style={[styles.itemActionText, { color: muted }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.05)',
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  editText: {
    fontSize: 13,
    fontWeight: '800',
  },
  row: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  yearContainer: {
    width: 60,
  },
  year: {
    fontSize: 14,
    fontWeight: '600',
  },
  lineContainer: {
    width: 2,
    marginHorizontal: 12,
    alignItems: 'center',
  },
  lineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginBottom: 6,
  },
  line: {
    width: 2,
    flex: 1,
    borderRadius: 2,
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  club: {
    fontSize: 14,
    marginTop: 2,
  },
  desc: {
    fontSize: 13,
    marginTop: 4,
  },
  itemActions: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 8,
  },
  itemActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
