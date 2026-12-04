<?php

use App\Domain\Pizza\Models\ExternalOrderSync;
use App\Domain\Pizza\Models\Ingredient;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => seedRoles());

it('skips historical orders, previews deductions in dry-run, and deducts once idempotently in live mode', function () {
    config([
        'services.kasirku.url'          => 'https://52.62.97.124/api/v1/ordering/orders/completed',
        'services.kasirku.token'        => 'test-kasirku-token',
        'services.kasirku.min_order_id' => 6,
        'services.kasirku.dry_run'      => true,
    ]);

    Http::fake([
        'https://52.62.97.124/api/v1/ordering/orders/completed*' => Http::response([
            'success' => true,
            'data'    => [
                'data' => [
                    [
                        'id'           => 6,
                        'order_number' => 'BON-261201-005',
                        'branch'       => ['id' => 1, 'name' => 'Bongabong Main Branch', 'code' => 'BON'],
                        'status'       => 'completed',
                        'order_status' => 'completed',
                        'items'        => [
                            ['product_id' => 'p1', 'product_name' => 'Belgian Dark Chocolate Mocha', 'quantity' => 1],
                        ],
                    ],
                    [
                        'id'           => 7,
                        'order_number' => 'BON-261203-001',
                        'branch'       => ['id' => 1, 'name' => 'Bongabong Main Branch', 'code' => 'BON'],
                        'status'       => 'completed',
                        'order_status' => 'completed',
                        'items'        => [
                            ['product_id' => 'p1', 'product_name' => 'Belgian Dark Chocolate Mocha', 'quantity' => 2],
                            ['product_id' => 'p2', 'product_name' => 'Unmapped Pastry', 'quantity' => 1],
                        ],
                    ],
                ],
                'current_page' => 1,
                'per_page'     => 25,
                'total'        => 2,
            ],
        ], 200),
    ]);

    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    $beansBefore = (float) Ingredient::where('name', 'Signature Espresso Beans')->value('current_stock');
    $milkBefore  = (float) Ingredient::where('name', 'Fresh Whole Milk')->value('current_stock');

    // 1. Dry-run preview — no stock mutated
    $dryRes = $this->postJson('/api/v1/pizza/kasirku/sync', ['dry_run' => true]);
    $dryRes->assertOk()
        ->assertJsonPath('data.mode', 'dry_run')
        ->assertJsonPath('data.skipped_historical', 1)
        ->assertJsonPath('data.processed_orders', 1)
        ->assertJsonPath('data.total_deductions', 2);

    expect((float) Ingredient::where('name', 'Signature Espresso Beans')->value('current_stock'))->toBe($beansBefore);
    expect((float) Ingredient::where('name', 'Fresh Whole Milk')->value('current_stock'))->toBe($milkBefore);
    expect(ExternalOrderSync::count())->toBe(0);

    // 2. Live sync — deducts order #7 (2x18g = 36g beans, 2x150ml = 300ml milk), skips #6 & unmapped pastry
    $liveRes = $this->postJson('/api/v1/pizza/kasirku/sync', ['dry_run' => false]);
    $liveRes->assertOk()
        ->assertJsonPath('data.mode', 'live')
        ->assertJsonPath('data.skipped_historical', 1)
        ->assertJsonPath('data.processed_orders', 1)
        ->assertJsonPath('data.total_deductions', 2);

    expect((float) Ingredient::where('name', 'Signature Espresso Beans')->value('current_stock'))->toBe($beansBefore - 36.0);
    expect((float) Ingredient::where('name', 'Fresh Whole Milk')->value('current_stock'))->toBe($milkBefore - 300.0);
    expect(ExternalOrderSync::where('source_system', 'kasirku')->where('external_order_id', '7')->exists())->toBeTrue();

    // 3. Repeat live sync — order #7 is already_synced, ZERO double-deduction!
    $repeatRes = $this->postJson('/api/v1/pizza/kasirku/sync', ['dry_run' => false]);
    $repeatRes->assertOk()
        ->assertJsonPath('data.already_synced', 1)
        ->assertJsonPath('data.skipped_historical', 1)
        ->assertJsonPath('data.processed_orders', 0)
        ->assertJsonPath('data.total_deductions', 0);

    expect((float) Ingredient::where('name', 'Signature Espresso Beans')->value('current_stock'))->toBe($beansBefore - 36.0);
    expect((float) Ingredient::where('name', 'Fresh Whole Milk')->value('current_stock'))->toBe($milkBefore - 300.0);
});
