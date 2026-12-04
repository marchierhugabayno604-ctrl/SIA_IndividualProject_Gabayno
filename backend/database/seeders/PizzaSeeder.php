<?php

namespace Database\Seeders;

use App\Domain\Pizza\Enums\PurchaseRequestStatus;
use App\Domain\Pizza\Models\DailySaleLog;
use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\IngredientBatch;
use App\Domain\Pizza\Models\PurchaseRequest;
use App\Domain\Pizza\Models\PurchaseRequestItem;
use App\Domain\Pizza\Models\StockInRecord;
use App\Domain\Pizza\Models\Supplier;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class PizzaSeeder extends Seeder
{
    public function run(): void
    {
        // ---- Suppliers ----
        $local = Supplier::firstOrCreate(
            ['name' => 'Local Food Supplier'],
            [
                'contact_person' => 'Juan Dela Cruz',
                'contact_number' => '0917-123-4567',
                'email'          => 'local@foodsupply.ph',
                'address'        => '123 Supplier St., Las Piñas City',
                'is_active'      => true,
            ]
        );

        $dairy = Supplier::firstOrCreate(
            ['name' => 'Dairy Farm Inc.'],
            [
                'contact_person' => 'Maria Santos',
                'contact_number' => '0918-987-6543',
                'email'          => 'dairy@farmph.com',
                'address'        => '456 Dairy Road, Laguna',
                'is_active'      => true,
            ]
        );

        $flour = Supplier::firstOrCreate(
            ['name' => 'Flour Mill Co.'],
            [
                'contact_person' => 'Pedro Reyes',
                'contact_number' => '0919-555-1234',
                'email'          => 'flour@millco.ph',
                'address'        => '789 Mill Avenue, Bulacan',
                'is_active'      => true,
            ]
        );

        // ---- Ingredients ----
        $ingredients = [
            [
                'name'          => 'Mozzarella Cheese',
                'category'      => 'Dairy',
                'unit'          => 'kg',
                'current_stock' => 12,
                'minimum_stock' => 5,
                'supplier_id'   => $dairy->id,
            ],
            [
                'name'          => 'Pizza Flour',
                'category'      => 'Baking',
                'unit'          => 'kg',
                'current_stock' => 3,   // Low Stock!
                'minimum_stock' => 5,
                'supplier_id'   => $flour->id,
            ],
            [
                'name'          => 'Tomato Sauce',
                'category'      => 'Sauce',
                'unit'          => 'liters',
                'current_stock' => 8,
                'minimum_stock' => 3,
                'supplier_id'   => $local->id,
            ],
            [
                'name'          => 'Pepperoni',
                'category'      => 'Meat',
                'unit'          => 'kg',
                'current_stock' => 2,   // Low Stock!
                'minimum_stock' => 3,
                'supplier_id'   => $local->id,
            ],
            [
                'name'          => 'Bell Pepper',
                'category'      => 'Vegetables',
                'unit'          => 'kg',
                'current_stock' => 5,
                'minimum_stock' => 2,
                'supplier_id'   => $local->id,
            ],
            [
                'name'          => 'Mushroom',
                'category'      => 'Vegetables',
                'unit'          => 'kg',
                'current_stock' => 4,
                'minimum_stock' => 2,
                'supplier_id'   => $local->id,
            ],
            [
                'name'          => 'Olive Oil',
                'category'      => 'Condiments',
                'unit'          => 'liters',
                'current_stock' => 3,
                'minimum_stock' => 1,
                'supplier_id'   => $local->id,
            ],
            [
                'name'          => 'Yeast',
                'category'      => 'Baking',
                'unit'          => 'grams',
                'current_stock' => 500,
                'minimum_stock' => 200,
                'supplier_id'   => $flour->id,
            ],
            [
                'name'          => 'Salt',
                'category'      => 'Condiments',
                'unit'          => 'kg',
                'current_stock' => 2,
                'minimum_stock' => 1,
                'supplier_id'   => $local->id,
            ],
            [
                'name'          => 'Sugar',
                'category'      => 'Baking',
                'unit'          => 'kg',
                'current_stock' => 1.5,
                'minimum_stock' => 1,
                'supplier_id'   => $flour->id,
            ],
        ];

        foreach ($ingredients as $data) {
            Ingredient::firstOrCreate(['name' => $data['name']], $data + ['is_active' => true]);
        }

        // ---- Stock-In Records & Batches ----
        $admin = User::whereHas('roles', fn($q) => $q->where('name', 'admin'))->first();
        if (!$admin) {
            return;
        }

        $cheese = Ingredient::where('name', 'Mozzarella Cheese')->first();
        if ($cheese && $cheese->stockInRecords()->count() === 0) {
            StockInRecord::create([
                'ingredient_id'   => $cheese->id,
                'supplier_id'     => $dairy->id,
                'received_by'     => $admin->id,
                'quantity'        => 12,
                'expiration_date' => Carbon::today()->addDays(15),
                'batch_number'    => 'MCH-20261018',
                'notes'           => 'Initial stock',
            ]);
            IngredientBatch::create([
                'ingredient_id'      => $cheese->id,
                'quantity'           => 12,
                'remaining_quantity' => 12,
                'expiration_date'    => Carbon::today()->addDays(15),
                'batch_number'       => 'MCH-20261018',
                'received_by'        => $admin->id,
            ]);

            // A near-expiration batch
            StockInRecord::create([
                'ingredient_id'   => $cheese->id,
                'supplier_id'     => $dairy->id,
                'received_by'     => $admin->id,
                'quantity'        => 3,
                'expiration_date' => Carbon::today()->addDays(4),
                'batch_number'    => 'MCH-20261010',
                'notes'           => 'Older batch - near expiration',
            ]);
            IngredientBatch::create([
                'ingredient_id'      => $cheese->id,
                'quantity'           => 3,
                'remaining_quantity' => 3,
                'expiration_date'    => Carbon::today()->addDays(4),
                'batch_number'       => 'MCH-20261010',
                'received_by'        => $admin->id,
            ]);
        }

        // An expired batch
        $sauce = Ingredient::where('name', 'Tomato Sauce')->first();
        if ($sauce && $sauce->batches()->count() === 0) {
            IngredientBatch::create([
                'ingredient_id'      => $sauce->id,
                'quantity'           => 2,
                'remaining_quantity' => 2,
                'expiration_date'    => Carbon::today()->subDays(3),
                'batch_number'       => 'TS-OLD-001',
                'received_by'        => $admin->id,
            ]);
        }

        // ---- Sample Purchase Request (Pending) ----
        $flour_ing = Ingredient::where('name', 'Pizza Flour')->first();
        $pepperoni = Ingredient::where('name', 'Pepperoni')->first();

        if ($flour_ing && PurchaseRequest::count() === 0) {
            $pr = PurchaseRequest::create([
                'request_number' => 'PR-' . now()->format('Ymd') . '-001',
                'requested_by'   => $admin->id,
                'supplier_id'    => $flour->id,
                'status'         => PurchaseRequestStatus::Pending,
                'notes'          => 'Urgent — Pizza Flour and Pepperoni are low.',
            ]);

            PurchaseRequestItem::create([
                'purchase_request_id' => $pr->id,
                'ingredient_id'       => $flour_ing->id,
                'quantity_requested'  => 20,
                'notes'               => 'Need 20kg urgently',
            ]);

            if ($pepperoni) {
                PurchaseRequestItem::create([
                    'purchase_request_id' => $pr->id,
                    'ingredient_id'       => $pepperoni->id,
                    'quantity_requested'  => 5,
                ]);
            }
        }

        // ---- Sample Daily Sales Logs  ----
        if (DailySaleLog::count() === 0) {
            $sampleDays = [
                ['days_ago' => 4, 'cash' => 8450,  'ewallet' => 5200, 'tx' => 46, 'pizzas' => 28, 'notes' => 'Weekday closing tally reconciled with Cashier'],
                ['days_ago' => 3, 'cash' => 9120,  'ewallet' => 6380, 'tx' => 54, 'pizzas' => 34, 'notes' => 'High pizza dinner rush'],
                ['days_ago' => 2, 'cash' => 11800, 'ewallet' => 8450, 'tx' => 68, 'pizzas' => 45, 'notes' => 'Weekend shift — high mozzarella & pepperoni usage'],
                ['days_ago' => 1, 'cash' => 12400, 'ewallet' => 7920, 'tx' => 71, 'pizzas' => 48, 'notes' => 'Sunday family orders'],
                ['days_ago' => 0, 'cash' => 6850,  'ewallet' => 4650, 'tx' => 39, 'pizzas' => 24, 'notes' => 'Current day shift sales tally'],
            ];

            foreach ($sampleDays as $row) {
                DailySaleLog::create([
                    'sale_date'         => Carbon::today()->subDays($row['days_ago']),
                    'cash_sales'        => $row['cash'],
                    'ewallet_sales'     => $row['ewallet'],
                    'total_sales'       => $row['cash'] + $row['ewallet'],
                    'transaction_count' => $row['tx'],
                    'pizzas_sold'       => $row['pizzas'],
                    'recorded_by'       => $admin->id,
                    'notes'             => $row['notes'],
                ]);
            }
        }
    }
}
