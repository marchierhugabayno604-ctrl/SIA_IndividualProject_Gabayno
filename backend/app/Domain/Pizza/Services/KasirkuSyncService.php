<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Models\ExternalOrderSync;
use App\Domain\Pizza\Models\ExternalProductRecipe;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class KasirkuSyncService
{
    public const SOURCE_SYSTEM = 'kasirku';

    public function __construct(private StockOutService $stockOutService) {}

    /**
     * Fetch completed orders from Kasirku API and either preview deductions (dry_run=true)
     * or apply duplicate-safe FEFO stock deductions (dry_run=false).
     *
     * @return array<string, mixed>
     */
    public function syncCompletedOrders(
        bool $dryRun = true,
        ?int $triggeredByUserId = null,
        ?int $minOrderIdOverride = null,
    ): array {
        $url         = (string) config('services.kasirku.url', 'https://52.62.97.124/api/v1/ordering/orders/completed');
        $token       = trim((string) config('services.kasirku.token', ''));
        $timeout     = (int) config('services.kasirku.timeout', 10);
        $verifySsl   = (bool) config('services.kasirku.verify_ssl', false);
        $minOrderId  = $minOrderIdOverride ?? (int) config('services.kasirku.min_order_id', 6);
        $syncStartAt = config('services.kasirku.sync_start_at');
        $cutoffCarbon = $syncStartAt ? Carbon::parse((string) $syncStartAt) : null;

        if ($token === '') {
            throw new RuntimeException('Kasirku API Bearer token is not configured yet (set KASIRKU_API_TOKEN in backend/.env).');
        }

        $orders = $this->fetchAllPages($url, $token, $timeout, $verifySsl);

        // Load all active recipes keyed by lowercase product_name
        $recipesByName = ExternalProductRecipe::with('ingredient')
            ->where('source_system', self::SOURCE_SYSTEM)
            ->where('is_active', true)
            ->get()
            ->groupBy(fn (ExternalProductRecipe $r) => strtolower(trim($r->product_name)));

        $actorId = $triggeredByUserId
            ?? User::role('admin')->value('id')
            ?? User::orderBy('id')->value('id');

        $summary = [
            'mode'                => $dryRun ? 'dry_run' : 'live',
            'source_system'       => self::SOURCE_SYSTEM,
            'source_url'          => $url,
            'min_order_id_cutoff' => $minOrderId,
            'sync_start_at'       => $cutoffCarbon?->toISOString(),
            'total_fetched'       => count($orders),
            'already_synced'      => 0,
            'skipped_historical'  => 0,
            'processed_orders'    => 0,
            'failed_orders'       => 0,
            'total_deductions'    => 0,
            'orders'              => [],
            'synced_at'           => now()->toISOString(),
        ];

        foreach ($orders as $order) {
            if (!is_array($order) || !isset($order['id'])) {
                continue;
            }

            $extOrderId  = (string) $order['id'];
            $numericId   = is_numeric($order['id']) ? (int) $order['id'] : null;
            $orderNumber = isset($order['order_number']) ? (string) $order['order_number'] : null;
            $orderStatus = (string) ($order['order_status'] ?? $order['status'] ?? '');
            $branch      = is_array($order['branch'] ?? null) ? $order['branch'] : [];
            $branchId    = isset($branch['id']) ? (string) $branch['id'] : null;
            $branchCode  = isset($branch['code']) ? (string) $branch['code'] : null;
            $branchName  = isset($branch['name']) ? (string) $branch['name'] : null;

            // Only process completed orders
            if ($orderStatus !== '' && strtolower($orderStatus) !== 'completed') {
                continue;
            }

            // 1. Idempotency check: skip if already tracked in external_order_syncs
            $alreadyExists = ExternalOrderSync::where('source_system', self::SOURCE_SYSTEM)
                ->where('external_order_id', $extOrderId)
                ->exists();

            if ($alreadyExists) {
                $summary['already_synced']++;
                $summary['orders'][] = [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'branch'            => $branchName ?? $branchCode,
                    'action'            => 'already_synced',
                    'deductions'        => [],
                    'skipped_items'     => [],
                ];
                continue;
            }

            // 2. Historical cutoff check (prevents deducting pre-cutover orders)
            $isBeforeIdCutoff = $numericId !== null && $numericId <= $minOrderId;
            $orderTimestamp   = $order['completed_at'] ?? $order['updated_at'] ?? $order['created_at'] ?? null;
            $isBeforeDateCutoff = $cutoffCarbon !== null
                && $orderTimestamp
                && Carbon::parse((string) $orderTimestamp)->lt($cutoffCarbon);

            if ($isBeforeIdCutoff || $isBeforeDateCutoff) {
                $summary['skipped_historical']++;
                $summary['orders'][] = [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'branch'            => $branchName ?? $branchCode,
                    'action'            => 'skipped_historical_cutoff',
                    'reason'            => $isBeforeIdCutoff
                        ? "Order ID {$extOrderId} <= cutoff ({$minOrderId})"
                        : "Order timestamp before sync_start_at ({$cutoffCarbon?->toISOString()})",
                    'deductions'        => [],
                    'skipped_items'     => [],
                ];
                continue;
            }

            // 3. Calculate planned ingredient deductions via product recipes
            $items         = is_array($order['items'] ?? null) ? $order['items'] : [];
            $planned       = [];
            $skippedItems  = [];

            foreach ($items as $item) {
                if (!is_array($item)) {
                    continue;
                }
                $productName = trim((string) ($item['product_name'] ?? $item['name'] ?? ''));
                $qty         = max(0, (float) ($item['quantity'] ?? 0));
                if ($productName === '' || $qty <= 0) {
                    continue;
                }

                $matchedRecipes = $recipesByName->get(strtolower($productName));
                if (!$matchedRecipes || $matchedRecipes->isEmpty()) {
                    $skippedItems[] = [
                        'product_id'   => $item['product_id'] ?? null,
                        'product_name' => $productName,
                        'quantity'     => $qty,
                        'reason'       => 'no_recipe_mapping',
                    ];
                    continue;
                }

                foreach ($matchedRecipes as $recipe) {
                    $ingredient = $recipe->ingredient;
                    if (!$ingredient || !$ingredient->is_active) {
                        $skippedItems[] = [
                            'product_name' => $productName,
                            'quantity'     => $qty,
                            'reason'       => 'ingredient_inactive_or_missing',
                        ];
                        continue;
                    }

                    $deductQty = round((float) $recipe->quantity_per_unit * $qty, 2);
                    if ($deductQty <= 0) {
                        continue;
                    }

                    $planned[] = [
                        'ingredient_id'   => $ingredient->id,
                        'ingredient_name' => $ingredient->name,
                        'unit'            => $ingredient->unit,
                        'current_stock'   => (float) $ingredient->current_stock,
                        'deduct_quantity' => $deductQty,
                        'projected_stock' => round((float) $ingredient->current_stock - $deductQty, 2),
                        'product_name'    => $productName,
                        'item_quantity'   => $qty,
                    ];
                }
            }

            // 4. Dry-run preview — do NOT mutate stock or database
            if ($dryRun) {
                $summary['processed_orders']++;
                $summary['total_deductions'] += count($planned);
                $summary['orders'][] = [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'branch'            => $branchName ?? $branchCode,
                    'action'            => count($planned) > 0 ? 'would_deduct' : 'would_skip_unmapped',
                    'deductions'        => $planned,
                    'skipped_items'     => $skippedItems,
                ];
                continue;
            }

            // 5. Live transactional deduction with database-enforced idempotency
            try {
                $result = DB::transaction(function () use (
                    $extOrderId,
                    $orderNumber,
                    $branchId,
                    $branchCode,
                    $branchName,
                    $orderStatus,
                    $items,
                    $planned,
                    $skippedItems,
                    $order,
                    $actorId,
                ) {
                    // Reserve unique (source_system, external_order_id) inside the transaction first
                    $syncRecord = ExternalOrderSync::create([
                        'source_system'        => self::SOURCE_SYSTEM,
                        'external_order_id'    => $extOrderId,
                        'order_number'         => $orderNumber,
                        'external_branch_id'   => $branchId,
                        'external_branch_code' => $branchCode,
                        'external_branch_name' => $branchName,
                        'order_status'         => $orderStatus ?: 'completed',
                        'sync_status'          => count($planned) > 0 ? 'synced' : 'skipped_unmapped',
                        'items_count'          => count($items),
                        'deductions_count'     => count($planned),
                        'deductions_payload'   => $planned,
                        'skipped_items'        => $skippedItems,
                        'raw_order_payload'    => $order,
                        'synced_by'            => $actorId,
                        'synced_at'            => now(),
                    ]);

                    $branchTag = trim(($branchName ?? '') . ($branchCode ? " ({$branchCode})" : ''));
                    $orderTag  = $orderNumber ? "{$orderNumber} (#{$extOrderId})" : "#{$extOrderId}";

                    foreach ($planned as $d) {
                        $this->stockOutService->recordStockOut([
                            'ingredient_id' => $d['ingredient_id'],
                            'logged_by'     => $actorId,
                            'staff_on_duty' => 'Kasirku Auto-Sync',
                            'quantity'      => $d['deduct_quantity'],
                            'reason'        => 'usage',
                            'notes'         => "Kasirku Order {$orderTag}"
                                . ($branchTag !== '' ? " · Branch: {$branchTag}" : '')
                                . " · {$d['product_name']} x{$d['item_quantity']}",
                        ]);
                    }

                    return $syncRecord;
                });

                $summary['processed_orders']++;
                $summary['total_deductions'] += count($planned);
                $summary['orders'][] = [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'branch'            => $branchName ?? $branchCode,
                    'action'            => $result->sync_status,
                    'deductions'        => $planned,
                    'skipped_items'     => $skippedItems,
                ];
            } catch (UniqueConstraintViolationException) {
                $summary['already_synced']++;
                $summary['orders'][] = [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'branch'            => $branchName ?? $branchCode,
                    'action'            => 'already_synced',
                    'deductions'        => [],
                    'skipped_items'     => [],
                ];
            } catch (ValidationException $e) {
                $msg = collect($e->errors())->flatten()->implode(' ');
                Log::warning('Kasirku order stock deduction failed validation.', [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'error'             => $msg,
                ]);
                $summary['failed_orders']++;
                $summary['orders'][] = [
                    'external_order_id' => $extOrderId,
                    'order_number'      => $orderNumber,
                    'branch'            => $branchName ?? $branchCode,
                    'action'            => 'failed',
                    'error'             => $msg,
                    'deductions'        => $planned,
                    'skipped_items'     => $skippedItems,
                ];
            }
        }

        return $summary;
    }

    /**
     * Fetch all paginated completed orders from Kasirku API.
     *
     * @return array<int, array<string, mixed>>
     */
    private function fetchAllPages(string $url, string $token, int $timeout, bool $verifySsl): array
    {
        $allOrders = [];
        $page      = 1;
        $maxPages  = 20;

        while ($page <= $maxPages) {
            try {
                $response = Http::withToken($token)
                    ->acceptJson()
                    ->withOptions(['verify' => $verifySsl])
                    ->connectTimeout(min(5, max(1, $timeout)))
                    ->timeout($timeout)
                    ->get($url, ['page' => $page]);
            } catch (ConnectionException $e) {
                Log::warning('Failed to connect to Kasirku Completed Orders API.', [
                    'url'   => $url,
                    'page'  => $page,
                    'error' => $e->getMessage(),
                ]);

                throw new RuntimeException('Unable to reach Kasirku API right now. Please check connectivity and try again.');
            }

            if (!$response->successful()) {
                Log::warning('Kasirku Completed Orders API returned error.', [
                    'url'    => $url,
                    'page'   => $page,
                    'status' => $response->status(),
                ]);

                throw new RuntimeException("Kasirku API returned HTTP {$response->status()}.");
            }

            $json = $response->json();

            // Support { success: true, data: { data: [...], current_page, per_page, total, last_page } }
            $paginator = is_array($json['data'] ?? null) && isset($json['data']['data'])
                ? $json['data']
                : $json;

            $pageItems = is_array($paginator['data'] ?? null) ? $paginator['data'] : [];
            foreach ($pageItems as $order) {
                $allOrders[] = $order;
            }

            $currentPage = (int) ($paginator['current_page'] ?? $page);
            $perPage     = max(1, (int) ($paginator['per_page'] ?? 25));
            $total       = (int) ($paginator['total'] ?? count($allOrders));
            $lastPage    = (int) ($paginator['last_page'] ?? (int) ceil($total / $perPage));

            if (empty($pageItems) || $currentPage >= $lastPage) {
                break;
            }

            $page++;
        }

        return $allOrders;
    }
}
