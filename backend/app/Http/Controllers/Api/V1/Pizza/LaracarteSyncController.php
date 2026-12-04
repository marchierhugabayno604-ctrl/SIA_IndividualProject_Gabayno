<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\ExternalOrderSync;
use App\Domain\Pizza\Services\LaracarteSyncService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class LaracarteSyncController extends Controller
{
    public function __construct(private LaracarteSyncService $service) {}

    public function status(): JsonResponse
    {
        $recentSyncs = ExternalOrderSync::where('source_system', LaracarteSyncService::SOURCE_SYSTEM)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (ExternalOrderSync $s) => [
                'id'                 => $s->id,
                'source_system'      => $s->source_system,
                'transaction_id'     => $s->external_order_id,
                'order_status'       => $s->order_status,
                'sync_status'        => $s->sync_status,
                'details'            => $s->deductions_payload,
                'synced_at'          => $s->synced_at?->toISOString(),
            ]);

        return response()->json([
            'status' => 'success',
            'config' => [
                'source_system'      => LaracarteSyncService::SOURCE_SYSTEM,
                'url'                => config('services.laracarte.url'),
                'token_configured'   => trim((string) config('services.laracarte.token', '')) !== '',
                'min_transaction_id' => (int) config('services.laracarte.min_transaction_id', 0),
                'default_dry_run'    => (bool) config('services.laracarte.dry_run', true),
            ],
            'recent_syncs' => $recentSyncs,
        ]);
    }

    public function sync(Request $request): JsonResponse
    {
        $data = $request->validate([
            'dry_run'            => 'nullable|boolean',
            'min_transaction_id' => 'nullable|integer|min:0',
        ]);

        $dryRun  = array_key_exists('dry_run', $data)
            ? (bool) $data['dry_run']
            : (bool) config('services.laracarte.dry_run', true);
        $minTxId = array_key_exists('min_transaction_id', $data)
            ? (int) $data['min_transaction_id']
            : null;

        try {
            $result = $this->service->syncTransactions(
                dryRun: $dryRun,
                triggeredByUserId: $request->user()?->id,
                minTransactionIdOverride: $minTxId,
            );

            return response()->json([
                'status' => 'success',
                'data'   => $result,
            ]);
        } catch (RuntimeException $e) {
            return response()->json([
                'status'  => 'error',
                'message' => $e->getMessage(),
            ], 502);
        }
    }
}
