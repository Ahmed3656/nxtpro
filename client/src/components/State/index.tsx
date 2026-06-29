import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

type StateIconName = keyof typeof Ionicons.glyphMap;

interface StateViewProps {
  icon?: StateIconName;
  title: string;
  message?: string | null;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon = 'information-circle-outline',
  title,
  message,
  actionLabel,
  onAction,
  compact = false,
}: StateViewProps) {
  return (
    <StateView
      icon={icon}
      title={title}
      message={message}
      actionLabel={actionLabel}
      onAction={onAction}
      compact={compact}
    />
  );
}

export function ErrorState({
  icon = 'warning-outline',
  title,
  message,
  actionLabel,
  onAction,
  compact = false,
}: StateViewProps) {
  return (
    <StateView
      icon={icon}
      title={title}
      message={message}
      actionLabel={actionLabel}
      onAction={onAction}
      compact={compact}
    />
  );
}

export function LoadingState({ title = 'Loading', compact = false }: { title?: string; compact?: boolean }) {
  const brand = useThemeColor({}, 'brand');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  return (
    <View style={[styles.container, compact ? styles.compact : null]}>
      <ActivityIndicator size={compact ? 'small' : 'large'} color={brand} />
      <Text style={[styles.message, { color: mutedForeground }]}>{title}</Text>
    </View>
  );
}

function StateView({ icon, title, message, actionLabel, onAction, compact }: StateViewProps) {
  const text = useThemeColor({}, 'text');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');

  return (
    <View style={[styles.container, compact ? styles.compact : null]}>
      {icon ? <Ionicons name={icon} size={compact ? 36 : 56} color={mutedForeground} style={styles.icon} /> : null}
      <Text style={[styles.title, compact ? styles.compactTitle : null, { color: text }]}>{title}</Text>
      {message ? <Text style={[styles.message, { color: mutedForeground }]}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <TouchableOpacity style={[styles.action, { backgroundColor: brand }]} activeOpacity={0.8} onPress={onAction}>
          <Text style={[styles.actionText, { color: brandForeground }]}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
    gap: 8,
  },
  compact: {
    paddingVertical: 24,
  },
  icon: {
    opacity: 0.72,
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  compactTitle: {
    fontSize: 16,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  action: {
    minHeight: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
