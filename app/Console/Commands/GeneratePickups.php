<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class GeneratePickups extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'pickups:generate {--days=30 : Number of days ahead to generate} {--company= : Specific company ID to regenerate}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Generate scheduled pickups for active companies based on their preferences';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $daysAhead = (int) $this->option('days');
        $companyId = $this->option('company');

        $query = \App\Models\Company::where('subscription_status', 'active');
        if ($companyId) {
            $query->where('id', $companyId);
        }

        $companies = $query->get();
        $this->info("Scanning {$companies->count()} active companies...");

        $englishToIndo = [
            'Monday' => 'Senin', 'Tuesday' => 'Selasa', 'Wednesday' => 'Rabu',
            'Thursday' => 'Kamis', 'Friday' => 'Jumat', 'Saturday' => 'Sabtu', 'Sunday' => 'Minggu'
        ];

        $pickupsCreated = 0;

        $startDate = \Carbon\Carbon::today();
        $endDate = \Carbon\Carbon::today()->addDays($daysAhead);

        foreach ($companies as $company) {
            $schedule = $company->pickup_schedule ?? [];
            if (empty($schedule)) continue;

            // One pickup per active point per day; a partner without points gets one pickup (point = null).
            $pointIds = $company->pickupPoints()->where('is_active', true)->pluck('id')->all() ?: [null];

            // Existing date|point keys in range, in a single query (backups are extra trips, not the daily slot)
            $existing = \App\Models\Pickup::where('company_id', $company->id)
                ->whereNull('parent_pickup_id')
                ->whereBetween('pickup_date', [$startDate->toDateString(), $endDate->toDateString()])
                ->get(['pickup_date', 'pickup_point_id'])
                ->mapWithKeys(fn ($p) => [\Carbon\Carbon::parse($p->pickup_date)->toDateString() . '|' . $p->pickup_point_id => true])
                ->all();

            $newPickups = [];

            // Generate dates from today up to $daysAhead
            for ($i = 0; $i <= $daysAhead; $i++) {
                $date = \Carbon\Carbon::today()->addDays($i);
                $dayIndo = $englishToIndo[$date->englishDayOfWeek] ?? null;
                $dateStr = $date->toDateString();

                if (!$dayIndo || !in_array($dayIndo, $schedule)) continue;

                foreach ($pointIds as $pointId) {
                    $key = $dateStr . '|' . $pointId;
                    if (isset($existing[$key])) continue;

                    $newPickups[] = [
                        'company_id' => $company->id,
                        'pickup_point_id' => $pointId,
                        'pickup_date' => $dateStr,
                        'status' => 'scheduled',
                        'created_at' => now(),
                        'updated_at' => now(),
                    ];
                    $existing[$key] = true;
                    $pickupsCreated++;
                }
            }

            if (!empty($newPickups)) {
                \App\Models\Pickup::insert($newPickups);
            }
        }

        $this->info("Successfully generated {$pickupsCreated} new scheduled pickups.");
    }
}
