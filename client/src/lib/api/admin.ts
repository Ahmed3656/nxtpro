import type {
  AdminAccount,
  AdminOverview,
  AdminReport,
  AdminVerifications,
  AuditLogEntry,
  PaginatedAdminResponse,
  ReportStatus,
  AdminUserStatus,
} from '@/types/admin';
import type { ApiRequest } from './core';

function toQuery(params?: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();

  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value !== undefined) {
      sp.set(key, String(value));
    }
  });

  const q = sp.toString();
  return q ? `?${q}` : '';
}

export function createAdminApi(request: ApiRequest) {
  return {
    overview(token: string) {
      return request<AdminOverview>('/admin/analytics/overview', {
        method: 'GET',
        token,
      });
    },
    reports(token: string, params?: { page?: number; limit?: number; status?: ReportStatus }) {
      return request<PaginatedAdminResponse<AdminReport>>(`/admin/reports${toQuery(params)}`, {
        method: 'GET',
        token,
      });
    },
    resolveReport(
      token: string,
      reportId: string,
      body: { status: 'resolved' | 'dismissed'; resolutionNotes?: string },
    ) {
      return request<AdminReport>(`/admin/report/${reportId}/resolve`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    verifications(token: string) {
      return request<AdminVerifications>('/admin/verifications', {
        method: 'GET',
        token,
      });
    },
    verifyPlayer(token: string, userId: string, body: { notes?: string }) {
      return request<unknown>(`/admin/verify/player/${userId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    verifyScout(
      token: string,
      userId: string,
      body: { status: 'verified' | 'rejected'; notes?: string },
    ) {
      return request<unknown>(`/admin/verify/scout/${userId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    admins(token: string) {
      return request<AdminAccount[]>('/admin/admins', {
        method: 'GET',
        token,
      });
    },
    createAdmin(token: string, body: { email: string; password: string; username?: string }) {
      return request<AdminAccount>('/admin/admins', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    updateAdmin(
      token: string,
      adminId: string,
      body: { email?: string; username?: string; password?: string; status?: AdminUserStatus },
    ) {
      return request<AdminAccount>(`/admin/admins/${adminId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    auditLogs(token: string, params?: { page?: number; limit?: number }) {
      return request<PaginatedAdminResponse<AuditLogEntry>>(
        `/admin/audit-log${toQuery(params)}`,
        {
          method: 'GET',
          token,
        },
      );
    },
  };
}
