<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Models\DailySaleLog;
use App\Domain\Pizza\Models\ExternalOrderSync;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class LaracarteSyncService
{
    public const SOURCE_SYSTEM = 'laracarte';

    /**
     * Fetch paid/completed POS transactions from Laracarte POS API and either
     * preview Daily Sales entries (dry_run=true) or record them idempotently
     * into daily_sales_logs (dry_run=false) WITHOUT deducting inventory.
     *
     * @return array<string, mixed>
     */
    public function syncTransactions(
        bool $dryRun = true,
        ?int $triggeredByUserId = null,
        ?int $minTransactionIdOverride = null,
    ): array {
        $url     = (string) config('services.laracarte.url', 'http://18.219.244.186:8080/api/v1/transactions');
        $token   = trim((string) config('services.laracarte.token', ''));
        $timeout = (int) config('services.laracarte.timeout', 10);
        $minTxId = $minTransactionIdOverride ?? (int) config('services.laracarte.min_transaction_id', 0);

        if ($token === '') {
            throw new RuntimeException('Laracarte POS Bearer token is not configured yet (set LARACARTE_API_TOKEN in backend/.env).');
        }

        $transactions = $this->fetchTransactions($url, $token, $timeout);

        $actorId = $triggeredByUserId
            ?? User::role('admin')->value('id')
            ?? User::orderBy('id')->value('id');

        $summary = [
            'mode'                       => $dryRun ? 'dry_run' : 'live',
            'source_system'              => self::SOURCE_SYSTEM,
            'source_url'                 => $url,
            'min_transaction_id_cutoff'  => $minTxId,
            'total_fetched'              => count($transactions),
            'already_synced'             => 0,
            'skipped_historical'         => 0,
            'skipped_status'             => 0,
            'processed_transactions'     => 0,
            'total_cash_sales'           => 0.0,
            'total_ewallet_sales'        => 0.0,
            'total_sales'                => 0.0,
            'transactions'               => [],
            'synced_at'                  => now()->toISOString(),
        ];

        foreach ($transactions as $tx) {
            if (!is_array($tx) || !isset($tx['id'])) {
                continue;
            }

            $txId      = (string) $tx['id'];
            $numericId = is_numeric($tx['id']) ? (int) $tx['id'] : null;
            $status    = strtolower(trim((string) ($tx['status'] ?? '')));

            // Only accept paid or completed transactions
            if (!in_array($status, ['paid', 'completed'], true)) {
                $summary['skipped_status']++;
                continue;
            }

            // 1. Idempotency check
            $alreadyExists = ExternalOrderSync::where('source_system', self::SOURCE_SYSTEM)
                ->where('external_order_id', $txId)
                ->exists();

            if ($alreadyExists) {
                $summary['already_synced']++;
                $summary['transactions'][] = [
                    'transaction_id' => $txId,
                    'status'         => $status,
                    'action'         => 'already_synced',
                ];
                continue;
            }

            // 2. Historical cutoff check
            if ($minTxId > 0 && $numericId !== null && $numericId <= $minTxId) {
                $summary['skipped_historical']++;
                $summary['transactions'][] = [
                    'transaction_id' => $txId,
                    'status'         => $status,
                    'action'         => 'skipped_historical_cutoff',
                    'reason'         => "Transaction ID {$txId} <= cutoff ({$minTxId})",
                ];
                continue;
            }

            $totalPrice    = round(max(0.0, (float) ($tx['total_price'] ?? $tx['total_amount'] ?? 0)), 2);
            $paymentMethod = trim((string) ($tx['payment_method'] ?? 'Cash'));
            $isCash        = strtolower($paymentMethod) === 'cash';
            $cashSales     = $isCash ? $totalPrice : 0.0;
            $ewalletSales  = $isCash ? 0.0 : $totalPrice;

            $saleDate = !empty($tx['created_at'])
                ? Carbon::parse((string) $tx['created_at'])->setTimezone('Asia/Manila')->format('Y-m-d')
                : now('Asia/Manila')->format('Y-m-d');

            $orderType    = trim((string) ($tx['order_type'] ?? ''));
            $customerName = trim((string) ($tx['customer_name'] ?? ''));
            $cashierName  = trim((string) ($tx['cashier_name'] ?? $tx['cashier'] ?? ''));
            $staffLabel   = $cashierName !== '' ? $cashierName : 'Laracarte POS';

            $noteParts = ["Laracarte POS Tx #{$txId}", $paymentMethod];
            if ($orderType !== '') {
                $noteParts[] = $orderType;
            }
            if ($customerName !== '') {
                $noteParts[] = $customerName;
            }
            $notes = implode(' · ', $noteParts);

            $txPreview = [
                'transaction_id' => $txId,
                'sale_date'      => $saleDate,
                'status'         => $status,
                'payment_method' => $paymentMethod,
                'cash_sales'     => $cashSales,
                'ewallet_sales'  => $ewalletSales,
                'total_sales'    => $totalPrice,
                'staff_on_duty'  => $staffLabel,
                'notes'          => $notes,
            ];

            if ($dryRun) {
                $summary['processed_transactions']++;
                $summary['total_cash_sales']    = round($summary['total_cash_sales'] + $cashSales, 2);
                $summary['total_ewallet_sales'] = round($summary['total_ewallet_sales'] + $ewalletSales, 2);
                $summary['total_sales']         = round($summary['total_sales'] + $totalPrice, 2);
                $summary['transactions'][]      = $txPreview + ['action' => 'would_record_sale'];
                continue;
            }

            // Live transactional insert with DB-enforced UNIQUE(source_system, external_order_id)
            try {
                DB::transaction(function () use (
                    $txId,
                    $status,
                    $tx,
                    $txPreview,
                    $saleDate,
                    $cashSales,
                    $ewalletSales,
                    $totalPrice,
                    $staffLabel,
                    $notes,
                    $actorId,
                ) {
                    ExternalOrderSync::create([
                        'source_system'        => self::SOURCE_SYSTEM,
                        'external_order_id'    => $txId,
                        'order_number'         => "POS-{$txId}",
                        'external_branch_code' => 'POS',
                        'external_branch_name' => 'Laracarte POS',
                        'order_status'         => $status,
                        'sync_status'          => 'synced',
                        'items_count'          => 1,
                        'deductions_count'     => 0,
                        'deductions_payload'   => [$txPreview],
                        'skipped_items'        => [],
                        'raw_order_payload'    => $tx,
                        'synced_by'            => $actorId,
                        'synced_at'            => now(),
                    ]);

                    DailySaleLog::create([
                        'sale_date'         => $saleDate,
                        'cash_sales'        => $cashSales,
                        'ewallet_sales'     => $ewalletSales,
                        'total_sales'       => $totalPrice,
                        'transaction_count' => 1,
                        'pizzas_sold'       => 0,
                        'recorded_by'       => $actorId,
                        'hr_employee_id'    => null,
                        'staff_on_duty'     => $staffLabel,
                        'notes'             => $notes,
                    ]);
                });

                $summary['processed_transactions']++;
                $summary['total_cash_sales']    = round($summary['total_cash_sales'] + $cashSales, 2);
                $summary['total_ewallet_sales'] = round($summary['total_ewallet_sales'] + $ewalletSales, 2);
                $summary['total_sales']         = round($summary['total_sales'] + $totalPrice, 2);
                $summary['transactions'][]      = $txPreview + ['action' => 'synced'];
            } catch (UniqueConstraintViolationException) {
                $summary['already_synced']++;
                $summary['transactions'][] = [
                    'transaction_id' => $txId,
                    'status'         => $status,
                    'action'         => 'already_synced',
                ];
            }
        }

        return $summary;
    }

    /**
     * Fetch transactions from Laracarte POS API (supports flat or paginated JSON).
     *
     * @return array<int, array<string, mixed>>
     */
    private function fetchTransactions(string $url, string $token, int $timeout): array
    {
        try {
            $response = Http::withToken($token)
                ->acceptJson()
                ->withHeaders(['Content-Type' => 'application/json'])
                ->connectTimeout(min(5, max(1, $timeout)))
                ->timeout($timeout)
                ->get($url);
        } catch (ConnectionException $e) {
            Log::warning('Failed to connect to Laracarte POS API.', [
                'url'   => $url,
                'error' => $e->getMessage(),
            ]);

            throw new RuntimeException('Unable to reach Laracarte POS API right now. Please try again shortly.');
        }

        if (!$response->successful()) {
            Log::warning('Laracarte POS API returned error.', [
                'url'    => $url,
                'status' => $response->status(),
            ]);

            throw new RuntimeException("Laracarte POS API returned HTTP {$response->status()}.");
        }

        $json = $response->json();

        if (is_array($json['data'] ?? null) && isset($json['data']['data']) && is_array($json['data']['data'])) {
            return $json['data']['data'];
        }

        if (is_array($json['data'] ?? null)) {
            return $json['data'];
        }

        return is_array($json) && array_is_list($json) ? $json : [];
    }
}
