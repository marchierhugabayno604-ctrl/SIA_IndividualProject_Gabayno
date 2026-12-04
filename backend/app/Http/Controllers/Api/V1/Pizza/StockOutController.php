<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\StockOutRecord;
use App\Domain\Pizza\Services\StockOutService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockOutController extends Controller
{
    public function __construct(private StockOutService $service) {}

    public function index(Request $request): JsonResponse
    {
        $query = StockOutRecord::with(['ingredient', 'loggedBy'])
            ->orderByDesc('created_at');

        if ($ingredientId = $request->get('ingredient_id')) {
            $query->where('ingredient_id', $ingredientId);
        }
        if ($reason = $request->get('reason')) {
            $query->where('reason', $reason);
        }
        if ($from = $request->get('date_from')) {
            $query->whereDate('created_at', '>=', $from);
        }
        if ($to = $request->get('date_to')) {
            $query->whereDate('created_at', '<=', $to);
        }

        $records = $query->paginate(20)->through(fn($r) => $this->format($r));
        return response()->json($records);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'ingredient_id'  => 'required|exists:ingredients,id',
            'batch_id'       => 'nullable|exists:ingredient_batches,id',
            'quantity'       => 'required|numeric|min:0.01',
            'reason'         => 'required|in:usage,waste,expired',
            'hr_employee_id' => 'nullable|integer|min:1',
            'staff_on_duty'  => 'nullable|string|max:255',
            'notes'          => 'nullable|string',
        ]);

        $data['logged_by'] = $request->user()->id;
        $ingredient = $this->service->recordStockOut($data);

        return response()->json([
            'message'    => 'Stock-out recorded successfully.',
            'ingredient' => [
                'id'            => $ingredient->id,
                'name'          => $ingredient->name,
                'current_stock' => (float) $ingredient->current_stock,
                'unit'          => $ingredient->unit,
                'stock_status'  => $ingredient->getStockStatus()->value,
            ],
        ], 201);
    }

    private function format(StockOutRecord $r): array
    {
        return [
            'id'              => $r->id,
            'ingredient_id'   => $r->ingredient_id,
            'ingredient_name' => $r->ingredient?->name,
            'unit'            => $r->ingredient?->unit,
            'logged_by'       => $r->loggedBy?->name,
            'hr_employee_id'  => $r->hr_employee_id,
            'staff_on_duty'   => $r->staff_on_duty,
            'quantity'        => (float) $r->quantity,
            'reason'          => $r->reason,
            'notes'           => $r->notes,
            'created_at'      => $r->created_at?->toISOString(),
        ];
    }
}
