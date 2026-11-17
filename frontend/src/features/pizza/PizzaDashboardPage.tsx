import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useExpirationStatus, useLowStockIngredients } from './api';
import type { ExpirationStatus } from './types';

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

export function PizzaDashboardPage() {
  const { data: lowStock, isLoading: lowLoading } = useLowStockIngredients();
  const { data: batches, isLoading: batchLoading } = useExpirationStatus();

  const expired = batches?.filter((b) => b.expiration_status === 'expired') ?? [];
  const nearExpiry = batches?.filter((b) => b.expiration_status === 'near_expiration') ?? [];

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-slate-900">🍕 Lot's Pizza — Inventory Dashboard</h1>
        <p className="text-sm text-slate-500">Real-time overview ng ingredients at stock status</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Low Stock Items</p>
          <p className="mt-1 text-3xl font-bold text-amber-600">
            {lowLoading ? '—' : (lowStock?.length ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">need restocking</p>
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
          <p className="text-xs text-slate-500">Total Monitored Batches</p>
          <p className="mt-1 text-3xl font-bold text-slate-800">
            {batchLoading ? '—' : (batches?.length ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">with expiration dates</p>
        </Card>
      </div>

      {/* Low Stock Table */}
      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">⚠️ Low Stock Ingredients</h2>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Expiration Table */}
      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">📅 Expiration Monitoring</h2>
        </div>
        {batchLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : !batches?.length ? (
          <p className="p-6 text-center text-sm text-slate-400">No batches with expiration dates tracked.</p>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches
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
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
