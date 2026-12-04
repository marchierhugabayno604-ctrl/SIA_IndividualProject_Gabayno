<?php

namespace App\Console\Commands;

use App\Domain\Pizza\Services\LaracarteSyncService;
use Illuminate\Console\Command;
use RuntimeException;

class SyncLaracarteSales extends Command
{
    protected $signature = 'laracarte:sync
        {--live : Record synced POS transactions into daily_sales_logs (default is safe dry-run mode)}
        {--min-transaction-id= : Override historical minimum transaction ID cutoff}';

    protected $description = 'Sync paid/completed POS transactions from Laracarte into Daily Sales (dry-run by default).';

    public function handle(LaracarteSyncService $service): int
    {
        $dryRun  = !$this->option('live');
        $minTxId = $this->option('min-transaction-id') !== null ? (int) $this->option('min-transaction-id') : null;

        try {
            $result = $service->syncTransactions(
                dryRun: $dryRun,
                minTransactionIdOverride: $minTxId,
            );
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());
            return self::FAILURE;
        }

        $this->info("Laracarte POS Sync [{$result['mode']}] completed.");
        $this->line(json_encode($result, JSON_PRETTY_PRINT));

        return self::SUCCESS;
    }
}
