import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  useFulfillPurchaseRequest,
  useIngredients,
  usePurchaseRequests,
  useRejectPurchaseRequest,
  useSuppliers,
} from './api';
import type { PurchaseRequest, PurchaseRequestStatus } from './types';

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

interface ReceiveItemRow {
  ingredient_id: number;
  ingredient_name: string;
  unit: string;
  quantity_received: number;
  batch_number: string;
  expiration_date: string;
}

const statusTone: Record<PurchaseRequestStatus, 'amber' | 'green' | 'red' | 'blue'> = {
  pending:   'amber',
  approved:  'green',
  rejected:  'red',
  fulfilled: 'blue',
};

export function PurchaseRequestsPage() {
  const { data: user } = useSession();
  const isAdmin = user?.role === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [fulfillingPr, setFulfillingPr] = useState<PurchaseRequest | null>(null);
  const [receiveItems, setReceiveItems] = useState<ReceiveItemRow[]>([]);
  const [notice, setNotice] = useState('');

  const { data, isLoading } = usePurchaseRequests(statusFilter ? { status: statusFilter } : undefined);
  const { data: ingredients } = useIngredients();
  const { data: suppliers } = useSuppliers();
  const create = useCreatePurchaseRequest();
  const approve = useApprovePurchaseRequest();
  const reject = useRejectPurchaseRequest();
  const fulfill = useFulfillPurchaseRequest();

  const { register, handleSubmit, control, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { items: [{ ingredient_id: 0, quantity_requested: 1 }] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  // Pre-fill modal when navigated from Dashboard "+ Request Restock"
  useEffect(() => {
    const ingId = searchParams.get('ingredient_id');
    const supId = searchParams.get('supplier_id');
    if (ingId) {
      reset({
        supplier_id: supId ? Number(supId) : null,
        notes: 'Low-stock restock request from Dashboard',
        items: [{ ingredient_id: Number(ingId), quantity_requested: 10 }],
      });
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, reset, setSearchParams]);

  const onSubmit = handleSubmit(async (values) => {
    await create.mutateAsync(values as any);
    setModalOpen(false);
    reset({ supplier_id: null, notes: '', items: [{ ingredient_id: 0, quantity_requested: 1 }] });
    setNotice('✅ Purchase request submitted for manager approval.');
    setTimeout(() => setNotice(''), 3500);
  });

  function openReceiveModal(pr: PurchaseRequest) {
    const todayTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    setReceiveItems(
      pr.items.map((item, idx) => ({
        ingredient_id: item.ingredient_id,
        ingredient_name: item.ingredient_name ?? `Ingredient #${item.ingredient_id}`,
        unit: item.unit ?? '',
        quantity_received: item.quantity_requested,
        batch_number: `${pr.request_number}-B${idx + 1}-${todayTag.slice(-4)}`,
        expiration_date: '',
      })),
    );
    setFulfillingPr(pr);
  }

  async function handleConfirmReceive() {
    if (!fulfillingPr) return;
    await fulfill.mutateAsync({
      id: fulfillingPr.id,
      items: receiveItems.map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_received: Number(r.quantity_received),
        batch_number: r.batch_number || undefined,
        expiration_date: r.expiration_date || undefined,
      })),
    });
    setNotice(`✅ ${fulfillingPr.request_number} delivery received — inventory stock & batches updated!`);
    setFulfillingPr(null);
    setTimeout(() => setNotice(''), 4000);
  }

  const requests = data?.data ?? [];

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">🛒 Purchase Requests</h1>
          <p className="text-sm text-slate-500">
            Formal restocking workflow: Pending → Manager Approved → Receive Delivery (Auto Stock-In &amp; Batch Creation)
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            reset({ supplier_id: null, notes: '', items: [{ ingredient_id: 0, quantity_requested: 1 }] });
            setModalOpen(true);
          }}
        >
          + New Request
        </Button>
      </div>

      {notice && (
        <div className="rounded-md bg-green-50 px-4 py-2.5 text-sm text-green-700">{notice}</div>
      )}

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'All' },
          { key: 'pending', label: 'Pending' },
          { key: 'approved', label: 'Approved (To Receive)' },
          { key: 'fulfilled', label: 'Fulfilled' },
          { key: 'rejected', label: 'Rejected' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setStatusFilter(f.key)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              statusFilter === f.key
                ? 'bg-orange-500 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
      ) : (
        <div className="space-y-3">
          {requests.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400">No purchase requests found.</p>
          )}
          {requests.map((pr) => (
            <Card key={pr.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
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

                <div className="flex flex-wrap gap-2">
                  {isAdmin && pr.status === 'pending' && (
                    <>
                      <Button size="sm" onClick={() => approve.mutate(pr.id)} loading={approve.isPending}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => reject.mutate(pr.id)} loading={reject.isPending}>
                        Reject
                      </Button>
                    </>
                  )}
                  {pr.status === 'approved' && (
                    <Button size="sm" onClick={() => openReceiveModal(pr)}>
                      📦 Receive Delivery (Stock-In)
                    </Button>
                  )}
                </div>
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
                  {pr.status === 'rejected' ? '❌' : '✅'}{' '}
                  {pr.status === 'fulfilled' ? 'approved & fulfilled' : pr.status} (reviewed by {pr.approved_by})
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
                <div key={field.id} className="flex items-end gap-2">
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

      {/* Receive Delivery (Fulfill -> Auto Stock-In) Modal */}
      <Modal
        open={!!fulfillingPr}
        onClose={() => setFulfillingPr(null)}
        title={`Receive Delivery — ${fulfillingPr?.request_number ?? ''}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Confirm quantities delivered by <strong>{fulfillingPr?.supplier_name ?? 'Supplier'}</strong> and log each batch&apos;s number and expiration date. Saving automatically records Stock-In and updates current stock.
          </p>
          <div className="space-y-3">
            {receiveItems.map((row, idx) => (
              <div key={row.ingredient_id} className="rounded-md border border-slate-200 p-3 space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  {row.ingredient_name} <span className="text-xs font-normal text-slate-400">({row.unit})</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500">Qty Received</label>
                    <Input
                      type="number"
                      step="0.01"
                      value={row.quantity_received}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setReceiveItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity_received: val } : it)));
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">Batch #</label>
                    <Input
                      value={row.batch_number}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReceiveItems((prev) => prev.map((it, i) => (i === idx ? { ...it, batch_number: val } : it)));
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">Expiration Date</label>
                    <Input
                      type="date"
                      value={row.expiration_date}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReceiveItems((prev) => prev.map((it, i) => (i === idx ? { ...it, expiration_date: val } : it)));
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFulfillingPr(null)}>Cancel</Button>
            <Button type="button" loading={fulfill.isPending} onClick={handleConfirmReceive}>
              Confirm Stock-In &amp; Mark Fulfilled
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
