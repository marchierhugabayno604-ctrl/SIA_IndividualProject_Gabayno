<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Enums\PurchaseRequestStatus;
use App\Domain\Pizza\Models\DailySaleLog;
use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\PurchaseRequest;
use App\Domain\Pizza\Models\StockInRecord;
use App\Domain\Pizza\Models\StockOutRecord;
use App\Domain\Pizza\Services\IngredientService;
use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(private IngredientService $service) {}

    public function dashboard(): JsonResponse
    {
        $activeIngredients = Ingredient::where('is_active', true)->get();
        $lowStockCount     = $activeIngredients->filter(fn ($i) => (float) $i->current_stock > 0 && (float) $i->current_stock <= (float) $i->minimum_stock)->count();
        $outOfStockCount   = $activeIngredients->filter(fn ($i) => (float) $i->current_stock <= 0)->count();

        $nearExpiry = $this->service->getNearExpirationBatches();
        $expired    = $this->service->getExpiredBatches();

        $pendingPrCount  = PurchaseRequest::where('status', PurchaseRequestStatus::Pending)->count();
        $approvedPrCount = PurchaseRequest::where('status', PurchaseRequestStatus::Approved)->count();

        $today      = Carbon::today();
        $todaySales = DailySaleLog::whereDate('sale_date', $today)->get();
        $weekSales  = DailySaleLog::whereDate('sale_date', '>=', $today->copy()->subDays(6))->get();

        $weekStockOuts = StockOutRecord::where('created_at', '>=', $today->copy()->subDays(6))->get();

        $recentStockIns = StockInRecord::with(['ingredient', 'supplier', 'receivedBy'])
            ->orderByDesc('created_at')
            ->limit(5)
            ->get()
            ->map(fn ($r) => [
                'id'              => $r->id,
                'ingredient_name' => $r->ingredient?->name,
                'unit'            => $r->ingredient?->unit,
                'supplier_name'   => $r->supplier?->name,
                'received_by'     => $r->receivedBy?->name,
                'hr_employee_id'  => $r->hr_employee_id,
                'staff_on_duty'   => $r->staff_on_duty,
                'quantity'        => (float) $r->quantity,
                'batch_number'    => $r->batch_number,
                'expiration_date' => $r->expiration_date?->format('Y-m-d'),
                'created_at'      => $r->created_at?->toISOString(),
            ]);

        $recentStockOuts = StockOutRecord::with(['ingredient', 'loggedBy'])
            ->orderByDesc('created_at')
            ->limit(5)
            ->get()
            ->map(fn ($r) => [
                'id'              => $r->id,
                'ingredient_name' => $r->ingredient?->name,
                'unit'            => $r->ingredient?->unit,
                'logged_by'       => $r->loggedBy?->name,
                'hr_employee_id'  => $r->hr_employee_id,
                'staff_on_duty'   => $r->staff_on_duty,
                'quantity'        => (float) $r->quantity,
                'reason'          => $r->reason,
                'notes'           => $r->notes,
                'created_at'      => $r->created_at?->toISOString(),
            ]);

        return response()->json([
            'data' => [
                'total_ingredients'     => $activeIngredients->count(),
                'low_stock_count'       => $lowStockCount + $outOfStockCount,
                'out_of_stock_count'    => $outOfStockCount,
                'near_expiration_count' => $nearExpiry->count(),
                'expired_count'         => $expired->count(),
                'pending_pr_count'      => $pendingPrCount,
                'approved_pr_count'     => $approvedPrCount,
                'today_sales_total'     => (float) $todaySales->sum('total_sales'),
                'today_cash_sales'      => (float) $todaySales->sum('cash_sales'),
                'today_ewallet_sales'   => (float) $todaySales->sum('ewallet_sales'),
                'today_transactions'    => (int) $todaySales->sum('transaction_count'),
                'today_pizzas_sold'     => (int) $todaySales->sum('pizzas_sold'),
                'week_sales_total'      => (float) $weekSales->sum('total_sales'),
                'stock_out_summary'     => [
                    'usage_count'   => $weekStockOuts->where('reason', 'usage')->count(),
                    'waste_count'   => $weekStockOuts->where('reason', 'waste')->count(),
                    'expired_count' => $weekStockOuts->where('reason', 'expired')->count(),
                ],
                'recent_stock_ins'      => $recentStockIns,
                'recent_stock_outs'     => $recentStockOuts,
            ],
        ]);
    }

    public function inventory(Request $request): JsonResponse
    {
        $ingredients = Ingredient::with('supplier')
            ->where('is_active', true)
            ->get()
            ->map(fn($i) => [
                'id'                 => $i->id,
                'name'               => $i->name,
                'category'           => $i->category,
                'unit'               => $i->unit,
                'current_stock'      => (float) $i->current_stock,
                'minimum_stock'      => (float) $i->minimum_stock,
                'supplier_name'      => $i->supplier?->name,
                'stock_status'       => $i->getStockStatus()->value,
                'stock_status_label' => $i->getStockStatus()->label(),
            ]);

        return response()->json(['data' => $ingredients]);
    }

    public function stockIn(Request $request): JsonResponse
    {
        $query = StockInRecord::with(['ingredient', 'supplier', 'receivedBy'])
            ->orderByDesc('created_at');

        $this->applyFilters($query, $request);

        $records = $query->get()->map(fn($r) => [
            'id'              => $r->id,
            'ingredient_name' => $r->ingredient?->name,
            'unit'            => $r->ingredient?->unit,
            'supplier_name'   => $r->supplier?->name,
            'received_by'     => $r->receivedBy?->name,
            'staff_on_duty'   => $r->staff_on_duty,
            'quantity'        => (float) $r->quantity,
            'expiration_date' => $r->expiration_date?->format('Y-m-d'),
            'batch_number'    => $r->batch_number,
            'created_at'      => $r->created_at?->format('Y-m-d H:i'),
        ]);

        return response()->json(['data' => $records]);
    }

    public function stockOut(Request $request): JsonResponse
    {
        $query = StockOutRecord::with(['ingredient', 'loggedBy'])
            ->orderByDesc('created_at');

        $this->applyFilters($query, $request);
        if ($reason = $request->get('reason')) {
            $query->where('reason', $reason);
        }

        $records = $query->get()->map(fn($r) => [
            'id'              => $r->id,
            'ingredient_name' => $r->ingredient?->name,
            'unit'            => $r->ingredient?->unit,
            'logged_by'       => $r->loggedBy?->name,
            'staff_on_duty'   => $r->staff_on_duty,
            'quantity'        => (float) $r->quantity,
            'reason'          => $r->reason,
            'notes'           => $r->notes,
            'created_at'      => $r->created_at?->format('Y-m-d H:i'),
        ]);

        return response()->json(['data' => $records]);
    }

    public function lowStock(): JsonResponse
    {
        $ingredients = $this->service->getLowStockIngredients()->map(fn($i) => [
            'id'                 => $i->id,
            'name'               => $i->name,
            'category'           => $i->category,
            'unit'               => $i->unit,
            'current_stock'      => (float) $i->current_stock,
            'minimum_stock'      => (float) $i->minimum_stock,
            'supplier_name'      => $i->supplier?->name,
            'stock_status'       => $i->getStockStatus()->value,
            'stock_status_label' => $i->getStockStatus()->label(),
        ]);

        return response()->json(['data' => $ingredients]);
    }

    public function expiration(Request $request): JsonResponse
    {
        $batches = $this->service->getAllBatchesWithStatus()->map(fn($b) => [
            'id'                      => $b->id,
            'ingredient_name'         => $b->ingredient?->name,
            'unit'                    => $b->ingredient?->unit,
            'quantity'                => (float) $b->quantity,
            'remaining_quantity'      => (float) $b->remaining_quantity,
            'expiration_date'         => $b->expiration_date?->format('Y-m-d'),
            'batch_number'            => $b->batch_number,
            'expiration_status'       => $b->expiration_status,
            'expiration_status_label' => $b->expiration_status_label,
        ]);

        return response()->json(['data' => $batches]);
    }

    public function dailySales(Request $request): JsonResponse
    {
        $query = DailySaleLog::with('recordedBy')
            ->orderByDesc('sale_date')
            ->orderByDesc('id');

        if ($from = $request->get('date_from')) {
            $query->whereDate('sale_date', '>=', $from);
        }
        if ($to = $request->get('date_to')) {
            $query->whereDate('sale_date', '<=', $to);
        }

        $rows = $query->get()->map(fn (DailySaleLog $r) => [
            'id'                => $r->id,
            'sale_date'         => $r->sale_date?->format('Y-m-d'),
            'cash_sales'        => (float) $r->cash_sales,
            'ewallet_sales'     => (float) $r->ewallet_sales,
            'total_sales'       => (float) $r->total_sales,
            'transaction_count' => (int) $r->transaction_count,
            'pizzas_sold'       => (int) $r->pizzas_sold,
            'recorded_by'       => $r->recordedBy?->name,
            'staff_on_duty'     => $r->staff_on_duty,
            'notes'             => $r->notes,
        ]);

        return response()->json(['data' => $rows]);
    }

    private function applyFilters($query, Request $request): void
    {
        if ($from = $request->get('date_from')) {
            $query->whereDate('created_at', '>=', $from);
        }
        if ($to = $request->get('date_to')) {
            $query->whereDate('created_at', '<=', $to);
        }
        if ($ingredientId = $request->get('ingredient_id')) {
            $query->where('ingredient_id', $ingredientId);
        }
    }
}
