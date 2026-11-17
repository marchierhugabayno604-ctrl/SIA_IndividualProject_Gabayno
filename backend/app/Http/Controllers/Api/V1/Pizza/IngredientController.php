<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Services\IngredientService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class IngredientController extends Controller
{
    public function __construct(private IngredientService $service) {}

    public function index(Request $request): JsonResponse
    {
        $query = Ingredient::with('supplier')->where('is_active', true);

        if ($search = $request->get('search')) {
            $query->where('name', 'like', "%{$search}%");
        }
        if ($category = $request->get('category')) {
            $query->where('category', $category);
        }

        $ingredients = $query->orderBy('name')->get()->map(function (Ingredient $i) {
            return $this->formatIngredient($i);
        });

        return response()->json(['data' => $ingredients]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name'          => 'required|string|max:255',
            'category'      => 'nullable|string|max:100',
            'unit'          => 'required|string|max:50',
            'current_stock' => 'required|numeric|min:0',
            'minimum_stock' => 'required|numeric|min:0',
            'supplier_id'   => 'nullable|exists:suppliers,id',
        ]);

        $ingredient = Ingredient::create($data + ['is_active' => true]);
        return response()->json(['data' => $this->formatIngredient($ingredient->load('supplier'))], 201);
    }

    public function update(Request $request, Ingredient $ingredient): JsonResponse
    {
        $data = $request->validate([
            'name'          => 'sometimes|string|max:255',
            'category'      => 'nullable|string|max:100',
            'unit'          => 'sometimes|string|max:50',
            'current_stock' => 'sometimes|numeric|min:0',
            'minimum_stock' => 'sometimes|numeric|min:0',
            'supplier_id'   => 'nullable|exists:suppliers,id',
            'is_active'     => 'sometimes|boolean',
        ]);

        $ingredient->update($data);
        return response()->json(['data' => $this->formatIngredient($ingredient->load('supplier'))]);
    }

    public function destroy(Ingredient $ingredient): JsonResponse
    {
        $ingredient->update(['is_active' => false]);
        return response()->json(['message' => 'Ingredient deactivated.']);
    }

    public function lowStock(): JsonResponse
    {
        $ingredients = $this->service->getLowStockIngredients()->map(fn($i) => $this->formatIngredient($i));
        return response()->json(['data' => $ingredients]);
    }

    public function expirationStatus(): JsonResponse
    {
        $batches = $this->service->getAllBatchesWithStatus()->map(function ($batch) {
            return [
                'id'                     => $batch->id,
                'ingredient_id'          => $batch->ingredient_id,
                'ingredient_name'        => $batch->ingredient?->name,
                'unit'                   => $batch->ingredient?->unit,
                'quantity'               => $batch->quantity,
                'remaining_quantity'     => $batch->remaining_quantity,
                'expiration_date'        => $batch->expiration_date?->format('Y-m-d'),
                'batch_number'           => $batch->batch_number,
                'expiration_status'      => $batch->expiration_status,
                'expiration_status_label' => $batch->expiration_status_label,
            ];
        });
        return response()->json(['data' => $batches]);
    }

    private function formatIngredient(Ingredient $i): array
    {
        return [
            'id'            => $i->id,
            'name'          => $i->name,
            'category'      => $i->category,
            'unit'          => $i->unit,
            'current_stock' => (float) $i->current_stock,
            'minimum_stock' => (float) $i->minimum_stock,
            'is_active'     => $i->is_active,
            'supplier_id'   => $i->supplier_id,
            'supplier_name' => $i->supplier?->name,
            'stock_status'  => $i->getStockStatus()->value,
            'stock_status_label' => $i->getStockStatus()->label(),
            'is_low_stock'  => $i->isLowStock(),
            'created_at'    => $i->created_at?->toISOString(),
        ];
    }
}
