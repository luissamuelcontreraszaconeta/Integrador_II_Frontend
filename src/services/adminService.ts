import {
  AdminDashboardData,
  UserAdmin,
  RoleAdmin,
  PermissionItem,
  ModuleItem,
  AuditLogItem,
  CreateUserPayload,
  UpdateUserPayload,
  PageResponse,
} from '../types/admin';
import { apiRequest } from './apiClient';

export const adminService = {
  // Dashboard
  getDashboard: async (): Promise<AdminDashboardData> => {
    return apiRequest<AdminDashboardData>('/admin/dashboard');
  },

  // Users
  getUsers: async (search?: string, role?: string, status?: string): Promise<UserAdmin[]> => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (role && role !== 'ALL') params.append('role', role);
    if (status && status !== 'ALL') params.append('status', status);
    const qs = params.toString();
    return apiRequest<UserAdmin[]>(`/admin/users${qs ? `?${qs}` : ''}`);
  },

  getUserById: async (id: number | string): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>(`/admin/users/${id}`);
  },

  createUser: async (payload: CreateUserPayload): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser: async (id: number | string, payload: UpdateUserPayload): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  updateUserStatus: async (id: number | string, activo: boolean): Promise<UserAdmin> => {
    return apiRequest<UserAdmin>(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  resetPassword: async (id: number | string, newPassword?: string): Promise<{ message: string; user: UserAdmin }> => {
    return apiRequest<{ message: string; user: UserAdmin }>(`/admin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword: newPassword || '' }),
    });
  },

  getUserHistory: async (
    id: number | string,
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

    return apiRequest<PageResponse<AuditLogItem>>(`/admin/users/${id}/history?${params.toString()}`);
  },

  // Roles & Permissions
  getRoles: async (): Promise<RoleAdmin[]> => {
    return apiRequest<RoleAdmin[]>('/admin/roles');
  },

  getRoleById: async (id: number | string): Promise<RoleAdmin> => {
    return apiRequest<RoleAdmin>(`/admin/roles/${id}`);
  },

  updateRolePermissions: async (id: number | string, permissions: string[]): Promise<RoleAdmin> => {
    return apiRequest<RoleAdmin>(`/admin/roles/${id}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissions }),
    });
  },

  updateRoleStatus: async (id: number | string, activo: boolean): Promise<RoleAdmin> => {
    return apiRequest<RoleAdmin>(`/admin/roles/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ activo }),
    });
  },

  getPermissions: async (): Promise<PermissionItem[]> => {
    return apiRequest<PermissionItem[]>('/admin/permissions');
  },

  // Modules
  getModules: async (): Promise<ModuleItem[]> => {
    return apiRequest<ModuleItem[]>('/admin/modules');
  },

  // General Audit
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

    return apiRequest<PageResponse<AuditLogItem>>(`/admin/audit?${params.toString()}`);
  },
};
