import {
  SuperAdminDashboardData,
  SuperAdminSecurityData,
  SuperAdminUserModules,
  SuperAdminSettings,
  UserAdmin,
  RoleAdmin,
  PermissionItem,
  ModuleItem,
  AuditLogItem,
  PageResponse,
} from '../types/superAdmin';
import { SessionPolicy, UserSessionInfo } from '../auth/auth.types';
import { CreateUserPayload, UpdateUserPayload } from '../types/admin';
import { apiRequest } from './apiClient';

export const superAdminService = {
  // Dashboard
  getDashboard: async (period?: 'month' | 'quarter' | 'year'): Promise<SuperAdminDashboardData> => {
    const params = new URLSearchParams();
    if (period) params.append('period', period);
    const qs = params.toString();
    return apiRequest<SuperAdminDashboardData>(`/superadmin/dashboard${qs ? `?${qs}` : ''}`);
  },

  // Security Overview
  getSecurityOverview: async (): Promise<SuperAdminSecurityData> => {
    return apiRequest<SuperAdminSecurityData>('/superadmin/security');
  },

  // Users Management
  getUsers: async (search?: string, role?: string, status?: string): Promise<UserAdmin[]> => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (role && role !== 'ALL') params.append('role', role);
    if (status && status !== 'ALL') params.append('status', status);
    const qs = params.toString();
    return apiRequest<UserAdmin[]>(`/superadmin/users${qs ? `?${qs}` : ''}`);
  },

  getUserById: async (id: number | string): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>(`/superadmin/users/${id}`);
  },

  createUser: async (payload: CreateUserPayload): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>('/superadmin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser: async (id: number | string, payload: UpdateUserPayload): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>(`/superadmin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  updateUserStatus: async (id: number | string, activo: boolean): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>(`/superadmin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  resetPassword: async (id: number | string, newPassword?: string): Promise<{ message: string; user: UserAdmin }> => {
    return apiRequest<{ message: string; user: UserAdmin }>(`/superadmin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword: newPassword || '' }),
    });
  },

  // Individual Module Access (UserModuleAccess)
  getUserModules: async (userId: number | string): Promise<SuperAdminUserModules> => {
    return apiRequest<SuperAdminUserModules>(`/superadmin/users/${userId}/modules`);
  },

  updateUserModules: async (userId: number | string, moduleIds: number[]): Promise<SuperAdminUserModules> => {
    return apiRequest<SuperAdminUserModules>(`/superadmin/users/${userId}/modules`, {
      method: 'PUT',
      body: JSON.stringify({ moduleIds }),
    });
  },

  getUserHistory: async (
    userId: number | string,
    filters?: {
      module?: string;
      action?: string;
      result?: string;
      from?: string;
      to?: string;
      page?: number;
      size?: number;
    }
  ): Promise<PageResponse<AuditLogItem>> => {
    const params = new URLSearchParams();
    if (filters?.module && filters.module !== 'ALL') params.append('module', filters.module);
    if (filters?.action && filters.action !== 'ALL') params.append('action', filters.action);
    if (filters?.result && filters.result !== 'ALL') params.append('result', filters.result);
    if (filters?.from) params.append('from', filters.from);
    if (filters?.to) params.append('to', filters.to);
    params.append('page', String(filters?.page ?? 0));
    params.append('size', String(filters?.size ?? 15));

    return apiRequest<PageResponse<AuditLogItem>>(`/superadmin/users/${userId}/history?${params.toString()}`);
  },

  // Roles & Permissions
  getRoles: async (): Promise<RoleAdmin[]> => {
    return apiRequest<RoleAdmin[]>('/superadmin/roles');
  },

  getRoleById: async (id: number | string): Promise<RoleAdmin> => {
    return apiRequest<RoleAdmin>(`/superadmin/roles/${id}`);
  },

  updateRolePermissions: async (id: number | string, permissions: string[]): Promise<RoleAdmin> => {
    return apiRequest<RoleAdmin>(`/superadmin/roles/${id}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissions }),
    });
  },

  updateRoleStatus: async (id: number | string, activo: boolean): Promise<RoleAdmin> => {
    return apiRequest<RoleAdmin>(`/superadmin/roles/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  getPermissions: async (): Promise<PermissionItem[]> => {
    return apiRequest<PermissionItem[]>('/superadmin/permissions');
  },

  // Modules Catalog
  getModules: async (): Promise<ModuleItem[]> => {
    return apiRequest<ModuleItem[]>('/superadmin/modules');
  },

  // System-wide Audit Trail
  getAuditLogs: async (filters?: {
    userId?: number;
    module?: string;
    action?: string;
    result?: string;
    from?: string;
    to?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AuditLogItem>> => {
    const params = new URLSearchParams();
    if (filters?.userId) params.append('userId', String(filters.userId));
    if (filters?.module && filters.module !== 'ALL') params.append('module', filters.module);
    if (filters?.action && filters.action !== 'ALL') params.append('action', filters.action);
    if (filters?.result && filters.result !== 'ALL') params.append('result', filters.result);
    if (filters?.from) params.append('from', filters.from);
    if (filters?.to) params.append('to', filters.to);
    params.append('page', String(filters?.page ?? 0));
    params.append('size', String(filters?.size ?? 20));

    return apiRequest<PageResponse<AuditLogItem>>(`/superadmin/audit?${params.toString()}`);
  },

  // Platform Settings
  getSettings: async (): Promise<SuperAdminSettings> => {
    return apiRequest<SuperAdminSettings>('/superadmin/settings');
  },

  updateSettings: async (settings: SuperAdminSettings): Promise<SuperAdminSettings> => {
    return apiRequest<SuperAdminSettings>('/superadmin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  // Dynamic Session Policies (SuperAdmin)
  getSessionPolicies: async (): Promise<SessionPolicy[]> => {
    return apiRequest<SessionPolicy[]>('/superadmin/security/session-policies');
  },

  updateSessionPolicy: async (
    role: string,
    data: { idleTimeoutMinutes: number; absoluteTimeoutMinutes: number; warningBeforeMinutes: number; enabled?: boolean }
  ): Promise<SessionPolicy> => {
    return apiRequest<SessionPolicy>(`/superadmin/security/session-policies/${encodeURIComponent(role)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Active User Sessions (SuperAdmin)
  getUserSessions: async (): Promise<UserSessionInfo[]> => {
    return apiRequest<UserSessionInfo[]>('/superadmin/security/sessions');
  },

  revokeUserSession: async (sessionId: string, reason?: string): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>(`/superadmin/security/sessions/${sessionId}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};
