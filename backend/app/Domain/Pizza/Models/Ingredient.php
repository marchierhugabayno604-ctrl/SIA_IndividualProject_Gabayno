<?php

namespace App\Domain\Pizza\Models;

use App\Domain\Pizza\Enums\ExpirationStatus;
use App\Domain\Pizza\Enums\StockStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ingredient extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'current_stock' => 'decimal:2',
            'minimum_stock' => 'decimal:2',
            'is_active'     => 'boolean',
        ];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function batches(): HasMany
    {
        return $this->hasMany(IngredientBatch::class);
    }

    public function stockInRecords(): HasMany
    {
        return $this->hasMany(StockInRecord::class);
    }

    public function stockOutRecords(): HasMany
    {
        return $this->hasMany(StockOutRecord::class);
    }

    public function getStockStatus(): StockStatus
    {
        if ($this->current_stock <= 0) {
            return StockStatus::OutOfStock;
        }
        if ($this->current_stock <= $this->minimum_stock) {
            return StockStatus::LowStock;
        }
        return StockStatus::InStock;
    }

    public function isLowStock(): bool
    {
        return $this->current_stock <= $this->minimum_stock;
    }
}
