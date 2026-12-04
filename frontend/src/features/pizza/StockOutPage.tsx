import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import {
  useExpirationStatus,
  useIngredients,
  useRecordStockOut,
  useStockOutRecords,
} from './api';
import { StaffOnDutySelect } from './StaffOnDutySelect';
import type { HrEmployee } from './types';

const schema = z.object({
  ingredient_id: z.preprocess((v) => Number(v), z.number().min(1, 'Select an ingredient')),
  batch_id: z.preprocess((v) => (v === '' || v === '0' || v == null ? null : Number(v)), z.number().nullable().optional()),
  quantity: z.preprocess((v) => Number(v), z.number().min(0.01, 'Quantity must be > 0')),
  reason: z.enum(['usage', 'waste', 'expired']),
  notes: z.string().optional(),
});
type FormValues = {
  ingredient_id: number;
  batch_id?: number | null;
  quantity: number;
  reason: 'usage' | 'waste' | 'expired';
  notes?: string;
};

const reasonTone = { usage: 'blue', waste: 'amber', expired: 'red' } as const;

export function StockOutPage() {
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [reasonFilter, setReasonFilter] = useState<string>('');
  const [selectedStaff, setSelectedStaff] = useState<HrEmployee | null>(null);

  const { data: ingredients } = useIngredients();
  const { data: allBatches } = useExpirationStatus();
  const { data: records, isLoading } = useStockOutRecords(reasonFilter ? { reason: reasonFilter } : undefined);
  const record = useRecordStockOut();

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ingredient_id: 0, batch_id: null, quantity: 1, reason: 'usage' },
  });

  const selectedId = Number(watch('ingredient_id') || 0);
  const selectedIng = ingredients?.find((i) => i.id === selectedId);
  const matchingBatches = allBatches?.filter((b) => b.ingredient_id === selectedId) ?? [];

  const onSubmit = handleSubmit(async (values) => {
    setErrorMsg('');
    try {
      await record.mutateAsync({
        ...(values as any),
        hr_employee_id: selectedStaff?.id ?? null,
        staff_on_duty: selectedStaff?.full_name ?? null,
      });
      setSuccessMsg(`✅ Stock-out recorded for ${selectedIng?.name}! (FEFO batch levels updated)`);
      setSelectedStaff(null);
      reset({ ingredient_id: 0, batch_id: null, quantity: 1, reason: 'usage', notes: '' });
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message ?? 'Failed to record stock-out.');
    }
  });

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">📤 Stock Out / Kitchen Usage &amp; Spoilage</h1>
        <p className="text-sm text-slate-500">
          Log daily pizza kitchen usage, waste/spoilage, or expired batch disposals with automatic FEFO batch deduction.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Log Ingredient Stock-Out</h2>

          {successMsg && (
            <div className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{successMsg}</div>
          )}
          {errorMsg && (
            <div className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{errorMsg}</div>
          )}

          <form onSubmit={onSubmit} className="space-y-3">
            <FormField label="Ingredient *" error={errors.ingredient_id?.message}>
              <select
                {...register('ingredient_id')}
                onChange={(e) => {
                  register('ingredient_id').onChange(e);
                  setValue('batch_id', null);
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                <option value={0}>— Select Ingredient —</option>
                {ingredients?.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.current_stock} {i.unit} available)
                  </option>
                ))}
              </select>
            </FormField>

            {selectedIng && (
              <div className={`rounded-md px-3 py-2 text-xs ${selectedIng.stock_status === 'out_of_stock'
                ? 'bg-red-50 text-red-700'
                : selectedIng.is_low_stock
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-blue-50 text-blue-700'
                }`}>
                Available: <strong>{selectedIng.current_stock} {selectedIng.unit}</strong>
                {' — '}
                <Badge tone={selectedIng.stock_status === 'out_of_stock' ? 'red' : selectedIng.is_low_stock ? 'amber' : 'green'}>
                  {selectedIng.stock_status_label}
                </Badge>
              </div>
            )}

            {matchingBatches.length > 0 && (
              <FormField label="Specific Batch (Optional — defaults to FEFO earliest expiry)">
                <select
                  {...register('batch_id')}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Auto (FEFO — earliest expiration first)</option>
                  {matchingBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number ?? `Batch #${b.id}`} — {b.remaining_quantity} {b.unit} · Exp {b.expiration_date} ({b.expiration_status_label})
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Quantity *" error={errors.quantity?.message}>
              <Input type="number" step="0.01" {...register('quantity')} invalid={!!errors.quantity} />
            </FormField>

            <FormField label="Reason *" error={errors.reason?.message}>
              <select {...register('reason')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
                <option value="usage">Kitchen Usage</option>
                <option value="waste">Waste / Spoilage</option>
                <option value="expired">Expired / Disposal</option>
              </select>
            </FormField>

            <StaffOnDutySelect
              label="Staff on Duty"
              value={selectedStaff?.id ?? null}
              onChange={setSelectedStaff}
            />

            <FormField label="Notes">
              <Input {...register('notes')} placeholder="Optional notes (e.g. lunch shift prep, damaged pack)" />
            </FormField>

            <Button type="submit" loading={isSubmitting} className="w-full"
              disabled={selectedIng?.stock_status === 'out_of_stock'}>
              Record Stock-Out
            </Button>
          </form>
        </Card>

        {/* History */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">Recent Stock-Out History</h2>
            <div className="flex gap-1.5">
              {[
                { key: '', label: 'All' },
                { key: 'usage', label: 'Usage' },
                { key: 'waste', label: 'Waste' },
                { key: 'expired', label: 'Expired' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setReasonFilter(f.key)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${reasonFilter === f.key
                    ? 'bg-orange-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {isLoading ? (
            <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
          ) : !records?.data?.length ? (
            <Card className="p-6 text-center text-sm text-slate-400">No stock-out records found.</Card>
          ) : (
            <div className="space-y-2">
              {records.data.slice(0, 12).map((r) => (
                <Card key={r.id} className="px-4 py-3">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-900">{r.ingredient_name}</span>
                    <span className="font-mono text-sm text-red-600">-{r.quantity} {r.unit}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <Badge tone={reasonTone[r.reason]}>{r.reason}</Badge>
                    <span>by {r.staff_on_duty ?? r.logged_by}</span>
                    <span>·</span>
                    <span>{r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</span>
                    {r.notes && <><span>·</span><span className="text-slate-500">{r.notes}</span></>}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
