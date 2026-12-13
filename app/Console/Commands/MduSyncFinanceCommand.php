<?php

namespace App\Console\Commands;

use App\Models\MduMovement;
use Illuminate\Console\Command;

/** Retries MDU sales not yet in Finance: it was unreachable, or the month's period was closed and reopened. */
class MduSyncFinanceCommand extends Command
{
    protected $signature = 'mdu:sync-finance';

    protected $description = 'Kirim penjualan MDU yang belum tercatat ke Finance';

    public function handle(): int
    {
        if (! MduMovement::financeConfigured()) {
            $this->warn('FINANCE_API_URL / FINANCE_API_KEY belum diisi, dilewati.');
            return self::SUCCESS;
        }

        $sent = $failed = 0;
        MduMovement::with(['material', 'buyer'])->where('type', 'sale')->whereNull('finance_synced_at')->orderBy('id')
            ->each(function (MduMovement $sale) use (&$sent, &$failed) {
                $sale->pushToFinance() === null ? $sent++ : $failed++;
            });

        $this->info("Terkirim {$sent}, gagal {$failed}.");
        return self::SUCCESS;
    }
}
