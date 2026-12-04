import { useHrEmployees } from './api';
import type { HrEmployee } from './types';

interface StaffOnDutySelectProps {
  label?: string;
  value: number | null;
  onChange: (employee: HrEmployee | null) => void;
  error?: string;
  placeholder?: string;
}

export function StaffOnDutySelect({
  label = 'Staff / Cashier on Duty (HR Sync)',
  value,
  onChange,
  error,
  placeholder = '— Select Staff / Cashier on Duty —',
}: StaffOnDutySelectProps) {
  const { data, isLoading, isFetching, isError, refetch } = useHrEmployees();
  const employees = data?.data ?? [];

  function handleSelectChange(raw: string) {
    if (!raw) {
      onChange(null);
      return;
    }
    const id = Number(raw);
    const match = employees.find((e) => e.id === id) ?? null;
    onChange(match);
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-700">{label}</label>
        <div className="flex items-center gap-2">
          {!isLoading && !isError && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              HR Live ({employees.length})
            </span>
          )}
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="text-[11px] font-medium text-orange-600 hover:underline disabled:opacity-50"
            title="Sync latest employees from HR API"
          >
            {isFetching ? 'Syncing…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      <select
        value={value ?? ''}
        onChange={(e) => handleSelectChange(e.target.value)}
        disabled={isLoading}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-400"
      >
        <option value="">
          {isLoading ? 'Loading HR staff list…' : placeholder}
        </option>
        {employees.map((emp) => (
          <option key={emp.id} value={emp.id}>
            {emp.full_name}
            {emp.designation ? ` — ${emp.designation}` : ''}
          </option>
        ))}
      </select>

      {error && <p className="text-xs text-red-600">{error}</p>}

      {isError && (
        <div className="flex items-center justify-between rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
          <span>Could not sync HR employee list.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="font-semibold underline hover:text-amber-900"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
