import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { useSession } from '@/features/auth/api';
import { useBranches } from '@/features/branches/api';
import { ApiError } from '@/lib/ApiError';
import { applyServerErrors } from '@/lib/apply-server-errors';
import { toast } from '@/stores/toast-store';
import {
  useCreateUser,
  useDeleteUser,
  useToggleUserActive,
  useUpdateUser,
  useUsers,
  type ManagedUser,
} from './api';

const createSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['admin', 'employee']),
  branch_id: z.string().optional(),
  is_active: z.boolean().optional(),
});

const editSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .optional()
    .refine((v) => !v || v.length >= 8, {
      message: 'New password must be at least 8 characters',
    }),
  role: z.enum(['admin', 'employee']),
  branch_id: z.string().optional(),
  is_active: z.boolean().optional(),
});

type FormValues = z.infer<typeof editSchema>;

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function UsersPage() {
  const { data: currentUser } = useSession();
  const { data: branches } = useBranches();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);

  const { data, isLoading } = useUsers({
    search: search || undefined,
    role: roleFilter || undefined,
    status: statusFilter || undefined,
  });

  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const toggleActive = useToggleUserActive();
  const deleteUser = useDeleteUser();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(editing ? editSchema : createSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'employee',
      branch_id: '',
      is_active: true,
    },
  });

  function openCreate() {
    setEditing(null);
    reset({
      name: '',
      email: '',
      password: '',
      role: 'employee',
      branch_id: '',
      is_active: true,
    });
    setModalOpen(true);
  }

  function openEdit(u: ManagedUser) {
    setEditing(u);
    reset({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role === 'admin' ? 'admin' : 'employee',
      branch_id: u.branch_id ? String(u.branch_id) : '',
      is_active: u.is_active,
    });
    setModalOpen(true);
  }

  const onSubmit = handleSubmit(async (values) => {
    const branchId = values.branch_id ? Number(values.branch_id) : null;

    try {
      if (editing) {
        await updateUser.mutateAsync({
          id: editing.id,
          name: values.name,
          email: values.email,
          role: values.role,
          is_active: values.is_active ?? true,
          branch_id: branchId,
          ...(values.password ? { password: values.password } : {}),
        });
        toast.success(`Updated ${values.name}.`);
      } else {
        await createUser.mutateAsync({
          name: values.name,
          email: values.email,
          password: values.password ?? '',
          role: values.role,
          is_active: values.is_active ?? true,
          branch_id: branchId,
        });
        toast.success(`Created user ${values.name}.`);
      }
      setModalOpen(false);
    } catch (error) {
      if (!applyServerErrors(error, setError)) {
        const msg =
          error instanceof ApiError
            ? error.message
            : 'Could not save user. Please try again.';
        setError('root', { message: msg });
        toast.error(msg);
      }
    }
  });

  async function handleToggleActive(u: ManagedUser) {
    const action = u.is_active ? 'deactivate' : 'activate';
    if (!confirm(`Are you sure you want to ${action} ${u.name}?`)) return;
    try {
      await toggleActive.mutateAsync(u.id);
      toast.success(
        u.is_active ? `${u.name} deactivated.` : `${u.name} activated.`,
      );
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : `Failed to ${action} user.`,
      );
    }
  }

  async function handleDelete(u: ManagedUser) {
    if (
      !confirm(
        `Permanently delete ${u.name} (${u.email})? This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      await deleteUser.mutateAsync(u.id);
      toast.success(`${u.name} deleted.`);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : 'Failed to delete user.',
      );
    }
  }

  const users = data?.data ?? [];
  const summary = data?.summary;
  const isEditingSelf = editing !== null && editing.id === currentUser?.id;

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            👥 User Management
          </h1>
          <p className="text-xs text-slate-500">
            Manage admin and staff accounts, roles, passwords, and access status.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          + Add User
        </Button>
      </div>

      {/* Summary cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Users</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {summary.total}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">Admins</p>
            <p className="mt-1 text-2xl font-bold text-violet-700">
              {summary.admins}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">Employees</p>
            <p className="mt-1 text-2xl font-bold text-blue-700">
              {summary.employees}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Active / Inactive
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              <span className="text-green-700">{summary.active}</span>
              <span className="mx-1 text-slate-300">/</span>
              <span className="text-red-600">{summary.inactive}</span>
            </p>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="w-40"
        >
          <option value="">All Roles</option>
          <option value="admin">Admin</option>
          <option value="employee">Employee</option>
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-40"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
      </div>

      {/* Table */}
      <Card>
        {isLoading ? (
          <div className="flex justify-center p-8">
            <Spinner className="h-6 w-6" />
          </div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No users match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Name</th>
                  <th className="px-4 py-2 text-left">Email</th>
                  <th className="px-4 py-2 text-left">Role</th>
                  <th className="px-4 py-2 text-left">Branch</th>
                  <th className="px-4 py-2 text-left">Status</th>
                  <th className="px-4 py-2 text-left">Created</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{u.name}</span>
                          {isSelf && <Badge tone="amber">You</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                      <td className="px-4 py-2.5">
                        {u.role ? (
                          <Badge
                            tone={u.role === 'admin' ? 'violet' : 'blue'}
                          >
                            {u.role}
                          </Badge>
                        ) : (
                          <Badge tone="slate">None</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {u.branch_name ?? '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={u.is_active ? 'green' : 'red'}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {formatDate(u.created_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEdit(u)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isSelf || toggleActive.isPending}
                            onClick={() => handleToggleActive(u)}
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={isSelf || deleteUser.isPending}
                            onClick={() => handleDelete(u)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit User — ${editing.name}` : 'Add New User'}
      >
        <form onSubmit={onSubmit} className="space-y-3">
          {errors.root && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errors.root.message}
            </div>
          )}

          <FormField label="Full Name *" error={errors.name?.message}>
            <Input
              {...register('name')}
              placeholder="e.g. Juan Dela Cruz"
              invalid={!!errors.name}
            />
          </FormField>

          <FormField label="Email *" error={errors.email?.message}>
            <Input
              type="email"
              {...register('email')}
              placeholder="user@lotspizza.test"
              invalid={!!errors.email}
            />
          </FormField>

          <FormField
            label={
              editing
                ? 'New Password (leave blank to keep current)'
                : 'Password *'
            }
            error={errors.password?.message}
          >
            <Input
              type="password"
              autoComplete="new-password"
              placeholder={
                editing ? 'Leave blank to keep existing password' : 'Minimum 8 characters'
              }
              {...register('password')}
              invalid={!!errors.password}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Role *" error={errors.role?.message}>
              <Select
                {...register('role')}
                disabled={isEditingSelf}
                invalid={!!errors.role}
              >
                <option value="employee">Employee</option>
                <option value="admin">Admin</option>
              </Select>
            </FormField>

            <FormField label="Branch (optional)" error={errors.branch_id?.message}>
              <Select {...register('branch_id')}>
                <option value="">— No Branch —</option>
                {branches?.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {editing && (
            <label className="flex items-center gap-2 pt-1 text-sm text-slate-700">
              <input
                type="checkbox"
                disabled={isEditingSelf}
                className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                {...register('is_active')}
              />
              <span>Account is active (can sign in)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'Save Changes' : 'Create User'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
