<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\StockInRecord;
use App\Domain\Pizza\Services\StockInService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StockInController extends Controller
{
    public function __construct(private StockInService $service) {}

    public function index(Request $request): JsonResponse
    {
        $query = StockInRecord::with(['ingredient', 'supplier', 'receivedBy'])
            ->orderByDesc('created_at');

        if ($ingredientId = $request->get('ingredient_id')) {
            $query->where('ingredient_id', $ingredientId);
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
            'ingredient_id'   => 'required|exists:ingredients,id',
            'supplier_id'     => 'nullable|exists:suppliers,id',
            'quantity'        => 'required|numeric|min:0.01',
            'expiration_date' => 'nullable|date',
            'batch_number'    => 'nullable|string|max:100',
            'hr_employee_id'  => 'nullable|integer|min:1',
            'staff_on_duty'   => 'nullable|string|max:255',
            'notes'           => 'nullable|string',
        ]);

        $data['received_by'] = $request->user()->id;
        $ingredient = $this->service->recordStockIn($data);

        return response()->json([
            'message'    => 'Stock-in recorded successfully.',
            'ingredient' => [
                'id'            => $ingredient->id,
                'name'          => $ingredient->name,
                'current_stock' => (float) $ingredient->current_stock,
                'unit'          => $ingredient->unit,
                'stock_status'  => $ingredient->getStockStatus()->value,
            ],
        ], 201);
    }

    private function format(StockInRecord $r): array
    {
        return [
            'id'              => $r->id,
            'ingredient_id'   => $r->ingredient_id,
            'ingredient_name' => $r->ingredient?->name,
            'unit'            => $r->ingredient?->unit,
            'supplier_name'   => $r->supplier?->name,
            'received_by'     => $r->receivedBy?->name,
            'hr_employee_id'  => $r->hr_employee_id,
            'staff_on_duty'   => $r->staff_on_duty,
            'quantity'        => (float) $r->quantity,
            'expiration_date' => $r->expiration_date?->format('Y-m-d'),
            'batch_number'    => $r->batch_number,
            'notes'           => $r->notes,
            'created_at'      => $r->created_at?->toISOString(),
        ];
    }
}
