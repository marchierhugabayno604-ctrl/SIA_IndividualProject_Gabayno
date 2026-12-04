<?php

use App\Domain\Pizza\Models\Ingredient;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('external_order_syncs', function (Blueprint $table) {
            $table->id();
            $table->string('source_system', 50);
            $table->string('external_order_id', 100);
            $table->string('order_number', 100)->nullable();
            $table->string('external_branch_id', 50)->nullable();
            $table->string('external_branch_code', 50)->nullable();
            $table->string('external_branch_name', 150)->nullable();
            $table->string('order_status', 50)->nullable();
            $table->string('sync_status', 40)->default('synced'); // synced, skipped_cutoff, skipped_unmapped, failed
            $table->unsignedInteger('items_count')->default(0);
            $table->unsignedInteger('deductions_count')->default(0);
            $table->json('deductions_payload')->nullable();
            $table->json('skipped_items')->nullable();
            $table->json('raw_order_payload')->nullable();
            $table->text('error_message')->nullable();
            $table->foreignId('synced_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('synced_at')->nullable();
            $table->timestamps();

            $table->unique(['source_system', 'external_order_id'], 'uq_external_order_syncs_source_order');
            $table->index(['source_system', 'sync_status']);
        });

        Schema::create('external_product_recipes', function (Blueprint $table) {
            $table->id();
            $table->string('source_system', 50)->default('kasirku');
            $table->string('product_name', 255);
            $table->foreignId('ingredient_id')->constrained('ingredients')->cascadeOnDelete();
            $table->decimal('quantity_per_unit', 10, 2);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['source_system', 'product_name', 'ingredient_id'], 'uq_external_product_recipes');
        });

        // Seed initial verified recipe for Kasirku sample product
        $beans = Ingredient::whereRaw('LOWER(name) = ?', ['signature espresso beans'])->first();
        $milk  = Ingredient::whereRaw('LOWER(name) = ?', ['fresh whole milk'])->first();
        $now   = now();

        if ($beans) {
            DB::table('external_product_recipes')->updateOrInsert(
                [
                    'source_system' => 'kasirku',
                    'product_name'  => 'Belgian Dark Chocolate Mocha',
                    'ingredient_id' => $beans->id,
                ],
                [
                    'quantity_per_unit' => 18,
                    'is_active'         => true,
                    'created_at'        => $now,
                    'updated_at'        => $now,
                ],
            );
        }

        if ($milk) {
            DB::table('external_product_recipes')->updateOrInsert(
                [
                    'source_system' => 'kasirku',
                    'product_name'  => 'Belgian Dark Chocolate Mocha',
                    'ingredient_id' => $milk->id,
                ],
                [
                    'quantity_per_unit' => 150,
                    'is_active'         => true,
                    'created_at'        => $now,
                    'updated_at'        => $now,
                ],
            );
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('external_product_recipes');
        Schema::dropIfExists('external_order_syncs');
    }
};
