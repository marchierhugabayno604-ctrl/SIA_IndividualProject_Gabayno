<?php

use App\Domain\Pizza\Models\DailySaleLog;
use App\Domain\Pizza\Models\ExternalOrderSync;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => seedRoles());

it('previews Laracarte POS transactions in dry-run and records Cash/E-Wallet sales idempotently in live mode', function () {
    config([
        'services.laracarte.url'                => 'http://18.219.244.186:8080/api/v1/transactions',
        'services.laracarte.token'              => 'test-laracarte-token',
        'services.laracarte.min_transaction_id' => 0,
        'services.laracarte.dry_run'            => true,
    ]);

    Http::fake([
        'http://18.219.244.186:8080/api/v1/transactions*' => Http::response([
            'data' => [
                [
                    'id'              => 101,
                    'customer_name'   => 'Walk-in Customer',
                    'order_type'      => 'takeout',
                    'status'          => 'paid',
                    'total_price'     => 350.00,
                    'payment_method'  => 'GCash',
                    'amount_tendered' => 350.00,
                    'change_due'      => 0.00,
                    'created_at'      => '2026-12-03T10:30:45Z',
                ],
                [
                    'id'              => 102,
                    'customer_name'   => 'Walk-in Customer',
                    'order_type'      => 'takeout',
                    'status'          => 'completed',
                    'total_price'     => 520.00,
                    'payment_method'  => 'Cash',
                    'amount_tendered' => 600.00,
                    'change_due'      => 80.00,
                    'created_at'      => '2026-12-03T11:15:22Z',
                ],
            ],
        ], 200),
    ]);

    $admin = User::factory()->create();
    $admin->assignRole('admin');
    Sanctum::actingAs($admin);

    // 1. Dry-run preview — no DB rows written
    $this->postJson('/api/v1/pizza/laracarte/sync', ['dry_run' => true])
        ->assertOk()
        ->assertJsonPath('data.mode', 'dry_run')
        ->assertJsonPath('data.processed_transactions', 2)
        ->assertJsonPath('data.total_cash_sales', 520)
        ->assertJsonPath('data.total_ewallet_sales', 350)
        ->assertJsonPath('data.total_sales', 870);

    expect(DailySaleLog::count())->toBe(0);
    expect(ExternalOrderSync::count())->toBe(0);

    // 2. Live sync — inserts both transactions cleanly
    $this->postJson('/api/v1/pizza/laracarte/sync', ['dry_run' => false])
        ->assertOk()
        ->assertJsonPath('data.mode', 'live')
        ->assertJsonPath('data.processed_transactions', 2)
        ->assertJsonPath('data.total_sales', 870);

    expect(DailySaleLog::count())->toBe(2);
    expect(ExternalOrderSync::where('source_system', 'laracarte')->count())->toBe(2);

    // 3. Re-sync — both already_synced, zero duplicates
    $this->postJson('/api/v1/pizza/laracarte/sync', ['dry_run' => false])
        ->assertOk()
        ->assertJsonPath('data.already_synced', 2)
        ->assertJsonPath('data.processed_transactions', 0);

    expect(DailySaleLog::count())->toBe(2);
});
