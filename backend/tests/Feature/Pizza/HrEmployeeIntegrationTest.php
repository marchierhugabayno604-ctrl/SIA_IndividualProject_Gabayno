<?php

use App\Domain\Pizza\Models\Ingredient;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

beforeEach(fn () => seedRoles());

it('fetches and sanitizes live employees from the external HR API', function () {
    Http::fake([
        'http://18.219.244.186/api/employees' => Http::response([
            'status' => 'success',
            'count'  => 3,
            'data'   => [
                [
                    'id'                => 5,
                    'firstname'         => 'Paolo',
                    'lastname'          => 'Mendoza',
                    'designation'       => 'Branch Cashier',
                    'official_email'    => 'paolo.mendoza@mindoropackpour.com',
                    'contact_no'        => '09171000003',
                    'branch_id'         => '1',
                    'employment_status' => 'permanent',
                    'is_active'         => 1,
                    'status'            => 1,
                    'deleted_at'        => null,
                    'password'          => '$2y$10$secretHashShouldNeverLeak',
                    'gross_salary'      => 19050,
                ],
                [
                    'id'         => 99,
                    'firstname'  => 'Inactive',
                    'lastname'   => 'Staff',
                    'is_active'  => 0,
                    'status'     => 0,
                    'deleted_at' => null,
                ],
                [
                    'id'         => 100,
                    'firstname'  => 'Deleted',
                    'lastname'   => 'Staff',
                    'is_active'  => 1,
                    'status'     => 1,
                    'deleted_at' => '2026-11-21 10:00:00',
                ],
            ],
        ], 200),
    ]);

    $employee = User::factory()->create();
    $employee->assignRole('employee');
    Sanctum::actingAs($employee);

    $response = $this->getJson('/api/v1/pizza/hr-employees');

    $response->assertOk()
        ->assertJsonPath('status', 'success')
        ->assertJsonPath('count', 1)
        ->assertJsonPath('data.0.id', 5)
        ->assertJsonPath('data.0.full_name', 'Paolo Mendoza')
        ->assertJsonPath('data.0.designation', 'Branch Cashier')
        ->assertJsonMissingPath('data.0.password')
        ->assertJsonMissingPath('data.0.gross_salary');
});

it('returns 502 with a clear error message when the HR API fails', function () {
    Http::fake([
        'http://18.219.244.186/api/employees' => Http::response(['message' => 'Server Error'], 500),
    ]);

    $employee = User::factory()->create();
    $employee->assignRole('employee');
    Sanctum::actingAs($employee);

    $this->getJson('/api/v1/pizza/hr-employees')
        ->assertStatus(502)
        ->assertJsonPath('status', 'error')
        ->assertJsonPath('data', []);
});

it('persists staff on duty on daily sales, stock-in, and stock-out records', function () {
    $user = User::factory()->create();
    $user->assignRole('admin');
    Sanctum::actingAs($user);

    // Daily sales with HR cashier on duty
    $this->postJson('/api/v1/pizza/daily-sales', [
        'sale_date'         => '2026-11-30',
        'cash_sales'        => 3500,
        'ewallet_sales'     => 1500,
        'transaction_count' => 25,
        'pizzas_sold'       => 30,
        'hr_employee_id'    => 5,
        'staff_on_duty'     => 'Paolo Mendoza',
        'notes'             => 'Closing shift',
    ])
        ->assertCreated()
        ->assertJsonPath('data.hr_employee_id', 5)
        ->assertJsonPath('data.staff_on_duty', 'Paolo Mendoza');

    $ingredient = Ingredient::create([
        'name'          => 'Mozzarella Cheese',
        'category'      => 'Dairy',
        'unit'          => 'kg',
        'current_stock' => 10,
        'minimum_stock' => 3,
        'is_active'     => true,
    ]);

    // Stock-in with HR staff on duty
    $this->postJson('/api/v1/pizza/stock-in', [
        'ingredient_id'  => $ingredient->id,
        'quantity'       => 5,
        'hr_employee_id' => 10,
        'staff_on_duty'  => 'Grace Torres',
    ])->assertCreated();

    $this->getJson('/api/v1/pizza/stock-in')
        ->assertOk()
        ->assertJsonPath('data.0.hr_employee_id', 10)
        ->assertJsonPath('data.0.staff_on_duty', 'Grace Torres');

    // Stock-out with HR staff on duty
    $this->postJson('/api/v1/pizza/stock-out', [
        'ingredient_id'  => $ingredient->id,
        'quantity'       => 2,
        'reason'         => 'usage',
        'hr_employee_id' => 6,
        'staff_on_duty'  => 'Cristina Garcia',
    ])->assertCreated();

    $this->getJson('/api/v1/pizza/stock-out')
        ->assertOk()
        ->assertJsonPath('data.0.hr_employee_id', 6)
        ->assertJsonPath('data.0.staff_on_duty', 'Cristina Garcia');

    // Public read-only integration feed for HR dashboard
    $this->getJson('/api/integration/sales-inventory')
        ->assertOk()
        ->assertJsonPath('status', 'success')
        ->assertJsonPath('summary.total_daily_sales_logs', 1);

    $this->getJson('/api/integration/staff-activity?hr_employee_id=5')
        ->assertOk()
        ->assertJsonPath('count', 1)
        ->assertJsonPath('data.0.staff_on_duty', 'Paolo Mendoza')
        ->assertJsonPath('data.0.total_sales_handled', 5000);
});
