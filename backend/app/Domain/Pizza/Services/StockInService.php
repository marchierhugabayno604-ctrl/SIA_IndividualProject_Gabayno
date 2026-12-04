<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\IngredientBatch;
use App\Domain\Pizza\Models\StockInRecord;
use Illuminate\Support\Facades\DB;

class StockInService
{
    public function recordStockIn(array $data): Ingredient
    {
        return DB::transaction(function () use ($data) {
            $ingredient = Ingredient::findOrFail($data['ingredient_id']);

            // 1. Create StockInRecord
            StockInRecord::create([
                'ingredient_id'   => $ingredient->id,
                'supplier_id'     => $data['supplier_id'] ?? null,
                'received_by'     => $data['received_by'],
                'hr_employee_id'  => $data['hr_employee_id'] ?? null,
                'staff_on_duty'   => !empty($data['staff_on_duty']) ? trim((string) $data['staff_on_duty']) : null,
                'quantity'        => $data['quantity'],
                'expiration_date' => $data['expiration_date'] ?? null,
                'batch_number'    => $data['batch_number'] ?? null,
                'notes'           => $data['notes'] ?? null,
            ]);

            // 2. Create IngredientBatch
            IngredientBatch::create([
                'ingredient_id'      => $ingredient->id,
                'quantity'           => $data['quantity'],
                'remaining_quantity' => $data['quantity'],
                'expiration_date'    => $data['expiration_date'] ?? null,
                'batch_number'       => $data['batch_number'] ?? null,
                'received_by'        => $data['received_by'],
            ]);

            // 3. Increment current_stock
            $ingredient->increment('current_stock', $data['quantity']);
            $ingredient->refresh();

            return $ingredient;
        });
    }
}
