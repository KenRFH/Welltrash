<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Pickup;
use App\Models\User;
use App\Models\Vehicle;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;

/**
 * Menyiapkan data siap pakai untuk pembuatan & pengujian Invoice lengkap
 * (mitra dengan legal_name & representatif, armada, serta riwayat penjemputan
 * berstatus completed lengkap dengan timbangan dan foto bukti di storage).
 */
class InvoiceDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (Vehicle::count() === 0) {
            $this->call(VehicleSeeder::class);
        }
        if (User::count() === 0) {
            $this->call(UserSeeder::class);
        }
        if (Company::count() === 0) {
            $this->call(CompanySeeder::class);
        }

        // Pastikan akun Public Relation (web_admin) tersedia untuk pengujian login PR.
        User::firstOrCreate(
            ['email' => 'pr@welltrash.com'],
            [
                'name'              => 'Public Relation WellTrash',
                'password'          => 'pr123456',
                'role'              => 'web_admin',
                'is_active'         => true,
                'email_verified_at' => now(),
            ]
        );

        $drivers = User::where('role', 'CleanUP')->orderBy('id')->get();
        if ($drivers->isEmpty()) {
            $drivers = collect([
                User::firstOrCreate(
                    ['email' => 'cleanup@welltrash.com'],
                    [
                        'name'              => 'CleanUP User',
                        'password'          => 'cleanup123',
                        'role'              => 'CleanUP',
                        'is_active'         => true,
                        'email_verified_at' => now(),
                    ]
                ),
            ]);
        }

        $vehicles = Vehicle::where('status', 'active')->orderBy('id')->get();
        if ($vehicles->isEmpty()) {
            $vehicles = Vehicle::orderBy('id')->get();
        }

        // Lengkapi metadata legal & representatif mitra agar BAPP & Invoice langsung rapi.
        $companyDetails = [
            'Lippo Plaza Jember' => [
                'legal_name'           => 'PT. Wahana Citra Gemilang',
                'representative_name'  => 'Arie Daruansya',
                'representative_title' => 'Operational Manager',
                'address'              => 'Jl. Gajah Mada No.175 RT.001 RW.007, Jember Kidul, Kaliwates, Kabupaten Jember, Jawa Timur 68131',
                'subscription_plan'    => 'Premium+',
            ],
            'RSUD dr. Soebandi' => [
                'legal_name'           => 'RSD dr. Soebandi Jember',
                'representative_name'  => 'dr. Bambang Santoso',
                'representative_title' => 'Kabag Umum & Operasional',
            ],
            'RS Siloam Jember' => [
                'legal_name'           => 'PT. Siloam International Hospitals Tbk',
                'representative_name'  => 'Irene Kusuma',
                'representative_title' => 'Facility & HSE Manager',
            ],
            'Aston Jember Hotel & Conference' => [
                'legal_name'           => 'PT. Hotelindo Jaya Jember',
                'representative_name'  => 'Dimas Prasetyo',
                'representative_title' => 'Chief Engineering',
            ],
        ];

        $seededCompanies = [];
        foreach ($companyDetails as $name => $meta) {
            $company = Company::where('company_name', $name)->first();
            if (! $company) {
                continue;
            }

            $updates = [];
            if (empty($company->legal_name) || $company->legal_name === 'aa') {
                $updates['legal_name'] = $meta['legal_name'];
            }
            if (empty($company->representative_name)) {
                $updates['representative_name'] = $meta['representative_name'];
            }
            if (empty($company->representative_title)) {
                $updates['representative_title'] = $meta['representative_title'];
            }
            if (! empty($meta['address'])) {
                $updates['address'] = $meta['address'];
            }
            if (! empty($meta['subscription_plan'])) {
                $updates['subscription_plan'] = $meta['subscription_plan'];
            }
            if ($updates !== []) {
                $company->update($updates);
            }
            $seededCompanies[$name] = $company->fresh();
        }

        // Kumpulkan foto sumber yang ada di storage agar thumbnail PDF memakai foto nyata jika tersedia.
        $sourceImages = $this->discoverSourceImages();

        $today = Carbon::today();
        $prevStart = $today->copy()->subMonthNoOverflow()->startOfMonth();
        $prevEnd = $prevStart->copy()->endOfMonth();
        $currStart = $today->copy()->startOfMonth();

        // Lippo Plaza Jember: 20 penjemputan bulan lalu (menguji 2 halaman grid foto 4x4) + bulan ini s.d hari ini.
        if (isset($seededCompanies['Lippo Plaza Jember'])) {
            $dates = $this->pickDates($prevStart, $prevEnd, 20)
                ->merge($this->pickDates($currStart, $today, min(6, $today->day)));

            $this->seedCompletedPickups(
                company: $seededCompanies['Lippo Plaza Jember'],
                dates: $dates,
                drivers: $drivers,
                vehicle: $vehicles->first(),
                sourceImages: $sourceImages,
                baseOrganic: 165.0,
                baseAnorganic: 95.0,
                baseResidue: 195.0,
                baseBags: 14,
            );
        }

        // RSUD dr. Soebandi: 10 penjemputan bulan lalu + bulan ini s.d hari ini.
        if (isset($seededCompanies['RSUD dr. Soebandi'])) {
            $dates = $this->pickDates($prevStart, $prevEnd, 10)
                ->merge($this->pickDates($currStart, $today, min(3, $today->day)));

            $this->seedCompletedPickups(
                company: $seededCompanies['RSUD dr. Soebandi'],
                dates: $dates,
                drivers: $drivers,
                vehicle: $vehicles->get(1) ?? $vehicles->first(),
                sourceImages: $sourceImages,
                baseOrganic: 90.0,
                baseAnorganic: 55.0,
                baseResidue: 80.0,
                baseBags: 9,
            );
        }

        // RS Siloam Jember: 10 penjemputan bulan lalu + bulan ini s.d hari ini.
        if (isset($seededCompanies['RS Siloam Jember'])) {
            $dates = $this->pickDates($prevStart, $prevEnd, 10)
                ->merge($this->pickDates($currStart, $today, min(3, $today->day)));

            $this->seedCompletedPickups(
                company: $seededCompanies['RS Siloam Jember'],
                dates: $dates,
                drivers: $drivers,
                vehicle: $vehicles->get(2) ?? $vehicles->first(),
                sourceImages: $sourceImages,
                baseOrganic: 72.0,
                baseAnorganic: 44.0,
                baseResidue: 60.0,
                baseBags: 7,
            );
        }
    }

    private function pickDates(Carbon $start, Carbon $end, int $limit)
    {
        $dates = collect();
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dates->push($cursor->copy());
            $cursor->addDay();
        }

        if ($dates->count() <= $limit) {
            return $dates;
        }

        // Ambil merata sepanjang bulan termasuk beberapa hari Minggu untuk menguji highlight baris Minggu.
        $step = $dates->count() / $limit;
        $picked = collect();
        for ($i = 0; $i < $limit; $i++) {
            $picked->push($dates[(int) floor($i * $step)]);
        }

        return $picked->unique(fn (Carbon $d) => $d->toDateString())->values();
    }

    private function seedCompletedPickups(
        Company $company,
        $dates,
        $drivers,
        ?Vehicle $vehicle,
        array $sourceImages,
        float $baseOrganic,
        float $baseAnorganic,
        float $baseResidue,
        int $baseBags
    ): void {
        Storage::disk('public')->makeDirectory('pickups/evidence/seed');

        Pickup::withoutEvents(function () use (
            $company,
            $dates,
            $drivers,
            $vehicle,
            $sourceImages,
            $baseOrganic,
            $baseAnorganic,
            $baseResidue,
            $baseBags
        ) {
            foreach ($dates as $idx => $date) {
                $dateStr = $date->toDateString();
                $driver = $drivers[$idx % $drivers->count()];
                $plate = $vehicle?->license_plate ?? 'P 8492 GA';
                $photoRelPath = "pickups/evidence/seed/company-{$company->id}-{$dateStr}.jpg";

                $this->ensurePickupPhoto(
                    storageRelativePath: $photoRelPath,
                    sourceImages: $sourceImages,
                    index: $idx,
                    companyName: $company->company_name,
                    date: $date,
                    plate: $plate,
                );

                // Variasi deterministik agar data realistis tanpa acak berlebih
                $factor = (($idx % 5) - 2) * 0.06;
                $sundayBonus = $date->isSunday() ? 1.12 : 1.0;

                $organic = round($baseOrganic * (1 + $factor) * $sundayBonus, 1);
                $anorganic = round($baseAnorganic * (1 - $factor * 0.5) * $sundayBonus, 1);
                $residue = round($baseResidue * (1 + $factor * 0.4) * $sundayBonus, 1);
                $bags = max(2, $baseBags + ($idx % 4));

                $pickupTime = $date->copy()->setTime(6 + ($idx % 3), 5 + (($idx * 13) % 50));

                $pickup = Pickup::firstOrNew([
                    'company_id'  => $company->id,
                    'pickup_date' => $dateStr,
                ]);

                $pickup->timestamps = false;
                $pickup->fill([
                    'cleanup_id'           => $driver->id,
                    'vehicle_id'           => $vehicle?->id,
                    'status'               => 'completed',
                    'organic_weight'       => $organic,
                    'anorganic_weight'     => $anorganic,
                    'residue_weight'       => $residue,
                    'trash_bag_count'      => $bags,
                    'evidence_pickup_path' => $pickup->evidence_pickup_path ?: $photoRelPath,
                ]);
                if (! $pickup->exists) {
                    $pickup->created_at = $pickupTime;
                }
                $pickup->updated_at = $pickupTime;
                $pickup->save();

                $pickup->crew()->syncWithoutDetaching([$driver->id]);
            }
        });
    }

    private function discoverSourceImages(): array
    {
        $candidates = [];
        foreach (['pickups/evidence', 'activities'] as $dir) {
            $abs = Storage::disk('public')->path($dir);
            if (! is_dir($abs)) {
                continue;
            }
            foreach (File::files($abs) as $file) {
                $ext = strtolower($file->getExtension());
                if (in_array($ext, ['jpg', 'jpeg', 'png'], true)) {
                    $candidates[] = $file->getPathname();
                }
            }
        }

        return $candidates;
    }

    private function ensurePickupPhoto(
        string $storageRelativePath,
        array $sourceImages,
        int $index,
        string $companyName,
        Carbon $date,
        string $plate
    ): void {
        if (Storage::disk('public')->exists($storageRelativePath)) {
            return;
        }

        $targetAbs = Storage::disk('public')->path($storageRelativePath);
        File::ensureDirectoryExists(dirname($targetAbs));

        if (! function_exists('imagecreatetruecolor')) {
            return;
        }

        // Ganti-ganti orientasi landscape / portrait untuk memastikan layout 4x4 PDF menangani keduanya.
        $isPortrait = ($index % 3) === 1;
        $targetW = $isPortrait ? 450 : 600;
        $targetH = $isPortrait ? 600 : 450;

        $canvas = imagecreatetruecolor($targetW, $targetH);
        $loaded = false;

        if (! empty($sourceImages)) {
            $srcPath = $sourceImages[$index % count($sourceImages)];
            $raw = @file_get_contents($srcPath);
            $srcImg = $raw !== false ? @imagecreatefromstring($raw) : false;
            if ($srcImg) {
                $sw = imagesx($srcImg);
                $sh = imagesy($srcImg);
                $scale = max($targetW / max(1, $sw), $targetH / max(1, $sh));
                $cropW = (int) round($targetW / $scale);
                $cropH = (int) round($targetH / $scale);
                $srcX = max(0, (int) (($sw - $cropW) / 2));
                $srcY = max(0, (int) (($sh - $cropH) / 2));
                imagecopyresampled($canvas, $srcImg, 0, 0, $srcX, $srcY, $targetW, $targetH, $cropW, $cropH);
                imagedestroy($srcImg);
                $loaded = true;
            }
        }

        if (! $loaded) {
            $bg = imagecolorallocate($canvas, 12, 51, 37);
            imagefilledrectangle($canvas, 0, 0, $targetW, $targetH, $bg);
            $lime = imagecolorallocate($canvas, 183, 227, 92);
            imagefilledrectangle($canvas, 24, 24, $targetW - 24, 84, $lime);
            $dark = imagecolorallocate($canvas, 16, 39, 29);
            imagestring($canvas, 5, 38, 44, 'WELLTRASH PICKUP PROOF', $dark);
        }

        // Stempel watermark waktu & plat armada di bagian bawah foto seperti kamera lapangan.
        $barBg = imagecolorallocatealpha($canvas, 10, 20, 16, 35);
        imagefilledrectangle($canvas, 0, $targetH - 64, $targetW, $targetH, $barBg);
        $white = imagecolorallocate($canvas, 255, 255, 255);
        $lime = imagecolorallocate($canvas, 183, 227, 92);

        $line1 = mb_strtoupper(mb_substr($companyName, 0, 32));
        $line2 = $date->format('d M Y') . '  |  ' . $plate . '  |  WellTrash CleanUP';
        imagestring($canvas, 4, 14, $targetH - 52, $line1, $lime);
        imagestring($canvas, 3, 14, $targetH - 28, $line2, $white);

        imagejpeg($canvas, $targetAbs, 78);
        imagedestroy($canvas);
    }
}
