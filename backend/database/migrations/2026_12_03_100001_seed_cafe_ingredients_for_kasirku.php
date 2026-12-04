<?php

use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\IngredientBatch;
use App\Domain\Pizza\Models\Supplier;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $dairySupplier = Supplier::where('name', 'Dairy Farm Inc.')->first();
        $localSupplier = Supplier::where('name', 'Local Food Supplier')->first();

        $cafeItems = [
            [
                'name'            => 'Signature Espresso Beans',
                'category'        => 'Coffee / Café',
                'unit'            => 'g',
                'current_stock'   => 5000,
                'minimum_stock'   => 1000,
                'supplier_id'     => $localSupplier?->id,
                'batch_number'    => 'CAF-ESP-001',
                'expiration_days' => 90,
            ],
            [
                'name'            => 'Fresh Whole Milk',
                'category'        => 'Coffee / Café',
                'unit'            => 'ml',
                'current_stock'   => 10000,
                'minimum_stock'   => 2000,
                'supplier_id'     => $dairySupplier?->id,
                'batch_number'    => 'CAF-MLK-001',
                'expiration_days' => 14,
            ],
        ];

        foreach ($cafeItems as $item) {
            $existing = Ingredient::whereRaw('LOWER(name) = ?', [strtolower($item['name'])])->first();
            if ($existing) {
                if (!$existing->is_active) {
                    $existing->update(['is_active' => true]);
                }
                continue;
            }

            $ingredient = Ingredient::create([
                'name'          => $item['name'],
                'category'      => $item['category'],
                'unit'          => $item['unit'],
                'current_stock' => $item['current_stock'],
                'minimum_stock' => $item['minimum_stock'],
                'supplier_id'   => $item['supplier_id'],
                'is_active'     => true,
            ]);

            IngredientBatch::create([
                'ingredient_id'      => $ingredient->id,
                'quantity'           => $item['current_stock'],
                'remaining_quantity' => $item['current_stock'],
                'expiration_date'    => now()->addDays($item['expiration_days'])->format('Y-m-d'),
                'batch_number'       => $item['batch_number'],
                'received_by'        => null,
            ]);
        }
    }

    public function down(): void
    {
        Ingredient::whereIn('name', ['Signature Espresso Beans', 'Fresh Whole Milk'])->delete();
    }
};
