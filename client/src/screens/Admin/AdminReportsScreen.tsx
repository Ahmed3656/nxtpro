import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib';
import type { AdminReport } from '@/types/admin';
import { ActionButton, AdminPage, BodyText, LoadingOrError, Section, ThemedValueText } from './components';
import { useAdminToken } from './hooks/useAdminToken';

export function AdminReportsScreen() {
  const token = useAdminToken();
  const toast = useToast();
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const data = await api.admin.reports(token, { page: 1, limit: 50 });
    setReports(data.documents);
  }, [token]);

  useEffect(() => {
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to load reports'))
      .finally(() => setLoading(false));
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to refresh reports'))
      .finally(() => setRefreshing(false));
  }, [load]);

  const updateStatus = useCallback(
    async (reportId: string, status: 'resolved' | 'dismissed') => {
      try {
        await api.admin.resolveReport(token, reportId, { status });
        await load();
        toast.success(`Report ${status}.`);
      } catch (errorValue) {
        toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to update report');
      }
    },
    [load, toast, token],
  );

  return (
    <AdminPage title="Reports" refreshing={refreshing} onRefresh={refresh}>
      <LoadingOrError loading={loading} error={error} />
      {!loading && reports.length === 0 ? <BodyText>No reports found.</BodyText> : null}
      {reports.map(report => (
        <Section key={report.id} title={report.title}>
          <BodyText>
            {report.status} | {report.severity} | {report.reportedType}
          </BodyText>
          <ThemedValueText style={styles.description}>{report.description}</ThemedValueText>
          <BodyText>{report.reportedId}</BodyText>
          {report.status === 'pending' || report.status === 'under_review' ? (
            <View style={styles.row}>
              <ActionButton label="Resolve" onPress={() => updateStatus(report.id, 'resolved')} />
              <ActionButton label="Dismiss" tone="secondary" onPress={() => updateStatus(report.id, 'dismissed')} />
            </View>
          ) : null}
        </Section>
      ))}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
