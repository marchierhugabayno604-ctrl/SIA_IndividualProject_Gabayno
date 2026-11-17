<?php

namespace App\Domain\Pizza\Models;

use App\Domain\Pizza\Enums\ExpirationStatus;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IngredientBatch extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'quantity'           => 'decimal:2',
            'remaining_quantity' => 'decimal:2',
            'expiration_date'    => 'date',
        ];
    }

    public function ingredient(): BelongsTo
    {
        return $this->belongsTo(Ingredient::class);
    }

    public function receivedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }

    public function getExpirationStatus(): ExpirationStatus
    {
        if (!$this->expiration_date) {
            return ExpirationStatus::Good;
        }
        $today = Carbon::today();
        if ($this->expiration_date->lt($today)) {
            return ExpirationStatus::Expired;
        }
        if ($this->expiration_date->lte($today->copy()->addDays(7))) {
            return ExpirationStatus::NearExpiration;
        }
        return ExpirationStatus::Good;
    }
}
