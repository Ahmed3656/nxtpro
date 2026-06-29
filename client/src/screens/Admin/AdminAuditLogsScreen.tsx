import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { api } from '@/lib';
import type { AuditLogEntry } from '@/types/admin';
import { AdminPage, BodyText, LoadingOrError, Section, ThemedValueText } from './components';
import { useAdminToken } from './hooks/useAdminToken';

export function AdminAuditLogsScreen() {
  const token = useAdminToken();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const data = await api.admin.auditLogs(token, { page: 1, limit: 50 });
    setLogs(data.documents);
  }, [token]);

  useEffect(() => {
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to load audit logs'))
      .finally(() => setLoading(false));
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to refresh audit logs'))
      .finally(() => setRefreshing(false));
  }, [load]);

  return (
    <AdminPage title="Audit Logs" refreshing={refreshing} onRefresh={refresh}>
      <LoadingOrError loading={loading} error={error} />
      {!loading && logs.length === 0 ? <BodyText>No audit logs found.</BodyText> : null}
      {logs.map(log => (
        <Section key={log.id} title={log.action}>
          <BodyText>
            {log.entityType} | {log.entityId}
          </BodyText>
          {log.description ? <ThemedValueText style={styles.description}>{log.description}</ThemedValueText> : null}
          <BodyText>{new Date(log.createdAt).toLocaleString()}</BodyText>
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
});
