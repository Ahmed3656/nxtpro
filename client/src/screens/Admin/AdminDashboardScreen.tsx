import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '@/lib';
import type { AdminOverview } from '@/types/admin';
import { AdminPage, BodyText, LoadingOrError, Section, ThemedValueText } from './components';
import { useAdminToken } from './hooks/useAdminToken';

export function AdminDashboardScreen() {
  const token = useAdminToken();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setOverview(await api.admin.overview(token));
  }, [token]);

  useEffect(() => {
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to refresh dashboard'))
      .finally(() => setRefreshing(false));
  }, [load]);

  const metrics = overview
    ? [
        ['Users', overview.totalUsers],
        ['Admins', overview.totalAdmins],
        ['Pending reports', overview.pendingReports],
        ['Total reports', overview.totalReports],
        ['Verified players', overview.verifiedPlayers],
        ['Verified scouts', overview.verifiedScouts],
        ['Posts', overview.totalPosts],
        ['Events', overview.totalEvents],
      ]
    : [];

  return (
    <AdminPage title="Admin Dashboard" refreshing={refreshing} onRefresh={refresh}>
      <LoadingOrError loading={loading} error={error} />
      <View style={styles.metricGrid}>
        {metrics.map(([label, value]) => (
          <Section key={label}>
            <BodyText>{label}</BodyText>
            <ThemedValueText style={styles.metricValue}>{value}</ThemedValueText>
          </Section>
        ))}
      </View>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricValue: {
    fontSize: 26,
    fontWeight: '700',
  },
});
