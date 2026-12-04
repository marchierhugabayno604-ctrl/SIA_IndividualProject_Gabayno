<?php

namespace App\Domain\Pizza\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DailySaleLog extends Model
{
    protected $table = 'daily_sales_logs';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'sale_date'         => 'date',
            'cash_sales'        => 'decimal:2',
            'ewallet_sales'     => 'decimal:2',
            'total_sales'       => 'decimal:2',
            'transaction_count' => 'integer',
            'pizzas_sold'       => 'integer',
        ];
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
