<?php

namespace App\Http\Controllers\Api\V1\Pizza;

use App\Domain\Pizza\Models\ExternalOrderSync;
use App\Domain\Pizza\Models\ExternalProductRecipe;
use App\Domain\Pizza\Services\KasirkuSyncService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class KasirkuSyncController extends Controller
{
    public function __construct(private KasirkuSyncService $service) {}

    public function status(): JsonResponse
    {
        $recipes = ExternalProductRecipe::with('ingredient')
            ->where('source_system', KasirkuSyncService::SOURCE_SYSTEM)
            ->orderBy('product_name')
            ->get()
            ->map(fn (ExternalProductRecipe $r) => [
                'id'                => $r->id,
                'product_name'      => $r->product_name,
                'ingredient_id'     => $r->ingredient_id,
                'ingredient_name'   => $r->ingredient?->name,
                'unit'              => $r->ingredient?->unit,
                'quantity_per_unit' => (float) $r->quantity_per_unit,
                'is_active'         => $r->is_active,
            ]);

        $recentSyncs = ExternalOrderSync::where('source_system', KasirkuSyncService::SOURCE_SYSTEM)
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (ExternalOrderSync $s) => [
                'id'                   => $s->id,
                'source_system'        => $s->source_system,
                'external_order_id'    => $s->external_order_id,
                'order_number'         => $s->order_number,
                'external_branch_id'   => $s->external_branch_id,
                'external_branch_code' => $s->external_branch_code,
                'external_branch_name' => $s->external_branch_name,
                'sync_status'          => $s->sync_status,
                'items_count'          => $s->items_count,
                'deductions_count'     => $s->deductions_count,
                'deductions_payload'   => $s->deductions_payload,
                'skipped_items'        => $s->skipped_items,
                'synced_at'            => $s->synced_at?->toISOString(),
            ]);

        return response()->json([
            'status' => 'success',
            'config' => [
                'source_system'    => KasirkuSyncService::SOURCE_SYSTEM,
                'url'              => config('services.kasirku.url'),
                'token_configured' => trim((string) config('services.kasirku.token', '')) !== '',
                'min_order_id'     => (int) config('services.kasirku.min_order_id', 6),
                'sync_start_at'    => config('services.kasirku.sync_start_at'),
                'default_dry_run'  => (bool) config('services.kasirku.dry_run', true),
            ],
            'recipes'      => $recipes,
            'recent_syncs' => $recentSyncs,
        ]);
    }

    public function sync(Request $request): JsonResponse
    {
        $data = $request->validate([
            'dry_run'      => 'nullable|boolean',
            'min_order_id' => 'nullable|integer|min:0',
        ]);

        $dryRun     = array_key_exists('dry_run', $data)
            ? (bool) $data['dry_run']
            : (bool) config('services.kasirku.dry_run', true);
        $minOrderId = array_key_exists('min_order_id', $data)
            ? (int) $data['min_order_id']
            : null;

        try {
            $result = $this->service->syncCompletedOrders(
                dryRun: $dryRun,
                triggeredByUserId: $request->user()?->id,
                minOrderIdOverride: $minOrderId,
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

    public function storeRecipe(Request $request): JsonResponse
    {
        $data = $request->validate([
            'product_name'      => 'required|string|max:255',
            'ingredient_id'     => 'required|exists:ingredients,id',
            'quantity_per_unit' => 'required|numeric|min:0.01',
            'is_active'         => 'nullable|boolean',
        ]);

        $recipe = ExternalProductRecipe::updateOrCreate(
            [
                'source_system' => KasirkuSyncService::SOURCE_SYSTEM,
                'product_name'  => trim($data['product_name']),
                'ingredient_id' => $data['ingredient_id'],
            ],
            [
                'quantity_per_unit' => $data['quantity_per_unit'],
                'is_active'         => $data['is_active'] ?? true,
            ],
        );

        $recipe->load('ingredient');

        return response()->json([
            'status' => 'success',
            'data'   => [
                'id'                => $recipe->id,
                'product_name'      => $recipe->product_name,
                'ingredient_id'     => $recipe->ingredient_id,
                'ingredient_name'   => $recipe->ingredient?->name,
                'unit'              => $recipe->ingredient?->unit,
                'quantity_per_unit' => (float) $recipe->quantity_per_unit,
                'is_active'         => $recipe->is_active,
            ],
        ], 201);
    }

    public function destroyRecipe(int $id): JsonResponse
    {
        $recipe = ExternalProductRecipe::findOrFail($id);
        $recipe->delete();

        return response()->json(['status' => 'success', 'message' => 'Recipe mapping removed.']);
    }
}
