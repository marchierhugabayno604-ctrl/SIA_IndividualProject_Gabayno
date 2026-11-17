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
import { useIngredients, useRecordStockOut, useStockOutRecords } from './api';

const schema = z.object({
  ingredient_id: z.preprocess((v) => Number(v), z.number().min(1, 'Select an ingredient')),
  quantity:      z.preprocess((v) => Number(v), z.number().min(0.01, 'Quantity must be > 0')),
  reason:        z.enum(['usage', 'waste', 'expired']),
  notes:         z.string().optional(),
});
type FormValues = {
  ingredient_id: number;
  quantity: number;
  reason: 'usage' | 'waste' | 'expired';
  notes?: string;
};

const reasonTone = { usage: 'blue', waste: 'amber', expired: 'red' } as const;

export function StockOutPage() {
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const { data: ingredients } = useIngredients();
  const { data: records, isLoading } = useStockOutRecords();
  const record = useRecordStockOut();

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ingredient_id: 0, quantity: 1, reason: 'usage' },
  });

  const selectedId = watch('ingredient_id');
  const selectedIng = ingredients?.find((i) => i.id === Number(selectedId));

  const onSubmit = handleSubmit(async (values) => {
    setErrorMsg('');
    try {
      await record.mutateAsync(values as any);
      setSuccessMsg(`✅ Stock-out recorded for ${selectedIng?.name}!`);
      reset({ ingredient_id: 0, quantity: 1, reason: 'usage' });
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message ?? 'Failed to record stock-out.');
    }
  });

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-xl font-semibold text-slate-900">📤 Stock Out / Ingredient Usage</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Log Ingredient Usage</h2>

          {successMsg && (
            <div className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{successMsg}</div>
          )}
          {errorMsg && (
            <div className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{errorMsg}</div>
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
              <div className={`rounded-md px-3 py-2 text-xs ${
                selectedIng.stock_status === 'out_of_stock'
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

            <FormField label="Notes">
              <Input {...register('notes')} placeholder="Optional notes" />
            </FormField>

            <Button type="submit" loading={isSubmitting} className="w-full"
              disabled={selectedIng?.stock_status === 'out_of_stock'}>
              Record Stock-Out
            </Button>
          </form>
        </Card>

        {/* History */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Recent Stock-Out History</h2>
          {isLoading ? (
            <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
          ) : (
            <div className="space-y-2">
              {records?.data?.slice(0, 10).map((r) => (
                <Card key={r.id} className="px-4 py-3">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-900">{r.ingredient_name}</span>
                    <span className="font-mono text-sm text-red-600">-{r.quantity} {r.unit}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                    <Badge tone={reasonTone[r.reason]}>{r.reason}</Badge>
                    <span>by {r.logged_by}</span>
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
