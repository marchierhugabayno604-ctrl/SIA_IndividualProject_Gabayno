<?php

namespace App\Console\Commands;

use App\Domain\Pizza\Services\KasirkuSyncService;
use Illuminate\Console\Command;
use RuntimeException;

class SyncKasirkuOrders extends Command
{
    protected $signature = 'kasirku:sync
        {--live : Apply real stock deductions (default is safe dry-run mode)}
        {--min-order-id= : Override historical minimum order ID cutoff}';

    protected $description = 'Sync completed orders from Kasirku and deduct mapped ingredient recipes (dry-run by default).';

    public function handle(KasirkuSyncService $service): int
    {
        $dryRun     = !$this->option('live');
        $minOrderId = $this->option('min-order-id') !== null ? (int) $this->option('min-order-id') : null;

        try {
            $result = $service->syncCompletedOrders(
                dryRun: $dryRun,
                minOrderIdOverride: $minOrderId,
            );
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());
            return self::FAILURE;
        }

        $this->info("Kasirku Sync [{$result['mode']}] completed.");
        $this->line(json_encode($result, JSON_PRETTY_PRINT));

        return self::SUCCESS;
    }
}
