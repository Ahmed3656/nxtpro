import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib';
import type { AdminAccount, AdminUserStatus } from '@/types/admin';
import { ActionButton, AdminInput, AdminPage, BodyText, LoadingOrError, Section } from './components';
import { useAdminToken } from './hooks/useAdminToken';

export function AdminUsersScreen() {
  const token = useAdminToken();
  const toast = useToast();
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [updateAdminId, setUpdateAdminId] = useState('');
  const [updateEmail, setUpdateEmail] = useState('');
  const [updateUsername, setUpdateUsername] = useState('');
  const [updatePassword, setUpdatePassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setAdmins(await api.admin.admins(token));
  }, [token]);

  useEffect(() => {
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to load admins'))
      .finally(() => setLoading(false));
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load()
      .catch(errorValue => setError(errorValue instanceof Error ? errorValue.message : 'Failed to refresh admins'))
      .finally(() => setRefreshing(false));
  }, [load]);

  const createAdmin = useCallback(async () => {
    try {
      await api.admin.createAdmin(token, {
        email,
        username: username.trim() || undefined,
        password,
      });
      setEmail('');
      setUsername('');
      setPassword('');
      await load();
      toast.success('Admin created.');
    } catch (errorValue) {
      toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to create admin');
    }
  }, [email, load, password, toast, token, username]);

  const updateAdmin = useCallback(async () => {
    try {
      await api.admin.updateAdmin(token, updateAdminId, {
        email: updateEmail.trim() || undefined,
        username: updateUsername.trim() || undefined,
        password: updatePassword || undefined,
      });
      setUpdateAdminId('');
      setUpdateEmail('');
      setUpdateUsername('');
      setUpdatePassword('');
      await load();
      toast.success('Admin updated.');
    } catch (errorValue) {
      toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to update admin');
    }
  }, [load, toast, token, updateAdminId, updateEmail, updatePassword, updateUsername]);

  const setStatus = useCallback(
    async (adminId: string, status: AdminUserStatus) => {
      try {
        await api.admin.updateAdmin(token, adminId, { status });
        await load();
        toast.success(`Admin ${status}.`);
      } catch (errorValue) {
        toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to update admin status');
      }
    },
    [load, toast, token],
  );

  return (
    <AdminPage title="Users / Admins" refreshing={refreshing} onRefresh={refresh}>
      <LoadingOrError loading={loading} error={error} />
      <Section title="Create admin">
        <AdminInput value={email} onChangeText={setEmail} placeholder="Email" />
        <AdminInput value={username} onChangeText={setUsername} placeholder="Username" />
        <AdminInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
        <ActionButton label="Create" disabled={!email.trim() || password.length < 8} onPress={createAdmin} />
      </Section>
      <Section title="Update admin">
        <AdminInput value={updateAdminId} onChangeText={setUpdateAdminId} placeholder="Admin ID" />
        <AdminInput value={updateEmail} onChangeText={setUpdateEmail} placeholder="New email" />
        <AdminInput value={updateUsername} onChangeText={setUpdateUsername} placeholder="New username" />
        <AdminInput value={updatePassword} onChangeText={setUpdatePassword} placeholder="New password" secureTextEntry />
        <ActionButton label="Update" disabled={!updateAdminId.trim()} onPress={updateAdmin} />
      </Section>
      {admins.map(admin => (
        <Section key={admin.id} title={admin.username ? `${admin.username} (${admin.email})` : admin.email}>
          <BodyText>{admin.id}</BodyText>
          <BodyText>Username: {admin.username ?? 'Not set'}</BodyText>
          <BodyText>Status: {admin.status}</BodyText>
          <View style={styles.row}>
            <ActionButton label="Activate" onPress={() => setStatus(admin.id, 'active')} />
            <ActionButton label="Suspend" tone="secondary" onPress={() => setStatus(admin.id, 'suspended')} />
          </View>
        </Section>
      ))}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
