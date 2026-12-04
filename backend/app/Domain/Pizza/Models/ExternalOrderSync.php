<?php

namespace App\Domain\Pizza\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExternalOrderSync extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'items_count'        => 'integer',
            'deductions_count'   => 'integer',
            'deductions_payload' => 'array',
            'skipped_items'      => 'array',
            'raw_order_payload'  => 'array',
            'synced_at'          => 'datetime',
        ];
    }

    public function syncedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'synced_by');
    }
}
