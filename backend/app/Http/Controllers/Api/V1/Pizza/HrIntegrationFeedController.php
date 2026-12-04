<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Enums\PurchaseRequestStatus;
use App\Domain\Pizza\Models\DailySaleLog;
use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\PurchaseRequest;
use App\Domain\Pizza\Models\StockInRecord;
use App\Domain\Pizza\Models\StockOutRecord;
use App\Domain\Support\Models\Branch;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class HrIntegrationFeedController extends Controller
{
    /**
     * Combined Sales & Inventory dashboard summary + staff activity feed
     * for the external HR System dashboard.
     */
    public function summary(): JsonResponse
    {
        $today = Carbon::today();

        $todaySales = DailySaleLog::whereDate('sale_date', $today)->get();
        $weekSales  = DailySaleLog::whereDate('sale_date', '>=', $today->copy()->subDays(6))->get();

        $ingredients     = Ingredient::with('supplier')->where('is_active', true)->orderBy('name')->get();
        $lowStockItems   = $ingredients->filter(fn (Ingredient $i) => $i->isLowStock())->values();
        $outOfStockCount = $ingredients->filter(fn (Ingredient $i) => (float) $i->current_stock <= 0)->count();

        $recentDailySales = DailySaleLog::with('recordedBy')
            ->orderByDesc('sale_date')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (DailySaleLog $log) => $this->formatDailySale($log))
            ->values();

        $recentStockIns = StockInRecord::with(['ingredient', 'supplier', 'receivedBy'])
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(fn (StockInRecord $r) => [
                'id'              => $r->id,
                'ingredient_name' => $r->ingredient?->name,
                'unit'            => $r->ingredient?->unit,
                'supplier_name'   => $r->supplier?->name,
                'quantity'        => (float) $r->quantity,
                'batch_number'    => $r->batch_number,
                'expiration_date' => $r->expiration_date?->format('Y-m-d'),
                'hr_employee_id'  => $r->hr_employee_id,
                'staff_on_duty'   => $r->staff_on_duty ?? $r->receivedBy?->name,
                'created_at'      => $r->created_at?->toISOString(),
            ])
            ->values();

        $recentStockOuts = StockOutRecord::with(['ingredient', 'loggedBy'])
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(fn (StockOutRecord $r) => [
                'id'              => $r->id,
                'ingredient_name' => $r->ingredient?->name,
                'unit'            => $r->ingredient?->unit,
                'quantity'        => (float) $r->quantity,
                'reason'          => $r->reason,
                'hr_employee_id'  => $r->hr_employee_id,
                'staff_on_duty'   => $r->staff_on_duty ?? $r->loggedBy?->name,
                'notes'           => $r->notes,
                'created_at'      => $r->created_at?->toISOString(),
            ])
            ->values();

        return response()->json([
            'status'    => 'success',
            'system'    => "Lot's Pizza Sales & Inventory",
            'synced_at' => now()->toISOString(),
            'summary'   => [
                'today_total_sales'         => (float) $todaySales->sum('total_sales'),
                'today_cash_sales'          => (float) $todaySales->sum('cash_sales'),
                'today_ewallet_sales'       => (float) $todaySales->sum('ewallet_sales'),
                'today_transactions'        => (int) $todaySales->sum('transaction_count'),
                'today_pizzas_sold'         => (int) $todaySales->sum('pizzas_sold'),
                'week_total_sales'          => (float) $weekSales->sum('total_sales'),
                'total_daily_sales_logs'    => DailySaleLog::count(),
                'total_ingredients'         => $ingredients->count(),
                'low_stock_count'           => $lowStockItems->count(),
                'out_of_stock_count'        => $outOfStockCount,
                'pending_purchase_requests' => PurchaseRequest::where('status', PurchaseRequestStatus::Pending)->count(),
                'total_stock_in_records'    => StockInRecord::count(),
                'total_stock_out_records'   => StockOutRecord::count(),
            ],
            'staff_activity'        => $this->buildStaffActivity(),
            'recent_daily_sales'    => $recentDailySales,
            'recent_stock_ins'      => $recentStockIns,
            'recent_stock_outs'     => $recentStockOuts,
            'low_stock_ingredients' => $lowStockItems->map(fn (Ingredient $i) => $this->formatIngredient($i))->values(),
        ]);
    }

    /**
     * Daily sales list (supports optional ?hr_employee_id=, ?date_from=, ?date_to=).
     */
    public function dailySales(Request $request): JsonResponse
    {
        $query = DailySaleLog::with('recordedBy')
            ->orderByDesc('sale_date')
            ->orderByDesc('id');

        if ($empId = $request->get('hr_employee_id')) {
            $query->where('hr_employee_id', (int) $empId);
        }
        if ($from = $request->get('date_from')) {
            $query->whereDate('sale_date', '>=', $from);
        }
        if ($to = $request->get('date_to')) {
            $query->whereDate('sale_date', '<=', $to);
        }

        $rows = $query->limit(100)->get()->map(fn (DailySaleLog $log) => $this->formatDailySale($log))->values();

        return response()->json([
            'status'    => 'success',
            'count'     => $rows->count(),
            'synced_at' => now()->toISOString(),
            'data'      => $rows,
        ]);
    }

    /**
     * Per-HR-employee activity breakdown across Daily Sales, Stock-In, and Stock-Out.
     */
    public function staffActivity(Request $request): JsonResponse
    {
        $empFilter = $request->get('hr_employee_id');
        $activity  = $this->buildStaffActivity($empFilter ? (int) $empFilter : null);

        return response()->json([
            'status'    => 'success',
            'count'     => count($activity),
            'synced_at' => now()->toISOString(),
            'data'      => $activity,
        ]);
    }

    /**
     * Active inventory list with current stock levels, low-stock flags, and branch info.
     * Supports optional ?branch_id= and ?category= query filters.
     */
    public function inventory(Request $request): JsonResponse
    {
        $branch = $this->resolvePrimaryBranch();
        $branchFilter = $request->query('branch_id');

        if ($branchFilter !== null && $branchFilter !== '' && (int) $branchFilter !== $branch['id']) {
            return response()->json([
                'status'    => 'success',
                'branch'    => $branch,
                'count'     => 0,
                'synced_at' => now()->toISOString(),
                'data'      => [],
            ]);
        }

        $query = Ingredient::with('supplier')
            ->where('is_active', true)
            ->orderBy('name');

        if ($category = $request->query('category')) {
            $query->where('category', $category);
        }

        $items = $query->get()
            ->map(fn (Ingredient $i) => $this->formatIngredient($i, $branch))
            ->values();

        return response()->json([
            'status'    => 'success',
            'branch'    => $branch,
            'count'     => $items->count(),
            'synced_at' => now()->toISOString(),
            'data'      => $items,
        ]);
    }

    private function formatDailySale(DailySaleLog $log): array
    {
        return [
            'id'                => $log->id,
            'sale_date'         => $log->sale_date?->format('Y-m-d'),
            'cash_sales'        => (float) $log->cash_sales,
            'ewallet_sales'     => (float) $log->ewallet_sales,
            'total_sales'       => (float) $log->total_sales,
            'transaction_count' => (int) $log->transaction_count,
            'pizzas_sold'       => (int) $log->pizzas_sold,
            'hr_employee_id'    => $log->hr_employee_id,
            'staff_on_duty'     => $log->staff_on_duty,
            'recorded_by'       => $log->recordedBy?->name,
            'notes'             => $log->notes,
            'created_at'        => $log->created_at?->toISOString(),
        ];
    }

    private function formatIngredient(Ingredient $i, ?array $branch = null): array
    {
        $branch ??= $this->resolvePrimaryBranch();

        return [
            'id'                 => $i->id,
            'name'               => $i->name,
            'category'           => $i->category,
            'unit'               => $i->unit,
            'current_stock'      => (float) $i->current_stock,
            'minimum_stock'      => (float) $i->minimum_stock,
            'stock_status'       => $i->getStockStatus()->value,
            'stock_status_label' => $i->getStockStatus()->label(),
            'is_low_stock'       => $i->isLowStock(),
            'supplier_name'      => $i->supplier?->name,
            'branch_id'          => $branch['id'],
            'branch_code'        => $branch['code'],
            'branch_name'        => $branch['name'],
        ];
    }

    /**
     * Resolve the active primary store branch for Brew & Bake Café and Pizzeria.
     *
     * @return array{id: int, code: string, name: string}
     */
    private function resolvePrimaryBranch(): array
    {
        $branch = Branch::where('code', 'BR-MAIN')->first() ?? Branch::orderBy('id')->first();

        return [
            'id'   => $branch ? (int) $branch->id : 1,
            'code' => $branch ? (string) $branch->code : 'BR-MAIN',
            'name' => $branch ? (string) $branch->name : 'Main Store',
        ];
    }

    /**
     * Aggregate Sales, Stock-In, and Stock-Out metrics per HR employee.
     *
     * @return array<int, array<string, mixed>>
     */
    private function buildStaffActivity(?int $hrEmployeeId = null): array
    {
        $bucket = [];

        $ensure = function (int $id, ?string $name) use (&$bucket): void {
            if (!isset($bucket[$id])) {
                $bucket[$id] = [
                    'hr_employee_id'      => $id,
                    'staff_on_duty'       => $name ?? "Employee #{$id}",
                    'sales_shifts_logged' => 0,
                    'total_sales_handled' => 0.0,
                    'total_transactions'  => 0,
                    'total_pizzas_sold'   => 0,
                    'stock_in_count'      => 0,
                    'stock_out_count'     => 0,
                    'last_activity_at'    => null,
                ];
            } elseif ($name && $bucket[$id]['staff_on_duty'] === "Employee #{$id}") {
                $bucket[$id]['staff_on_duty'] = $name;
            }
        };

        $updateLast = function (int $id, ?string $iso) use (&$bucket): void {
            if ($iso && (!$bucket[$id]['last_activity_at'] || $iso > $bucket[$id]['last_activity_at'])) {
                $bucket[$id]['last_activity_at'] = $iso;
            }
        };

        $salesQuery = DailySaleLog::whereNotNull('hr_employee_id');
        $inQuery    = StockInRecord::whereNotNull('hr_employee_id');
        $outQuery   = StockOutRecord::whereNotNull('hr_employee_id');

        if ($hrEmployeeId !== null) {
            $salesQuery->where('hr_employee_id', $hrEmployeeId);
            $inQuery->where('hr_employee_id', $hrEmployeeId);
            $outQuery->where('hr_employee_id', $hrEmployeeId);
        }

        foreach ($salesQuery->get() as $row) {
            $id = (int) $row->hr_employee_id;
            $ensure($id, $row->staff_on_duty);
            $bucket[$id]['sales_shifts_logged']++;
            $bucket[$id]['total_sales_handled'] = round($bucket[$id]['total_sales_handled'] + (float) $row->total_sales, 2);
            $bucket[$id]['total_transactions']  += (int) $row->transaction_count;
            $bucket[$id]['total_pizzas_sold']   += (int) $row->pizzas_sold;
            $updateLast($id, $row->created_at?->toISOString());
        }

        foreach ($inQuery->get() as $row) {
            $id = (int) $row->hr_employee_id;
            $ensure($id, $row->staff_on_duty);
            $bucket[$id]['stock_in_count']++;
            $updateLast($id, $row->created_at?->toISOString());
        }

        foreach ($outQuery->get() as $row) {
            $id = (int) $row->hr_employee_id;
            $ensure($id, $row->staff_on_duty);
            $bucket[$id]['stock_out_count']++;
            $updateLast($id, $row->created_at?->toISOString());
        }

        usort($bucket, fn ($a, $b) => strcmp((string) ($b['last_activity_at'] ?? ''), (string) ($a['last_activity_at'] ?? '')));

        return array_values($bucket);
    }
}
