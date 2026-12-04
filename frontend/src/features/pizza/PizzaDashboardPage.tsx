import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import {
  useExpirationStatus,
  useLowStockIngredients,
  usePizzaDashboard,
  useRecordStockOut,
} from './api';
import type { ExpirationStatus, IngredientBatch } from './types';

function expiryTone(status: ExpirationStatus) {
  if (status === 'expired') return 'red' as const;
  if (status === 'near_expiration') return 'amber' as const;
  return 'green' as const;
}

function stockTone(status: string) {
  if (status === 'out_of_stock') return 'red' as const;
  if (status === 'low_stock') return 'amber' as const;
  return 'green' as const;
}

function phpMoney(value: number) {
  return `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PizzaDashboardPage() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: summary, isLoading: dashLoading } = usePizzaDashboard();
  const { data: lowStock, isLoading: lowLoading } = useLowStockIngredients();
  const { data: batches, isLoading: batchLoading } = useExpirationStatus();
  const recordStockOut = useRecordStockOut();

  const expired = batches?.filter((b) => b.expiration_status === 'expired') ?? [];
  const nearExpiry = batches?.filter((b) => b.expiration_status === 'near_expiration') ?? [];

  async function handleDisposeBatch(batch: IngredientBatch) {
    if (
      !confirm(
        `Log disposal of expired batch ${batch.batch_number ?? '#' + batch.id} (${batch.remaining_quantity} ${batch.unit ?? ''} of ${batch.ingredient_name})?`,
      )
    ) {
      return;
    }
    setErrorMsg('');
    try {
      await recordStockOut.mutateAsync({
        ingredient_id: batch.ingredient_id,
        batch_id: batch.id,
        quantity: batch.remaining_quantity,
        reason: 'expired',
        notes: `Expired batch disposal (${batch.batch_number ?? 'Batch #' + batch.id}, exp ${batch.expiration_date ?? 'N/A'})`,
      });
      setNotice(`✅ Disposed expired batch ${batch.batch_number ?? '#' + batch.id} of ${batch.ingredient_name}.`);
      setTimeout(() => setNotice(''), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message ?? 'Failed to log expired batch disposal.');
    }
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            🍕 Lot&apos;s Pizza — Sales &amp; Inventory Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Real-time overview of daily sales, pizza ingredient stock levels, expiration alerts, and purchase requests
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/pizza/daily-sales">
            <Button size="sm" variant="secondary">💵 Log Daily Sales</Button>
          </Link>
          <Link to="/pizza/stock-in">
            <Button size="sm">📥 Stock In</Button>
          </Link>
        </div>
      </div>

      {notice && (
        <div className="rounded-md bg-green-50 px-4 py-2.5 text-sm text-green-700">{notice}</div>
      )}
      {errorMsg && (
        <div className="rounded-md bg-red-50 px-4 py-2.5 text-sm text-red-700">{errorMsg}</div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Card className="p-4 lg:col-span-2">
          <p className="text-xs text-slate-500">Today&apos;s Daily Sales</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {dashLoading ? '—' : phpMoney(summary?.today_sales_total ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {dashLoading
              ? ''
              : `Cash ${phpMoney(summary?.today_cash_sales ?? 0)} · E-Wallet ${phpMoney(summary?.today_ewallet_sales ?? 0)}`}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs text-slate-500">Low Stock Items</p>
          <p className="mt-1 text-3xl font-bold text-amber-600">
            {lowLoading ? '—' : (lowStock?.length ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            of {summary?.total_ingredients ?? '—'} ingredients
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs text-slate-500">Near Expiration</p>
          <p className="mt-1 text-3xl font-bold text-amber-500">
            {batchLoading ? '—' : nearExpiry.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">within 7 days</p>
        </Card>

        <Card className="p-4">
          <p className="text-xs text-slate-500">Expired Batches</p>
          <p className="mt-1 text-3xl font-bold text-red-600">
            {batchLoading ? '—' : expired.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">remove from storage</p>
        </Card>

        <Card className="p-4">
          <p className="text-xs text-slate-500">Purchase Requests</p>
          <p className="mt-1 text-3xl font-bold text-blue-600">
            {dashLoading ? '—' : (summary?.pending_pr_count ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            pending · {summary?.approved_pr_count ?? 0} to receive
          </p>
        </Card>
      </div>

      {/* Low Stock Table */}
      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">⚠️ Low Stock Pizza Ingredients</h2>
          <Link to="/pizza/purchase-requests" className="text-xs font-medium text-orange-600 hover:underline">
            View Purchase Requests →
          </Link>
        </div>
        {lowLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : !lowStock?.length ? (
          <p className="p-6 text-center text-sm text-slate-400">✅ All ingredients are sufficiently stocked.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Ingredient</th>
                  <th className="px-4 py-2 text-left">Category</th>
                  <th className="px-4 py-2 text-right">Current Stock</th>
                  <th className="px-4 py-2 text-right">Min Stock</th>
                  <th className="px-4 py-2 text-left">Status</th>
                  <th className="px-4 py-2 text-left">Supplier</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStock.map((ing) => (
                  <tr key={ing.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-medium text-slate-900">{ing.name}</td>
                    <td className="px-4 py-2 text-slate-500">{ing.category ?? '—'}</td>
                    <td className="px-4 py-2 text-right font-mono text-slate-900">
                      {ing.current_stock} {ing.unit}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-slate-500">
                      {ing.minimum_stock} {ing.unit}
                    </td>
                    <td className="px-4 py-2">
                      <Badge tone={stockTone(ing.stock_status)}>{ing.stock_status_label}</Badge>
                    </td>
                    <td className="px-4 py-2 text-slate-500">{ing.supplier_name ?? '—'}</td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const q = new URLSearchParams({ ingredient_id: String(ing.id) });
                          if (ing.supplier_id) q.set('supplier_id', String(ing.supplier_id));
                          navigate(`/pizza/purchase-requests?${q.toString()}`);
                        }}
                      >
                        + Request Restock
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Expiration Table */}
      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">📅 Ingredient Batch Expiration Monitoring</h2>
          <Link to="/pizza/stock-out" className="text-xs font-medium text-orange-600 hover:underline">
            Log Stock-Out / Disposal →
          </Link>
        </div>
        {batchLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : !batches?.length ? (
          <p className="p-6 text-center text-sm text-slate-400">No active batches with expiration dates tracked.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Ingredient</th>
                  <th className="px-4 py-2 text-left">Batch #</th>
                  <th className="px-4 py-2 text-right">Remaining</th>
                  <th className="px-4 py-2 text-left">Expiration Date</th>
                  <th className="px-4 py-2 text-left">Status</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...batches]
                  .sort((a, b) => {
                    const order = { expired: 0, near_expiration: 1, good: 2 };
                    return order[a.expiration_status] - order[b.expiration_status];
                  })
                  .map((batch) => (
                    <tr key={batch.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium text-slate-900">{batch.ingredient_name}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{batch.batch_number ?? '—'}</td>
                      <td className="px-4 py-2 text-right font-mono">
                        {batch.remaining_quantity} {batch.unit}
                      </td>
                      <td className="px-4 py-2 text-slate-700">{batch.expiration_date ?? '—'}</td>
                      <td className="px-4 py-2">
                        <Badge tone={expiryTone(batch.expiration_status)}>
                          {batch.expiration_status_label}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {batch.expiration_status === 'expired' && (
                          <Button
                            size="sm"
                            variant="danger"
                            loading={recordStockOut.isPending}
                            onClick={() => handleDisposeBatch(batch)}
                          >
                            Dispose Expired
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Recent Stock Movements */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-800">📥 Recent Stock-In Deliveries</h2>
            <Link to="/pizza/stock-in" className="text-xs text-orange-600 hover:underline">See all</Link>
          </div>
          {!summary?.recent_stock_ins?.length ? (
            <p className="p-6 text-center text-sm text-slate-400">No recent stock-in records.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recent_stock_ins.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{r.ingredient_name}</p>
                    <p className="text-xs text-slate-400">
                      {r.supplier_name ?? 'Direct'} · {r.batch_number ?? 'No batch'}
                      {r.staff_on_duty ? ` · ${r.staff_on_duty}` : ''}
                      {r.expiration_date ? ` · Exp ${r.expiration_date}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-green-700">
                    +{r.quantity} {r.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-800">📤 Recent Stock-Out &amp; Spoilage</h2>
            <Link to="/pizza/stock-out" className="text-xs text-orange-600 hover:underline">See all</Link>
          </div>
          {!summary?.recent_stock_outs?.length ? (
            <p className="p-6 text-center text-sm text-slate-400">No recent stock-out records.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recent_stock_outs.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900">{r.ingredient_name}</span>
                      <Badge tone={r.reason === 'usage' ? 'blue' : r.reason === 'waste' ? 'amber' : 'red'}>
                        {r.reason}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-400">
                      by {r.staff_on_duty ?? r.logged_by ?? 'Staff'}{r.notes ? ` · ${r.notes}` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-red-600">
                    -{r.quantity} {r.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
