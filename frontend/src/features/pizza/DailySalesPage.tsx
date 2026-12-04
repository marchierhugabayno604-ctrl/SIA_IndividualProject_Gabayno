import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useSession } from '@/features/auth/api';
import { useDailySales, useDeleteDailySale, useRecordDailySale } from './api';
import { StaffOnDutySelect } from './StaffOnDutySelect';
import type { HrEmployee } from './types';

const schema = z.object({
  sale_date:         z.string().min(1, 'Date is required'),
  cash_sales:        z.preprocess((v) => Number(v), z.number().min(0, 'Must be >= 0')),
  ewallet_sales:     z.preprocess((v) => Number(v), z.number().min(0, 'Must be >= 0')),
  transaction_count: z.preprocess((v) => Number(v), z.number().int().min(0, 'Must be >= 0')),
  pizzas_sold:       z.preprocess((v) => Number(v), z.number().int().min(0, 'Must be >= 0')),
  notes:             z.string().optional(),
});

type FormValues = {
  sale_date: string;
  cash_sales: number;
  ewallet_sales: number;
  transaction_count: number;
  pizzas_sold: number;
  notes?: string;
};

function phpMoney(value: number) {
  return `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function DailySalesPage() {
  const { data: user } = useSession();
  const isAdmin = user?.role === 'admin';
  const today = new Date().toISOString().slice(0, 10);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedStaff, setSelectedStaff] = useState<HrEmployee | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const params: { date_from?: string; date_to?: string } = {};
  if (dateFrom) params.date_from = dateFrom;
  if (dateTo) params.date_to = dateTo;

  const { data, isLoading } = useDailySales(params);
  const recordSale = useRecordDailySale();
  const deleteSale = useDeleteDailySale();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      sale_date: today,
      cash_sales: 0,
      ewallet_sales: 0,
      transaction_count: 0,
      pizzas_sold: 0,
      notes: '',
    },
  });

  const cashVal = Number(watch('cash_sales') || 0);
  const ewalletVal = Number(watch('ewallet_sales') || 0);
  const computedTotal = cashVal + ewalletVal;

  const onSubmit = handleSubmit(async (values) => {
    setErrorMsg('');
    try {
      await recordSale.mutateAsync({
        ...values,
        hr_employee_id: selectedStaff?.id ?? null,
        staff_on_duty: selectedStaff?.full_name ?? null,
      });
      setSuccessMsg('✅ Daily sales tally recorded successfully!');
      setSelectedStaff(null);
      reset({
        sale_date: today,
        cash_sales: 0,
        ewallet_sales: 0,
        transaction_count: 0,
        pizzas_sold: 0,
        notes: '',
      });
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message ?? 'Failed to record daily sales.');
    }
  });

  const summary = data?.summary;
  const logs = data?.data ?? [];

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">💵 Daily Sales Recording</h1>
        <p className="text-sm text-slate-500">
          Record closing cash &amp; e-wallet sales from the Cashier in one unified log — replacing manual notebooks and Excel sheets.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Today&apos;s Total Sales</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {summary ? phpMoney(summary.today_total) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary ? `${summary.today_transactions} tx · ${summary.today_pizzas} pizzas` : ''}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Today — Cash vs. E-Wallet</p>
          <p className="mt-1 text-sm font-semibold text-slate-800">
            Cash: {summary ? phpMoney(summary.today_cash) : '—'}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-blue-600">
            E-Wallet: {summary ? phpMoney(summary.today_ewallet) : '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Last 7 Days</p>
          <p className="mt-1 text-2xl font-bold text-slate-800">
            {summary ? phpMoney(summary.week_total) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">rolling weekly total</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Last 30 Days</p>
          <p className="mt-1 text-2xl font-bold text-orange-600">
            {summary ? phpMoney(summary.month_total) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">rolling monthly total</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Form */}
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Record Daily Sales Tally</h2>

          {successMsg && (
            <div className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{successMsg}</div>
          )}
          {errorMsg && (
            <div className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{errorMsg}</div>
          )}

          <form onSubmit={onSubmit} className="space-y-3">
            <FormField label="Sale Date *" error={errors.sale_date?.message}>
              <Input type="date" {...register('sale_date')} invalid={!!errors.sale_date} />
            </FormField>

            <StaffOnDutySelect
              label="Cashier / Staff on Duty"
              value={selectedStaff?.id ?? null}
              onChange={setSelectedStaff}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Cash Sales (₱) *" error={errors.cash_sales?.message}>
                <Input type="number" step="0.01" {...register('cash_sales')} invalid={!!errors.cash_sales} />
              </FormField>
              <FormField label="E-Wallet Sales (₱) *" error={errors.ewallet_sales?.message}>
                <Input type="number" step="0.01" {...register('ewallet_sales')} invalid={!!errors.ewallet_sales} />
              </FormField>
            </div>

            <div className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Combined Total: <strong className="font-mono text-sm">{phpMoney(computedTotal)}</strong>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Transactions *" error={errors.transaction_count?.message}>
                <Input type="number" {...register('transaction_count')} invalid={!!errors.transaction_count} />
              </FormField>
              <FormField label="Pizzas Sold" error={errors.pizzas_sold?.message}>
                <Input type="number" {...register('pizzas_sold')} invalid={!!errors.pizzas_sold} />
              </FormField>
            </div>

            <FormField label="Notes / Shift Remarks">
              <Input {...register('notes')} placeholder="e.g. Closing tally from Cashier" />
            </FormField>

            <Button type="submit" loading={isSubmitting} className="w-full">
              Save Daily Sales Entry
            </Button>
          </form>
        </Card>

        {/* History */}
        <div className="space-y-3 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">Daily Sales Log</h2>
            <div className="flex items-center gap-2">
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36" />
              <span className="text-xs text-slate-400">to</span>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36" />
            </div>
          </div>

          <Card>
            {isLoading ? (
              <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
            ) : logs.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">No daily sales records yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 text-left">Date</th>
                      <th className="px-4 py-2 text-right">Cash</th>
                      <th className="px-4 py-2 text-right">E-Wallet</th>
                      <th className="px-4 py-2 text-right">Total Sales</th>
                      <th className="px-4 py-2 text-right">Tx / Pizzas</th>
                      <th className="px-4 py-2 text-left">Cashier / Staff on Duty</th>
                      <th className="px-4 py-2 text-left">Recorded By</th>
                      {isAdmin && <th className="px-4 py-2" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2 font-medium text-slate-900">
                          <div>{log.sale_date}</div>
                          {log.notes && <div className="text-xs font-normal text-slate-400">{log.notes}</div>}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-slate-700">{phpMoney(log.cash_sales)}</td>
                        <td className="px-4 py-2 text-right font-mono text-blue-600">{phpMoney(log.ewallet_sales)}</td>
                        <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-700">
                          {phpMoney(log.total_sales)}
                        </td>
                        <td className="px-4 py-2 text-right text-xs text-slate-500">
                          {log.transaction_count} tx · {log.pizzas_sold} 🍕
                        </td>
                        <td className="px-4 py-2 text-slate-700">{log.staff_on_duty ?? '—'}</td>
                        <td className="px-4 py-2 text-slate-500">{log.recorded_by ?? '—'}</td>
                        {isAdmin && (
                          <td className="px-4 py-2 text-right">
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                if (confirm('Delete this daily sales record?')) deleteSale.mutate(log.id);
                              }}
                            >
                              Delete
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
