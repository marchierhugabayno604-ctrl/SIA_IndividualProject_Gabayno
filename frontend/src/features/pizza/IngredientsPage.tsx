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
import { useSession } from '@/features/auth/api';
import {
  useCreateIngredient,
  useDeleteIngredient,
  useIngredients,
  useSuppliers,
  useUpdateIngredient,
} from './api';
import type { Ingredient } from './types';

const schema = z.object({
  name:          z.string().min(1, 'Name is required'),
  category:      z.string().optional(),
  unit:          z.string().min(1, 'Unit is required'),
  current_stock: z.preprocess((v) => Number(v), z.number().min(0)),
  minimum_stock: z.preprocess((v) => Number(v), z.number().min(0)),
  supplier_id:   z.preprocess((v) => (v === '' || v === null || v === undefined ? null : Number(v)), z.number().nullable().optional()),
});
type FormValues = {
  name: string;
  category?: string;
  unit: string;
  current_stock: number;
  minimum_stock: number;
  supplier_id?: number | null;
};
function stockTone(status: string) {
  if (status === 'out_of_stock') return 'red' as const;
  if (status === 'low_stock') return 'amber' as const;
  return 'green' as const;
}

export function IngredientsPage() {
  const { data: user } = useSession();
  const isAdmin = user?.role === 'admin';

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);

  const { data: ingredients, isLoading } = useIngredients({ search, category });
  const { data: suppliers } = useSuppliers();
  const create = useCreateIngredient();
  const update = useUpdateIngredient();
  const del = useDeleteIngredient();

  const categories = [...new Set(ingredients?.map((i) => i.category).filter(Boolean))];

  const {
    register, handleSubmit, reset, formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  function openCreate() {
    setEditing(null);
    reset({ name: '', category: '', unit: '', current_stock: 0, minimum_stock: 0, supplier_id: null });
    setModalOpen(true);
  }

  function openEdit(ing: Ingredient) {
    setEditing(ing);
    reset({
      name:          ing.name,
      category:      ing.category ?? '',
      unit:          ing.unit,
      current_stock: ing.current_stock,
      minimum_stock: ing.minimum_stock,
      supplier_id:   ing.supplier_id,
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
        <h1 className="text-xl font-semibold text-slate-900">📦 Ingredients</h1>
        {isAdmin && (
          <Button onClick={openCreate} size="sm">+ Add Ingredient</Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3">
        <Input
          placeholder="Search ingredient..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c!} value={c!}>{c}</option>
          ))}
        </select>
      </div>

      <Card>
        {isLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Name</th>
                  <th className="px-4 py-2 text-left">Category</th>
                  <th className="px-4 py-2 text-left">Unit</th>
                  <th className="px-4 py-2 text-right">Current Stock</th>
                  <th className="px-4 py-2 text-right">Min Stock</th>
                  <th className="px-4 py-2 text-left">Status</th>
                  <th className="px-4 py-2 text-left">Supplier</th>
                  {isAdmin && <th className="px-4 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ingredients?.map((ing) => (
                  <tr key={ing.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-medium text-slate-900">{ing.name}</td>
                    <td className="px-4 py-2 text-slate-500">{ing.category ?? '—'}</td>
                    <td className="px-4 py-2 text-slate-500">{ing.unit}</td>
                    <td className="px-4 py-2 text-right font-mono">{ing.current_stock}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-400">{ing.minimum_stock}</td>
                    <td className="px-4 py-2">
                      <Badge tone={stockTone(ing.stock_status)}>{ing.stock_status_label}</Badge>
                    </td>
                    <td className="px-4 py-2 text-slate-500">{ing.supplier_name ?? '—'}</td>
                    {isAdmin && (
                      <td className="px-4 py-2">
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(ing)}>Edit</Button>
                          <Button
                            size="sm" variant="danger"
                            onClick={() => { if (confirm('Deactivate this ingredient?')) del.mutate(ing.id); }}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Ingredient' : 'Add Ingredient'}>
        <form onSubmit={onSubmit} className="space-y-3">
          <FormField label="Name" error={errors.name?.message}>
            <Input {...register('name')} invalid={!!errors.name} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Category">
              <Input {...register('category')} placeholder="e.g. Dairy, Baking" />
            </FormField>
            <FormField label="Unit" error={errors.unit?.message}>
              <Input {...register('unit')} placeholder="kg, pcs, liters" invalid={!!errors.unit} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Current Stock" error={errors.current_stock?.message}>
              <Input type="number" step="0.01" {...register('current_stock')} invalid={!!errors.current_stock} />
            </FormField>
            <FormField label="Minimum Stock" error={errors.minimum_stock?.message}>
              <Input type="number" step="0.01" {...register('minimum_stock')} invalid={!!errors.minimum_stock} />
            </FormField>
          </div>
          <FormField label="Supplier">
            <select {...register('supplier_id')} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
              <option value="">— None —</option>
              {suppliers?.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>
              {editing ? 'Save Changes' : 'Add Ingredient'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
