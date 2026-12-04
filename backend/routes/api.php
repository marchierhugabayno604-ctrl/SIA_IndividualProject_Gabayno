<?php

use App\Http\Controllers\Api\V1\Admin\UserController;
use App\Http\Controllers\Api\V1\Auth\AuthController;
use App\Http\Controllers\Api\V1\BranchController;
use App\Http\Controllers\Api\V1\Crm\AssignmentController;
use App\Http\Controllers\Api\V1\Crm\CampaignController;
use App\Http\Controllers\Api\V1\Crm\LostCustomerController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\KpiDashboardController;
use App\Http\Controllers\Api\V1\Pizza\DailySaleController;
use App\Http\Controllers\Api\V1\Pizza\HrEmployeeController;
use App\Http\Controllers\Api\V1\Pizza\HrIntegrationFeedController;
use App\Http\Controllers\Api\V1\Pizza\IngredientController;
use App\Http\Controllers\Api\V1\Pizza\KasirkuSyncController;
use App\Http\Controllers\Api\V1\Pizza\LaracarteSyncController;
use App\Http\Controllers\Api\V1\Pizza\PurchaseRequestController;
use App\Http\Controllers\Api\V1\Pizza\ReportController;
use App\Http\Controllers\Api\V1\Pizza\StockInController;
use App\Http\Controllers\Api\V1\Pizza\StockOutController;
use App\Http\Controllers\Api\V1\Pizza\SupplierController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\SaleController;
use App\Http\Controllers\Api\V1\Store\ProductFeedController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // ---- Public ----
    Route::post('login', [AuthController::class, 'login']);
    Route::post('register', [AuthController::class, 'register']);

    // ---- Authenticated SPA (Sanctum session cookie) ----
    Route::middleware(['auth:sanctum', 'throttle:api'])->group(function () {
        Route::post('logout', [AuthController::class, 'logout']);
        Route::get('user', [AuthController::class, 'me']);

        // Reference data
        Route::get('branches', [BranchController::class, 'index']);

        // Admin: User Management
        Route::middleware('role:admin')->prefix('users')->group(function () {
            Route::get('/', [UserController::class, 'index']);
            Route::post('/', [UserController::class, 'store']);
            Route::put('/{user}', [UserController::class, 'update']);
            Route::patch('/{user}/toggle-active', [UserController::class, 'toggleActive']);
            Route::delete('/{user}', [UserController::class, 'destroy']);
        });

        // Catalog
        Route::get('products', [ProductController::class, 'index']);
        Route::get('products/{product}', [ProductController::class, 'show']);
        Route::post('products', [ProductController::class, 'store']);
        Route::put('products/{product}', [ProductController::class, 'update']);
        Route::delete('products/{product}', [ProductController::class, 'destroy']);

        // Sales
        Route::get('sales', [SaleController::class, 'index']);
        Route::post('sales', [SaleController::class, 'store']);
        Route::get('sales/{sale}', [SaleController::class, 'show']);
        Route::get('sales/{sale}/invoice', [SaleController::class, 'invoice']);

        // Customers
        Route::get('customers', [CustomerController::class, 'index']);
        Route::post('customers', [CustomerController::class, 'store']);
        Route::get('customers/{customer}', [CustomerController::class, 'show']);

        // CRM
        Route::get('crm/lost-customers', [LostCustomerController::class, 'index']);
        Route::get('crm/assignments', [AssignmentController::class, 'index']);
        Route::post('crm/customers/{customer}/assign', [AssignmentController::class, 'store']);
        Route::post('crm/campaigns', [CampaignController::class, 'store']);

        // KPI
        Route::get('kpi/dashboard', [KpiDashboardController::class, 'index']);
        Route::get('kpi/employees/{employee}', [KpiDashboardController::class, 'show']);

        // ---- Pizza Inventory (all authenticated roles) ----
        Route::prefix('pizza')->group(function () {
            Route::get('dashboard',                 [ReportController::class, 'dashboard']);
            Route::get('hr-employees',              [HrEmployeeController::class, 'index']);
            Route::get('ingredients',               [IngredientController::class, 'index']);
            Route::get('ingredients/low-stock',     [IngredientController::class, 'lowStock']);
            Route::get('ingredients/expiration',    [IngredientController::class, 'expirationStatus']);
            Route::get('suppliers',                 [SupplierController::class, 'index']);
            Route::post('stock-in',                 [StockInController::class, 'store']);
            Route::get('stock-in',                  [StockInController::class, 'index']);
            Route::post('stock-out',                [StockOutController::class, 'store']);
            Route::get('stock-out',                 [StockOutController::class, 'index']);
            Route::post('purchase-requests',        [PurchaseRequestController::class, 'store']);
            Route::get('purchase-requests',         [PurchaseRequestController::class, 'index']);
            Route::post('purchase-requests/{id}/fulfill', [PurchaseRequestController::class, 'fulfill']);
            Route::get('daily-sales',               [DailySaleController::class, 'index']);
            Route::post('daily-sales',              [DailySaleController::class, 'store']);

            // Admin only
            Route::middleware('role:admin')->group(function () {
                Route::post('ingredients',                        [IngredientController::class, 'store']);
                Route::put('ingredients/{ingredient}',           [IngredientController::class, 'update']);
                Route::delete('ingredients/{ingredient}',        [IngredientController::class, 'destroy']);
                Route::post('suppliers',                         [SupplierController::class, 'store']);
                Route::put('suppliers/{supplier}',               [SupplierController::class, 'update']);
                Route::delete('suppliers/{supplier}',            [SupplierController::class, 'destroy']);
                Route::post('purchase-requests/{id}/approve',   [PurchaseRequestController::class, 'approve']);
                Route::post('purchase-requests/{id}/reject',    [PurchaseRequestController::class, 'reject']);
                Route::delete('daily-sales/{id}',               [DailySaleController::class, 'destroy']);
                Route::get('reports/inventory',                  [ReportController::class, 'inventory']);
                Route::get('reports/stock-in',                   [ReportController::class, 'stockIn']);
                Route::get('reports/stock-out',                  [ReportController::class, 'stockOut']);
                Route::get('reports/low-stock',                  [ReportController::class, 'lowStock']);
                Route::get('reports/expiration',                 [ReportController::class, 'expiration']);
                Route::get('reports/daily-sales',                [ReportController::class, 'dailySales']);
                Route::get('kasirku/status',                     [KasirkuSyncController::class, 'status']);
                Route::post('kasirku/sync',                      [KasirkuSyncController::class, 'sync']);
                Route::post('kasirku/recipes',                   [KasirkuSyncController::class, 'storeRecipe']);
                Route::delete('kasirku/recipes/{id}',            [KasirkuSyncController::class, 'destroyRecipe']);
                Route::get('laracarte/status',                   [LaracarteSyncController::class, 'status']);
                Route::post('laracarte/sync',                    [LaracarteSyncController::class, 'sync']);
            });
        });
    });

    // ---- Third-party e-commerce feed (token ability + dedicated throttle) ----
    Route::middleware(['auth:sanctum', 'ability:store:read', 'throttle:store'])
        ->prefix('store')
        ->group(function () {
            Route::get('products', [ProductFeedController::class, 'index']);
            Route::get('products/{sku}', [ProductFeedController::class, 'show']);
        });
});

// ---- External HR System Integration Feed (read-only JSON for HR Dashboard) ----
Route::middleware('throttle:api')->prefix('integration')->group(function () {
    Route::get('sales-inventory', [HrIntegrationFeedController::class, 'summary']);
    Route::get('daily-sales',     [HrIntegrationFeedController::class, 'dailySales']);
    Route::get('staff-activity',  [HrIntegrationFeedController::class, 'staffActivity']);
    Route::get('inventory',       [HrIntegrationFeedController::class, 'inventory']);
});
