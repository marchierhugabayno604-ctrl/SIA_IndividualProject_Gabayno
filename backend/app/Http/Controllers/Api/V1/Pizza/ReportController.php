<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\IngredientBatch;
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

    public function inventory(Request $request): JsonResponse
    {
        $ingredients = Ingredient::with('supplier')
            ->where('is_active', true)
            ->get()
            ->map(fn($i) => [
                'id'            => $i->id,
                'name'          => $i->name,
                'category'      => $i->category,
                'unit'          => $i->unit,
                'current_stock' => (float) $i->current_stock,
                'minimum_stock' => (float) $i->minimum_stock,
                'supplier_name' => $i->supplier?->name,
                'stock_status'  => $i->getStockStatus()->value,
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

        $records = $query->get()->map(fn($r) => [
            'id'              => $r->id,
            'ingredient_name' => $r->ingredient?->name,
            'unit'            => $r->ingredient?->unit,
            'logged_by'       => $r->loggedBy?->name,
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
            'id'            => $i->id,
            'name'          => $i->name,
            'category'      => $i->category,
            'unit'          => $i->unit,
            'current_stock' => (float) $i->current_stock,
            'minimum_stock' => (float) $i->minimum_stock,
            'supplier_name' => $i->supplier?->name,
            'stock_status'  => $i->getStockStatus()->value,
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
