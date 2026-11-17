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
import { Spinner } from '@/components/ui/Spinner';
import { useCreateSupplier, useDeleteSupplier, useSuppliers, useUpdateSupplier } from './api';
import type { Supplier } from './types';

const schema = z.object({
  name:           z.string().min(1, 'Name is required'),
  contact_person: z.string().optional(),
  contact_number: z.string().optional(),
  email:          z.string().email().optional().or(z.literal('')),
  address:        z.string().optional(),
  is_active:      z.boolean().optional(),
});
type FormValues = z.infer<typeof schema>;

export function SuppliersPage() {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);

  const { data: suppliers, isLoading } = useSuppliers({ search });
  const create = useCreateSupplier();
  const update = useUpdateSupplier();
  const del = useDeleteSupplier();

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  function openCreate() {
    setEditing(null);
    reset({ name: '', contact_person: '', contact_number: '', email: '', address: '', is_active: true });
    setModalOpen(true);
  }

  function openEdit(s: Supplier) {
    setEditing(s);
    reset({
      name:           s.name,
      contact_person: s.contact_person ?? '',
      contact_number: s.contact_number ?? '',
      email:          s.email ?? '',
      address:        s.address ?? '',
      is_active:      s.is_active,
    });
    setModalOpen(true);
  }

  const onSubmit = handleSubmit(async (values) => {
    if (editing) {
      await update.mutateAsync({ id: editing.id, ...values });
    } else {
      await create.mutateAsync(values);
    }
    setModalOpen(false);
  });

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">🏪 Supplier Management</h1>
        <Button size="sm" onClick={openCreate}>+ Add Supplier</Button>
      </div>

      <Input
        placeholder="Search supplier..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-xs"
      />

      <Card>
        {isLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Name</th>
                  <th className="px-4 py-2 text-left">Contact Person</th>
                  <th className="px-4 py-2 text-left">Contact Number</th>
                  <th className="px-4 py-2 text-left">Email</th>
                  <th className="px-4 py-2 text-left">Address</th>
                  <th className="px-4 py-2 text-left">Status</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers?.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-medium text-slate-900">{s.name}</td>
                    <td className="px-4 py-2 text-slate-500">{s.contact_person ?? '—'}</td>
                    <td className="px-4 py-2 text-slate-500">{s.contact_number ?? '—'}</td>
                    <td className="px-4 py-2 text-slate-500">{s.email ?? '—'}</td>
                    <td className="px-4 py-2 text-slate-500 max-w-xs truncate">{s.address ?? '—'}</td>
                    <td className="px-4 py-2">
                      <Badge tone={s.is_active ? 'green' : 'slate'}>
                        {s.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(s)}>Edit</Button>
                        <Button size="sm" variant="danger"
                          onClick={() => { if (confirm('Deactivate supplier?')) del.mutate(s.id); }}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={onSubmit} className="space-y-3">
          <FormField label="Name *" error={errors.name?.message}>
            <Input {...register('name')} invalid={!!errors.name} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Contact Person">
              <Input {...register('contact_person')} />
            </FormField>
            <FormField label="Contact Number">
              <Input {...register('contact_number')} placeholder="e.g. 0917-123-4567" />
            </FormField>
          </div>
          <FormField label="Email" error={errors.email?.message}>
            <Input type="email" {...register('email')} invalid={!!errors.email} />
          </FormField>
          <FormField label="Address">
            <Input {...register('address')} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'Save Changes' : 'Add Supplier'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
