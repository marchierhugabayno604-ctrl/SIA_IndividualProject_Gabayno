<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\IngredientBatch;
use App\Domain\Pizza\Models\StockOutRecord;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockOutService
{
    public function recordStockOut(array $data): Ingredient
    {
        return DB::transaction(function () use ($data) {
            $ingredient = Ingredient::lockForUpdate()->findOrFail($data['ingredient_id']);
            $qty        = (float) $data['quantity'];

            // Validate sufficient stock
            if ((float) $ingredient->current_stock < $qty) {
                throw ValidationException::withMessages([
                    'quantity' => [
                        "Insufficient stock. Available: {$ingredient->current_stock} {$ingredient->unit}."
                    ],
                ]);
            }

            // Deduct from specific batch (e.g., disposing an expired batch) or FEFO order
            $remainingToDeduct = $qty;
            if (!empty($data['batch_id'])) {
                $batch = IngredientBatch::where('ingredient_id', $ingredient->id)
                    ->lockForUpdate()
                    ->findOrFail($data['batch_id']);

                $deduct = min((float) $batch->remaining_quantity, $remainingToDeduct);
                if ($deduct > 0) {
                    $batch->decrement('remaining_quantity', $deduct);
                    $remainingToDeduct = round($remainingToDeduct - $deduct, 2);
                }
            }

            if ($remainingToDeduct > 0) {
                $batches = IngredientBatch::where('ingredient_id', $ingredient->id)
                    ->where('remaining_quantity', '>', 0)
                    ->orderByRaw('CASE WHEN expiration_date IS NULL THEN 1 ELSE 0 END')
                    ->orderBy('expiration_date')
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                foreach ($batches as $batch) {
                    if ($remainingToDeduct <= 0) {
                        break;
                    }
                    $deduct = min((float) $batch->remaining_quantity, $remainingToDeduct);
                    if ($deduct > 0) {
                        $batch->decrement('remaining_quantity', $deduct);
                        $remainingToDeduct = round($remainingToDeduct - $deduct, 2);
                    }
                }
            }

            // Create StockOutRecord
            StockOutRecord::create([
                'ingredient_id'  => $ingredient->id,
                'logged_by'      => $data['logged_by'],
                'hr_employee_id' => $data['hr_employee_id'] ?? null,
                'staff_on_duty'  => !empty($data['staff_on_duty']) ? trim((string) $data['staff_on_duty']) : null,
                'quantity'       => $qty,
                'reason'         => $data['reason'] ?? 'usage',
                'notes'          => $data['notes'] ?? null,
            ]);

            // Decrement current_stock
            $ingredient->decrement('current_stock', $qty);
            $ingredient->refresh();

            return $ingredient;
        });
    }
}
