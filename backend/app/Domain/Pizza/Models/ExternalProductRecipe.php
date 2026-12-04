<?php

namespace App\Domain\Pizza\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExternalProductRecipe extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'quantity_per_unit' => 'decimal:2',
            'is_active'         => 'boolean',
        ];
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class);
    }
}
