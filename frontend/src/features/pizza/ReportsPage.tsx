import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useIngredients, useReport } from './api';
import type { ExpirationStatus } from './types';

type ReportType = 'inventory' | 'stock-in' | 'stock-out' | 'low-stock' | 'expiration';

const TABS: { key: ReportType; label: string }[] = [
  { key: 'inventory',   label: '📦 Current Inventory' },
  { key: 'stock-in',    label: '📥 Stock-In Report' },
  { key: 'stock-out',   label: '📤 Stock-Out Report' },
  { key: 'low-stock',   label: '⚠️ Low-Stock Report' },
  { key: 'expiration',  label: '📅 Expiration Report' },
];

function expiryTone(s: ExpirationStatus) {
  if (s === 'expired') return 'red' as const;
  if (s === 'near_expiration') return 'amber' as const;
  return 'green' as const;
}
function stockTone(s: string) {
  if (s === 'out_of_stock') return 'red' as const;
  if (s === 'low_stock') return 'amber' as const;
  return 'green' as const;
}

export function ReportsPage() {
  const [tab, setTab] = useState<ReportType>('inventory');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [ingredientId, setIngredientId] = useState('');

  const { data: ingredients } = useIngredients();
  const params: Record<string, string> = {};
  if (dateFrom) params.date_from = dateFrom;
  if (dateTo) params.date_to = dateTo;
  if (ingredientId) params.ingredient_id = ingredientId;

  const { data, isLoading } = useReport(tab, params);
  const rows = data?.data ?? [];

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">📋 Inventory Reports</h1>
        <Button size="sm" variant="secondary" onClick={handlePrint}>🖨️ Print</Button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t.key
                ? 'bg-brand-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        {(tab === 'stock-in' || tab === 'stock-out') && (
          <>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">From:</label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">To:</label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36" />
            </div>
            <select
              value={ingredientId}
              onChange={(e) => setIngredientId(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="">All Ingredients</option>
              {ingredients?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </>
        )}
      </div>

      {/* Table */}
      <Card>
        {isLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">No data available.</p>
        ) : (
          <div className="overflow-x-auto">
            {tab === 'inventory' && (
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{r.name}</td>
                      <td className="px-4 py-2 text-slate-500">{r.category ?? '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{r.unit}</td>
                      <td className="px-4 py-2 text-right font-mono">{r.current_stock}</td>
                      <td className="px-4 py-2 text-right font-mono text-slate-400">{r.minimum_stock}</td>
                      <td className="px-4 py-2"><Badge tone={stockTone(r.stock_status)}>{r.stock_status_label}</Badge></td>
                      <td className="px-4 py-2 text-slate-500">{r.supplier_name ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === 'stock-in' && (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Ingredient</th>
                    <th className="px-4 py-2 text-right">Quantity</th>
                    <th className="px-4 py-2 text-left">Supplier</th>
                    <th className="px-4 py-2 text-left">Received By</th>
                    <th className="px-4 py-2 text-left">Expiration</th>
                    <th className="px-4 py-2 text-left">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{r.ingredient_name}</td>
                      <td className="px-4 py-2 text-right font-mono text-green-700">+{r.quantity} {r.unit}</td>
                      <td className="px-4 py-2 text-slate-500">{r.supplier_name ?? '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{r.received_by}</td>
                      <td className="px-4 py-2 text-slate-500">{r.expiration_date ?? '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{r.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === 'stock-out' && (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Ingredient</th>
                    <th className="px-4 py-2 text-right">Quantity</th>
                    <th className="px-4 py-2 text-left">Reason</th>
                    <th className="px-4 py-2 text-left">Logged By</th>
                    <th className="px-4 py-2 text-left">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{r.ingredient_name}</td>
                      <td className="px-4 py-2 text-right font-mono text-red-600">-{r.quantity} {r.unit}</td>
                      <td className="px-4 py-2"><Badge tone={r.reason === 'usage' ? 'blue' : r.reason === 'waste' ? 'amber' : 'red'}>{r.reason}</Badge></td>
                      <td className="px-4 py-2 text-slate-500">{r.logged_by}</td>
                      <td className="px-4 py-2 text-slate-500">{r.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {(tab === 'low-stock') && (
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
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50 bg-amber-50/40">
                      <td className="px-4 py-2 font-medium">{r.name}</td>
                      <td className="px-4 py-2 text-slate-500">{r.category ?? '—'}</td>
                      <td className="px-4 py-2 text-right font-mono text-amber-700">{r.current_stock} {r.unit}</td>
                      <td className="px-4 py-2 text-right font-mono text-slate-400">{r.minimum_stock} {r.unit}</td>
                      <td className="px-4 py-2"><Badge tone={stockTone(r.stock_status)}>{r.stock_status_label}</Badge></td>
                      <td className="px-4 py-2 text-slate-500">{r.supplier_name ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === 'expiration' && (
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
                  {rows
                    .sort((a: any, b: any) => {
                      const o = { expired: 0, near_expiration: 1, good: 2 };
                      return (o[a.expiration_status as ExpirationStatus] ?? 3) - (o[b.expiration_status as ExpirationStatus] ?? 3);
                    })
                    .map((r: any) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2 font-medium">{r.ingredient_name}</td>
                        <td className="px-4 py-2 font-mono text-xs text-slate-500">{r.batch_number ?? '—'}</td>
                        <td className="px-4 py-2 text-right font-mono">{r.remaining_quantity} {r.unit}</td>
                        <td className="px-4 py-2">{r.expiration_date ?? '—'}</td>
                        <td className="px-4 py-2">
                          <Badge tone={expiryTone(r.expiration_status)}>{r.expiration_status_label}</Badge>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
