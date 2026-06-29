import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib';

import { ActionButton, AdminPage, BodyText, LoadingOrError, Section, ThemedValueText } from './components';
import { useAdminToken } from './hooks/useAdminToken';

import type { AdminVerifications } from '@/types/admin';

const PAGE_SIZE = 8;

export function AdminVerificationScreen() {
  const token = useAdminToken();
  const toast = useToast();
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const [verifications, setVerifications] = useState<AdminVerifications | null>(null);
  const [activeType, setActiveType] = useState<'players' | 'scouts'>('players');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setVerifications(await api.admin.verifications(token));
  }, [token]);

  useEffect(() => {
    load()
      .catch((errorValue) =>
        setError(errorValue instanceof Error ? errorValue.message : 'Failed to load verifications'),
      )
      .finally(() => setLoading(false));
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load()
      .catch((errorValue) =>
        setError(errorValue instanceof Error ? errorValue.message : 'Failed to refresh verifications'),
      )
      .finally(() => setRefreshing(false));
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [activeType]);

  const activeItems = useMemo(
    () => (activeType === 'players' ? (verifications?.players ?? []) : (verifications?.scouts ?? [])),
    [activeType, verifications],
  );
  const totalPages = Math.max(1, Math.ceil(activeItems.length / PAGE_SIZE));
  const visibleItems = activeItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const approvePlayer = useCallback(
    async (userId: string) => {
      try {
        await api.admin.verifyPlayer(token, userId, {});
        await load();
        toast.success('Player approved.');
      } catch (errorValue) {
        toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to approve player');
      }
    },
    [load, toast, token],
  );

  const verifyScout = useCallback(
    async (userId: string, status: 'verified' | 'rejected') => {
      try {
        await api.admin.verifyScout(token, userId, { status });
        await load();
        toast.success(status === 'verified' ? 'Scout approved.' : 'Scout rejected.');
      } catch (errorValue) {
        toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to update scout verification');
      }
    },
    [load, toast, token],
  );

  return (
    <AdminPage title="Verification" refreshing={refreshing} onRefresh={refresh}>
      <LoadingOrError loading={loading} error={error} />
      <View style={styles.segmentedControl}>
        {(['players', 'scouts'] as const).map((type) => {
          const active = activeType === type;
          return (
            <TouchableOpacity
              key={type}
              activeOpacity={0.75}
              onPress={() => setActiveType(type)}
              style={[
                styles.segmentButton,
                {
                  backgroundColor: active ? brand : muted,
                  borderColor: active ? brand : border,
                },
              ]}
            >
              <Text style={[styles.segmentText, { color: active ? brandForeground : mutedForeground }]}>
                {type === 'players' ? 'Players' : 'Scouts'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {!loading && activeItems.length === 0 ? (
        <BodyText>
          {activeType === 'players' ? 'No pending player verifications.' : 'No pending scout verifications.'}
        </BodyText>
      ) : null}

      {activeType === 'players'
        ? (visibleItems as NonNullable<AdminVerifications['players']>).map((player) => (
            <Section key={player.userId}>
              <ThemedValueText style={styles.itemTitle}>{player.fullName}</ThemedValueText>
              <BodyText>
                {player.position ?? 'Player'} | {player.profileCompleteness}% complete
              </BodyText>
              <ActionButton label="Approve" onPress={() => approvePlayer(player.userId)} />
            </Section>
          ))
        : (visibleItems as NonNullable<AdminVerifications['scouts']>).map((scout) => (
            <Section key={scout.userId}>
              <ThemedValueText style={styles.itemTitle}>{scout.fullName}</ThemedValueText>
              <BodyText>
                {scout.organization ?? 'Scout'} | {scout.profileCompleteness}% complete
              </BodyText>
              <View style={styles.splitActions}>
                <ActionButton
                  label="Approve"
                  style={styles.splitButton}
                  onPress={() => verifyScout(scout.userId, 'verified')}
                />
                <ActionButton
                  label="Reject"
                  tone="danger"
                  style={styles.splitButton}
                  onPress={() => verifyScout(scout.userId, 'rejected')}
                />
              </View>
            </Section>
          ))}

      {activeItems.length > PAGE_SIZE ? (
        <View style={styles.paginationRow}>
          <ActionButton
            label="Previous"
            tone="secondary"
            disabled={page <= 1}
            onPress={() => setPage((current) => Math.max(1, current - 1))}
          />
          <View style={styles.paginationLabel}>
            <BodyText>
              Page {page} of {totalPages}
            </BodyText>
          </View>
          <ActionButton
            label="Next"
            tone="secondary"
            disabled={page >= totalPages}
            onPress={() => setPage((current) => Math.min(totalPages, current + 1))}
          />
        </View>
      ) : null}
    </AdminPage>
  );
}

export const AdminVerificationPagedScreen = AdminVerificationScreen;

const styles = StyleSheet.create({
  segmentedControl: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
  },
  splitActions: {
    flexDirection: 'row',
    gap: 8,
  },
  splitButton: {
    flex: 1,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  paginationLabel: {
    flex: 1,
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
});
