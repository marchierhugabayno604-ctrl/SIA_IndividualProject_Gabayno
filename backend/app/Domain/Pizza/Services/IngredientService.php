<?php

namespace App\Domain\Pizza\Services;

use App\Domain\Pizza\Enums\ExpirationStatus;
use App\Domain\Pizza\Models\Ingredient;
use App\Domain\Pizza\Models\IngredientBatch;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;

class IngredientService
{
    public function getLowStockIngredients(): Collection
    {
        return Ingredient::with('supplier')
            ->where('is_active', true)
            ->whereRaw('current_stock <= minimum_stock')
            ->orderBy('current_stock')
            ->get();
    }

    public function getNearExpirationBatches(): Collection
    {
        return IngredientBatch::with('ingredient')
            ->whereNotNull('expiration_date')
            ->where('expiration_date', '>=', Carbon::today())
            ->where('expiration_date', '<=', Carbon::today()->addDays(7))
            ->where('remaining_quantity', '>', 0)
            ->orderBy('expiration_date')
            ->get();
    }

    public function getExpiredBatches(): Collection
    {
        return IngredientBatch::with('ingredient')
            ->whereNotNull('expiration_date')
            ->where('expiration_date', '<', Carbon::today())
            ->where('remaining_quantity', '>', 0)
            ->orderBy('expiration_date')
            ->get();
    }

    public function getExpirationStatusForBatch(IngredientBatch $batch): ExpirationStatus
    {
        return $batch->getExpirationStatus();
    }

    /** Returns all batches with expiration status attached */
    public function getAllBatchesWithStatus(): Collection
    {
        $batches = IngredientBatch::with('ingredient')
            ->whereNotNull('expiration_date')
            ->where('remaining_quantity', '>', 0)
            ->orderBy('expiration_date')
            ->get();

        return $batches->each(function (IngredientBatch $batch) {
            $batch->expiration_status       = $batch->getExpirationStatus()->value;
            $batch->expiration_status_label = $batch->getExpirationStatus()->label();
        });
    }
}
