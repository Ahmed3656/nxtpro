export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';
export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ReportType = 'user' | 'event' | 'message' | 'content' | 'other';
export type AdminUserStatus = 'active' | 'suspended' | 'banned';

export interface AdminOverview {
  totalUsers: number;
  totalPlayers: number;
  totalScouts: number;
  totalAdmins: number;
  activeUsers: number;
  bannedUsers: number;
  suspendedUsers: number;
  verifiedPlayers: number;
  verifiedScouts: number;
  pendingScoutVerifications: number;
  totalPosts: number;
  totalEvents: number;
  totalConnections: number;
  pendingReports: number;
  totalReports: number;
}

export interface AdminReport {
  id: string;
  type: ReportType;
  title: string;
  description: string;
  status: ReportStatus;
  severity: ReportSeverity;
  reportedType: string;
  reportedId: string;
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAdminResponse<T> {
  count: number;
  pageSize: number;
  pages: number;
  page: number;
  documents: T[];
}

export interface PendingPlayerVerification {
  type: 'player';
  userId: string;
  fullName: string;
  profileCompleteness: number;
  createdAt: string;
  position?: string;
  clubName?: string;
}

export interface PendingScoutVerification {
  type: 'scout';
  userId: string;
  fullName: string;
  profileCompleteness: number;
  createdAt: string;
  organization?: string;
  organizationType?: string;
  licenseNumber?: string;
  verificationStatus?: string;
}

export interface AdminVerifications {
  players: PendingPlayerVerification[];
  scouts: PendingScoutVerification[];
}

export interface AdminAccount {
  id: string;
  email: string;
  username?: string | null;
  role: 'admin';
  status: AdminUserStatus;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  description?: string | null;
  oldStatus?: string | null;
  newStatus?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}
