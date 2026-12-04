import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { Role } from '@/types/api';

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: Role | null;
  is_active: boolean;
  branch_id: number | null;
  branch_name: string | null;
  created_at: string | null;
}

export interface UsersSummary {
  total: number;
  admins: number;
  employees: number;
  active: number;
  inactive: number;
}

export interface UsersResponse {
  data: ManagedUser[];
  summary: UsersSummary;
}

export interface UserFilters {
  search?: string;
  role?: string;
  status?: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
  is_active?: boolean;
  branch_id?: number | null;
}

export interface UpdateUserInput {
  id: number;
  name?: string;
  email?: string;
  password?: string;
  role?: Role;
  is_active?: boolean;
  branch_id?: number | null;
}

export const userKeys = {
  all: ['admin', 'users'] as const,
  list: (params?: UserFilters) => ['admin', 'users', params ?? {}] as const,
};

export function useUsers(params?: UserFilters) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: async () => {
      const { data } = await api.get<UsersResponse>('/users', { params });
      return data;
    },
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateUserInput) => {
      const { data } = await api.post<{ data: ManagedUser }>('/users', payload);
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: UpdateUserInput) => {
      const { data } = await api.put<{ data: ManagedUser }>(`/users/${id}`, payload);
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useToggleUserActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.patch<{ data: ManagedUser }>(`/users/${id}/toggle-active`);
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/users/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}
