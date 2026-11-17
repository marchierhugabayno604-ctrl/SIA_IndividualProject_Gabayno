<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\StockOutRecord;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockOutService
{
    public function recordStockOut(array $data): Ingredient
    {
        return DB::transaction(function () use ($data) {
            $ingredient = Ingredient::findOrFail($data['ingredient_id']);

            // Validate sufficient stock
            if ($ingredient->current_stock < $data['quantity']) {
                throw ValidationException::withMessages([
                    'quantity' => [
                        "Insufficient stock. Available: {$ingredient->current_stock} {$ingredient->unit}."
                    ],
                ]);
            }

            // Create StockOutRecord
            StockOutRecord::create([
                'ingredient_id' => $ingredient->id,
                'logged_by'     => $data['logged_by'],
                'quantity'      => $data['quantity'],
                'reason'        => $data['reason'] ?? 'usage',
                'notes'         => $data['notes'] ?? null,
            ]);

            // Decrement current_stock
            $ingredient->decrement('current_stock', $data['quantity']);
            $ingredient->refresh();

            return $ingredient;
        });
    }
}
