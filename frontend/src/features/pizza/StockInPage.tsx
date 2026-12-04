import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useIngredients, useRecordStockIn, useStockInRecords, useSuppliers } from './api';
import { StaffOnDutySelect } from './StaffOnDutySelect';
import type { HrEmployee } from './types';

const schema = z.object({
  ingredient_id:   z.preprocess((v) => Number(v), z.number().min(1, 'Select an ingredient')),
  supplier_id:     z.preprocess((v) => (v === '' || v == null ? null : Number(v)), z.number().nullable().optional()),
  quantity:        z.preprocess((v) => Number(v), z.number().min(0.01, 'Quantity must be > 0')),
  expiration_date: z.string().optional(),
  batch_number:    z.string().optional(),
  notes:           z.string().optional(),
});
type FormValues = {
  ingredient_id: number;
  supplier_id?: number | null;
  quantity: number;
  expiration_date?: string;
  batch_number?: string;
  notes?: string;
};

export function StockInPage() {
  const [successMsg, setSuccessMsg] = useState('');
  const [selectedStaff, setSelectedStaff] = useState<HrEmployee | null>(null);
  const { data: ingredients } = useIngredients();
  const { data: suppliers } = useSuppliers();
  const { data: records, isLoading } = useStockInRecords();
  const record = useRecordStockIn();

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ingredient_id: 0, quantity: 1 },
  });

  const selectedId = watch('ingredient_id');
  const selectedIng = ingredients?.find((i) => i.id === Number(selectedId));

  const onSubmit = handleSubmit(async (values) => {
    await record.mutateAsync({
      ...(values as any),
      hr_employee_id: selectedStaff?.id ?? null,
      staff_on_duty: selectedStaff?.full_name ?? null,
    });
    setSuccessMsg(`✅ Stock-in recorded for ${selectedIng?.name}!`);
    setSelectedStaff(null);
    reset({ ingredient_id: 0, quantity: 1, supplier_id: null });
    setTimeout(() => setSuccessMsg(''), 3000);
  });

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-semibold text-slate-900">📥 Stock In / Receive Ingredients</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Record New Stock-In</h2>
          {successMsg && (
            <div className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{successMsg}</div>
          )}
          <form onSubmit={onSubmit} className="space-y-3">
            <FormField label="Ingredient *" error={errors.ingredient_id?.message}>
              <select {...register('ingredient_id')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
                <option value={0}>— Select Ingredient —</option>
                {ingredients?.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.current_stock} {i.unit} available)
                  </option>
                ))}
              </select>
            </FormField>

            {selectedIng && (
              <div className="rounded-md bg-blue-50 px-3 py-2 text-xs text-blue-700">
                Current stock: <strong>{selectedIng.current_stock} {selectedIng.unit}</strong>
                {selectedIng.is_low_stock && ' ⚠️ LOW STOCK'}
              </div>
            )}

            <FormField label="Supplier">
              <select {...register('supplier_id')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
                <option value="">— Select Supplier —</option>
                {suppliers?.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </FormField>

            <FormField label="Quantity *" error={errors.quantity?.message}>
              <Input type="number" step="0.01" {...register('quantity')} invalid={!!errors.quantity} />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Expiration Date">
                <Input type="date" {...register('expiration_date')} />
              </FormField>
              <FormField label="Batch Number">
                <Input {...register('batch_number')} placeholder="e.g. MCH-20261018" />
              </FormField>
            </div>

            <StaffOnDutySelect
              label="Staff on Duty (Received By)"
              value={selectedStaff?.id ?? null}
              onChange={setSelectedStaff}
            />

            <FormField label="Notes">
              <Input {...register('notes')} placeholder="Optional notes" />
            </FormField>

            <Button type="submit" loading={isSubmitting} className="w-full">
              Record Stock-In
            </Button>
          </form>
        </Card>

        {/* History */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Recent Stock-In History</h2>
          {isLoading ? (
            <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
          ) : (
            <div className="space-y-2">
              {records?.data?.slice(0, 10).map((r) => (
                <Card key={r.id} className="px-4 py-3">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-900">{r.ingredient_name}</span>
                    <span className="font-mono text-sm text-green-700">+{r.quantity} {r.unit}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs text-slate-400">
                    <span>{r.supplier_name ?? 'No supplier'}</span>
                    <span>·</span>
                    <span>by {r.staff_on_duty ?? r.received_by}</span>
                    {r.expiration_date && <><span>·</span><span>Exp: {r.expiration_date}</span></>}
                    <span>·</span>
                    <span>{r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</span>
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
