import { useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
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
  useApprovePurchaseRequest,
  useCreatePurchaseRequest,
  useIngredients,
  usePurchaseRequests,
  useRejectPurchaseRequest,
  useSuppliers,
} from './api';
import type { PurchaseRequestStatus } from './types';

const itemSchema = z.object({
  ingredient_id:      z.preprocess((v) => Number(v), z.number().min(1, 'Select ingredient')),
  quantity_requested: z.preprocess((v) => Number(v), z.number().min(0.01, 'Enter quantity')),
  notes:              z.string().optional(),
});
const schema = z.object({
  supplier_id: z.preprocess((v) => (v === '' || v == null ? null : Number(v)), z.number().nullable().optional()),
  notes:       z.string().optional(),
  items:       z.array(itemSchema).min(1, 'Add at least one item'),
});
type FormValues = {
  supplier_id?: number | null;
  notes?: string;
  items: { ingredient_id: number; quantity_requested: number; notes?: string }[];
};

const statusTone: Record<PurchaseRequestStatus, 'amber' | 'green' | 'red' | 'blue'> = {
  pending:   'amber',
  approved:  'green',
  rejected:  'red',
  fulfilled: 'blue',
};

export function PurchaseRequestsPage() {
  const { data: user } = useSession();
  const isAdmin = user?.role === 'admin';
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading } = usePurchaseRequests();
  const { data: ingredients } = useIngredients();
  const { data: suppliers } = useSuppliers();
  const create = useCreatePurchaseRequest();
  const approve = useApprovePurchaseRequest();
  const reject = useRejectPurchaseRequest();

  const { register, handleSubmit, control, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { items: [{ ingredient_id: 0, quantity_requested: 1 }] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  const onSubmit = handleSubmit(async (values) => {
    await create.mutateAsync(values as any);
    setModalOpen(false);
    reset();
  });

  const requests = data?.data ?? [];

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">🛒 Purchase Requests</h1>
        <Button size="sm" onClick={() => { reset(); setModalOpen(true); }}>
          + New Request
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
      ) : (
        <div className="space-y-3">
          {requests.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-8">No purchase requests yet.</p>
          )}
          {requests.map((pr) => (
            <Card key={pr.id} className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900">{pr.request_number}</span>
                    <Badge tone={statusTone[pr.status]}>{pr.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    By {pr.requested_by} · {pr.created_at ? new Date(pr.created_at).toLocaleDateString() : ''}
                    {pr.supplier_name && ` · Supplier: ${pr.supplier_name}`}
                  </p>
                  {pr.notes && <p className="mt-1 text-xs text-slate-500">{pr.notes}</p>}
                </div>
                {isAdmin && pr.status === 'pending' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => approve.mutate(pr.id)} loading={approve.isPending}>
                      Approve
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => reject.mutate(pr.id)} loading={reject.isPending}>
                      Reject
                    </Button>
                  </div>
                )}
              </div>
              {/* Items */}
              <div className="mt-3 rounded-md bg-slate-50 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-500">ITEMS REQUESTED:</p>
                <div className="space-y-1">
                  {pr.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-xs">
                      <span className="text-slate-700">{item.ingredient_name}</span>
                      <span className="font-mono text-slate-900">{item.quantity_requested} {item.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
              {pr.approved_by && (
                <p className="mt-2 text-xs text-slate-400">
                  {pr.status === 'approved' ? '✅' : '❌'} {pr.status} by {pr.approved_by}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Create Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Purchase Request">
        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Supplier">
            <select {...register('supplier_id')} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
              <option value="">— Select Supplier —</option>
              {suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </FormField>
          <FormField label="Notes">
            <Input {...register('notes')} placeholder="Optional notes or urgency" />
          </FormField>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">Items *</p>
              <Button type="button" size="sm" variant="secondary"
                onClick={() => append({ ingredient_id: 0, quantity_requested: 1 })}>
                + Add Item
              </Button>
            </div>
            {typeof errors.items?.message === 'string' && (
              <p className="text-xs text-red-600">{errors.items.message}</p>
            )}
            <div className="space-y-2">
              {fields.map((field, idx) => (
                <div key={field.id} className="flex gap-2 items-end">
                  <div className="flex-1">
                    <select {...register(`items.${idx}.ingredient_id`)}
                      className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm">
                      <option value={0}>— Ingredient —</option>
                      {ingredients?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                  </div>
                  <div className="w-28">
                    <Input type="number" step="0.01"
                      placeholder="Qty" {...register(`items.${idx}.quantity_requested`)} />
                  </div>
                  <Button type="button" size="sm" variant="danger" onClick={() => remove(idx)}>✕</Button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>Submit Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
