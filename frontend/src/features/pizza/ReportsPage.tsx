import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useIngredients, useReport } from './api';
import type { ExpirationStatus } from './types';

type ReportType = 'inventory' | 'daily-sales' | 'stock-in' | 'stock-out' | 'low-stock' | 'expiration';

const TABS: { key: ReportType; label: string }[] = [
  { key: 'inventory', label: '📦 Current Inventory' },
  { key: 'daily-sales', label: '💵 Daily Sales' },
  { key: 'stock-in', label: '📥 Stock-In Report' },
  { key: 'stock-out', label: '📤 Stock-Out Report' },
  { key: 'low-stock', label: '⚠️ Low-Stock Report' },
  { key: 'expiration', label: '📅 Expiration Report' },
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
function phpMoney(val: number) {
  return `₱${Number(val || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function ReportsPage() {
  const [tab, setTab] = useState<ReportType>('inventory');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [ingredientId, setIngredientId] = useState('');
  const [reason, setReason] = useState('');

  const { data: ingredients } = useIngredients();
  const params: Record<string, string> = {};
  if (dateFrom && (tab === 'stock-in' || tab === 'stock-out' || tab === 'daily-sales')) params.date_from = dateFrom;
  if (dateTo && (tab === 'stock-in' || tab === 'stock-out' || tab === 'daily-sales')) params.date_to = dateTo;
  if (ingredientId && (tab === 'stock-in' || tab === 'stock-out')) params.ingredient_id = ingredientId;
  if (reason && tab === 'stock-out') params.reason = reason;

  const { data, isLoading } = useReport(tab, params);
  const rows = data?.data ?? [];

  function handlePrint() {
    window.print();
  }

  function handleExportCsv() {
    if (!rows.length) return;
    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.join(','),
      ...rows.map((r: any) =>
        headers
          .map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`)
          .join(','),
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brew-and-bake-${tab}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const dailySalesTotal = tab === 'daily-sales'
    ? rows.reduce((acc: number, r: any) => acc + Number(r.total_sales || 0), 0)
    : 0;
  const dailyCashTotal = tab === 'daily-sales'
    ? rows.reduce((acc: number, r: any) => acc + Number(r.cash_sales || 0), 0)
    : 0;
  const dailyEwalletTotal = tab === 'daily-sales'
    ? rows.reduce((acc: number, r: any) => acc + Number(r.ewallet_sales || 0), 0)
    : 0;

  return (
    <div className="space-y-4 p-6">
      {/* Print-only Header */}
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
        <h2 className="text-lg font-bold text-slate-900">Brew &amp; Bake Café and Pizzeria — Sales &amp; Inventory Report</h2>
        <p className="text-xs text-slate-600">
          Report: {TABS.find((t) => t.key === tab)?.label} · Generated: {new Date().toLocaleString()}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">📋 Sales &amp; Inventory Reports</h1>
          <p className="text-xs text-slate-500">Brew &amp; Bake Café and Pizzeria — printable and CSV-exportable management reports</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={handleExportCsv} disabled={!rows.length}>
            ⬇️ Export CSV
          </Button>
          <Button size="sm" variant="secondary" onClick={handlePrint}>🖨️ Print</Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${tab === t.key
              ? 'bg-orange-500 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 print:hidden">
        {(tab === 'stock-in' || tab === 'stock-out' || tab === 'daily-sales') && (
          <>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">From:</label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-36" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">To:</label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-36" />
            </div>
          </>
        )}
        {(tab === 'stock-in' || tab === 'stock-out') && (
          <select
            value={ingredientId}
            onChange={(e) => setIngredientId(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">All Ingredients</option>
            {ingredients?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        )}
        {tab === 'stock-out' && (
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">All Reasons</option>
            <option value="usage">Kitchen Usage</option>
            <option value="waste">Waste / Spoilage</option>
            <option value="expired">Expired / Disposal</option>
          </select>
        )}
      </div>

      {/* Daily Sales Summary Strip */}
      {tab === 'daily-sales' && rows.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <Card className="p-3">
            <p className="text-xs text-slate-500">Total Cash Sales</p>
            <p className="text-lg font-bold text-slate-800">{phpMoney(dailyCashTotal)}</p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-slate-500">Total E-Wallet Sales</p>
            <p className="text-lg font-bold text-blue-600">{phpMoney(dailyEwalletTotal)}</p>
          </Card>
          <Card className="p-3">
            <p className="text-xs text-slate-500">Grand Total Sales</p>
            <p className="text-lg font-bold text-emerald-600">{phpMoney(dailySalesTotal)}</p>
          </Card>
        </div>
      )}

      {/* Stock-Out Summary Strip */}
      {tab === 'stock-out' && rows.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs">
          <Badge tone="blue">Kitchen Usage: {rows.filter((r: any) => r.reason === 'usage').length} logs</Badge>
          <Badge tone="amber">Waste / Spoilage: {rows.filter((r: any) => r.reason === 'waste').length} logs</Badge>
          <Badge tone="red">Expired / Disposal: {rows.filter((r: any) => r.reason === 'expired').length} logs</Badge>
        </div>
      )}

      {/* Table */}
      <Card>
        {isLoading ? (
          <div className="flex justify-center p-8"><Spinner className="h-6 w-6" /></div>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">No data available.</p>
        ) : (
          <div className="overflow-x-auto">
            {(tab === 'inventory' || tab === 'low-stock') && (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Ingredient</th>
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

            {tab === 'daily-sales' && (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Date</th>
                    <th className="px-4 py-2 text-right">Cash Sales</th>
                    <th className="px-4 py-2 text-right">E-Wallet Sales</th>
                    <th className="px-4 py-2 text-right">Total Sales</th>
                    <th className="px-4 py-2 text-right">Transactions</th>
                    <th className="px-4 py-2 text-right">Pizzas Sold</th>
                    <th className="px-4 py-2 text-left">Staff / Cashier on Duty</th>
                    <th className="px-4 py-2 text-left">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{r.sale_date}</td>
                      <td className="px-4 py-2 text-right font-mono">{phpMoney(r.cash_sales)}</td>
                      <td className="px-4 py-2 text-right font-mono text-blue-600">{phpMoney(r.ewallet_sales)}</td>
                      <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-700">{phpMoney(r.total_sales)}</td>
                      <td className="px-4 py-2 text-right">{r.transaction_count}</td>
                      <td className="px-4 py-2 text-right">{r.pizzas_sold}</td>
                      <td className="px-4 py-2 text-slate-700">{r.staff_on_duty ?? '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{r.recorded_by ?? '—'}</td>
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
                    <th className="px-4 py-2 text-left">Batch #</th>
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
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{r.batch_number ?? '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{r.staff_on_duty ?? r.received_by}</td>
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
                    <th className="px-4 py-2 text-left">Notes</th>
                    <th className="px-4 py-2 text-left">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{r.ingredient_name}</td>
                      <td className="px-4 py-2 text-right font-mono text-red-600">-{r.quantity} {r.unit}</td>
                      <td className="px-4 py-2">
                        <Badge tone={r.reason === 'usage' ? 'blue' : r.reason === 'waste' ? 'amber' : 'red'}>
                          {r.reason}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 text-slate-500">{r.staff_on_duty ?? r.logged_by}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">{r.notes ?? '—'}</td>
                      <td className="px-4 py-2 text-slate-500">{r.created_at}</td>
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
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-medium">{r.ingredient_name}</td>
                      <td className="px-4 py-2 font-mono text-xs text-slate-500">{r.batch_number ?? '—'}</td>
                      <td className="px-4 py-2 text-right font-mono">{r.remaining_quantity} {r.unit}</td>
                      <td className="px-4 py-2 text-slate-700">{r.expiration_date ?? '—'}</td>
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
