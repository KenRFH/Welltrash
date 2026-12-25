<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Company;
use App\Models\User;
use App\Models\Pickup;
use Inertia\Inertia;

class AdminController extends Controller
{
    public function indexCompanies()
    {
        $companies = Company::with('user')->get()->map(function ($company) {
            $company->remaining_days = null;
            return $company;
        });

        return Inertia::render('Admin/Companies/Index', [
            'companies' => $companies
        ]);
    }

    public function showCompany(Company $company)
    {
        $company->load([
            'user',
            'pickupPoints',
            'pickups' => function ($q) {
                // History only: generated future schedules (a month ahead) would otherwise fill all 20 rows.
                $q->with(['cleanup:id,name', 'pickupPoint:id,name', 'backupPickups:id,parent_pickup_id,status'])
                    ->whereDate('pickup_date', '<=', Carbon::today())
                    ->orderByDesc('pickup_date')
                    ->orderByDesc('id')
                    ->take(20);
            }
        ]);
        
        $company->remaining_days = null;

        return Inertia::render('Admin/Companies/Show', [
            'company'   => $company,
            'operators' => User::where('role', 'CleanUP')->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    /** Waste pickup report PDF for one mitra; month (Y-m) optional, empty = all history. */
    public function companyReport(Request $request, Company $company)
    {
        $month = $request->validate(['month' => 'nullable|date_format:Y-m'])['month'] ?? null;
        $name = \Illuminate\Support\Str::slug($company->company_name) . '-' . ($month ?? 'semua');

        return $company->wasteReportPdf($month)->download("laporan-sampah-{$name}.pdf");
    }

    /**
     * Admin fallback when the operator app cannot submit (offline data past the 48h window, lost queue):
     * record the pickup by hand. Completing it fires the partner report email like any other path.
     */
    public function completePickup(Request $request, Pickup $pickup)
    {
        if (! in_array($pickup->status, ['scheduled', 'on_the_way', 'missed'], true)) {
            return back()->with('error', 'Hanya penjemputan yang belum selesai yang dapat diselesaikan manual.');
        }
        if (Carbon::parse($pickup->pickup_date)->isFuture()) {
            return back()->with('error', 'Jadwal penjemputan ini belum tiba.');
        }

        $validated = $request->validate([
            'cleanup_id'           => ['required', \Illuminate\Validation\Rule::exists('users', 'id')->where('role', 'CleanUP')],
            'trash_bag_count'      => 'nullable|integer|min:0',
            'organic_weight'       => 'nullable|numeric|min:0',
            'anorganic_weight'     => 'nullable|numeric|min:0',
            'residue_weight'       => 'nullable|numeric|min:0',
            'evidence_pickup_path' => 'nullable|image|max:5120',
            'has_remaining_trash'  => 'nullable|boolean',
            'remaining_trash_note' => 'nullable|string|max:500',
        ]);

        $bags = $request->filled('trash_bag_count') ? (int) $validated['trash_bag_count'] : null;
        $hasWeight = $request->filled('organic_weight') || $request->filled('anorganic_weight') || $request->filled('residue_weight');
        if (! ($bags > 0) && ! $hasWeight) {
            return back()->withErrors(['organic_weight' => 'Isi jumlah trash bag atau minimal satu berat sampah.']);
        }

        $backup = $pickup->completeWithPayload([
            'cleanup_id'           => (int) $validated['cleanup_id'],
            'organic_weight'       => (float) $request->input('organic_weight', 0),
            'anorganic_weight'     => (float) $request->input('anorganic_weight', 0),
            'residue_weight'       => (float) $request->input('residue_weight', 0),
            'trash_bag_count'      => $bags,
            'evidence_pickup_path' => $request->hasFile('evidence_pickup_path')
                ? $request->file('evidence_pickup_path')->store('pickups/evidence', 'public')
                : $pickup->evidence_pickup_path,
        ], $request->boolean('has_remaining_trash'), $validated['remaining_trash_note'] ?? null);

        return back()->with('success', $backup
            ? 'Penjemputan diselesaikan & tugas backup dibuat. Laporan dikirim ke email mitra.'
            : 'Penjemputan diselesaikan. Laporan dikirim ke email mitra.');
    }

    /**
     * Manually spawn a same-day backup pickup when a completed trip still left remaining trash at the partner.
     */
    public function createBackupPickup(Request $request, Pickup $pickup)
    {
        if ($pickup->status !== 'completed') {
            return back()->with('error', 'Tugas backup hanya dapat dibuat dari penjemputan yang sudah selesai.');
        }
        if ($pickup->backupPickups()->whereIn('status', ['scheduled', 'on_the_way'])->exists()) {
            return back()->with('error', 'Tugas backup aktif untuk penjemputan ini sudah tersedia.');
        }

        $validated = $request->validate([
            'cleanup_id'           => ['nullable', \Illuminate\Validation\Rule::exists('users', 'id')->where('role', 'CleanUP')],
            'remaining_trash_note' => 'nullable|string|max:500',
        ]);

        $pickup->createBackup(
            $validated['remaining_trash_note'] ?? null,
            ! empty($validated['cleanup_id']) ? (int) $validated['cleanup_id'] : null
        );

        return back()->with('success', 'Tugas backup penjemputan berhasil dibuat.');
    }

    public function resendPickupReport(Pickup $pickup)
    {
        if ($pickup->status !== 'completed') {
            return back()->with('error', 'Laporan hanya tersedia untuk penjemputan yang sudah selesai.');
        }
        $error = $pickup->sendReport();

        return $error
            ? back()->with('error', 'Email laporan gagal dikirim: ' . $error)
            : back()->with('success', 'Email laporan berhasil dikirim ulang ke ' . $pickup->company->user->email . '.');
    }

    /** Edit every company detail from the mitra list or detail page. Status has its own reviewed actions. */
    public function updateCompany(Request $request, Company $company)
    {
        $canEditLogin = $request->user()->hasRole(User::ACCOUNT_ROLES); // same limit as Kelola Akun

        $validated = $request->validate([
            'company_name'         => 'required|string|max:255',
            'legal_name'           => 'nullable|string|max:255',
            'representative_name'  => 'nullable|string|max:255',
            'representative_title' => 'nullable|string|max:255',
            'pic_name'             => 'required|string|max:255',
            'phone'                => 'required|string|max:20',
            'business_category'    => 'nullable|string|max:255',
            'address'              => 'required|string|max:255',
            'latitude'             => 'nullable|required_with:longitude|numeric|between:-90,90',
            'longitude'            => 'nullable|required_with:latitude|numeric|between:-180,180',
            'subscription_plan'    => 'required|string|in:Rumah Tangga (> 10km),Reguler,Prime,Premium+',
            'pickup_schedule'      => ['nullable', 'array', function ($attribute, $value, $fail) use ($request) {
                $max = in_array($request->subscription_plan, ['Prime', 'Premium+'], true) ? 7 : 5;
                if (count($value) > $max) {
                    $fail("Paket {$request->subscription_plan} maksimal {$max} hari penjemputan.");
                }
            }],
            'pickup_schedule.*'    => 'string|distinct|in:Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu',
            'signed_mou'           => 'nullable|file|mimes:pdf,jpeg,png,jpg|max:10240',
            'logo'                 => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
        ] + ($canEditLogin ? ['email' => 'required|string|email|max:255|unique:users,email,' . $company->user_id] : []));

        $fields = collect($validated)->except(['signed_mou', 'logo', 'email'])->all();
        $fields['pickup_schedule'] = $validated['pickup_schedule'] ?? [];

        $oldSchedule = $company->pickup_schedule ?? [];
        $scheduleChanged = array_diff($oldSchedule, $fields['pickup_schedule']) || array_diff($fields['pickup_schedule'], $oldSchedule);

        $company->fill($fields);
        if ($company->isDirty(['latitude', 'longitude'])) {
            $company->coordinates_source = $company->latitude === null ? null : 'manual';
        }

        $replaced = [];
        foreach (['signed_mou' => ['signed_mou_path', 'documents/mous'], 'logo' => ['logo_path', 'company-logos']] as $input => [$column, $folder]) {
            if ($request->hasFile($input)) {
                $replaced[] = $company->$column;
                $company->$column = $request->file($input)->store($folder, 'public');
            }
        }

        DB::transaction(function () use ($company, $validated, $scheduleChanged) {
            $company->save();
            if (isset($validated['email'])) {
                $company->user->update(['email' => $validated['email']]);
            }
            if ($scheduleChanged) {
                $company->regenerateUpcomingPickups();
            }
        });
        Storage::disk('public')->delete(array_filter($replaced));

        return back()->with('success', "Data {$company->company_name} berhasil diperbarui.");
    }

    public function updateCoordinates(Request $request, Company $company)
    {
        $validated = $request->validate([
            'latitude'  => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
        ]);

        $company->update([
            'latitude'           => (float) $validated['latitude'],
            'longitude'          => (float) $validated['longitude'],
            'coordinates_source' => 'manual',
        ]);

        if ($request->wantsJson()) {
            return response()->json([
                'success'   => true,
                'message'   => "Titik koordinat untuk {$company->company_name} berhasil diperbarui.",
                'latitude'  => (float) $validated['latitude'],
                'longitude' => (float) $validated['longitude'],
            ]);
        }

        return back()->with('success', "Titik koordinat untuk {$company->company_name} berhasil diperbarui.");
    }


    public function monitoringMap()
    {
        return Inertia::render('Admin/MonitoringMap');
    }

    public function pendingCompanies()
    {
        $companies = Company::where('subscription_status', 'pending')->with('user')->get();
        return Inertia::render('Admin/PendingCompanies', [
            'companies' => $companies
        ]);
    }

    public function approveCompany(Company $company)
    {
        $company->review(auth()->user(), [
            'subscription_status' => 'approved',
        ]);
        
        return back()->with('success', 'Perusahaan berhasil disetujui. Menunggu mitra untuk mengunggah bukti pembayaran.');
    }

    public function activateCompany(Company $company)
    {
        $company->review(auth()->user(), [
            'subscription_status' => 'active',
            'subscription_end_date' => null
        ]);
        
        \Illuminate\Support\Facades\Artisan::call('pickups:generate', [
            '--company' => $company->id
        ]);

        return back()->with('success', 'Perusahaan berhasil diaktifkan dan jadwal awal telah dibuat.');
    }

    public function toggleStatus(Company $company)
    {
        if ($company->subscription_status === 'active') {
            $company->review(auth()->user(), ['subscription_status' => 'inactive']);
            $msg = 'Akun mitra dinonaktifkan.';
        } elseif ($company->subscription_status === 'inactive') {
            $company->review(auth()->user(), ['subscription_status' => 'active']);
            $msg = 'Akun mitra diaktifkan.';
        } else {
            return back()->with('error', 'Hanya akun aktif/nonaktif yang dapat diubah statusnya.');
        }
        return back()->with('success', $msg);
    }

    public function rejectCompany(Request $request, Company $company)
    {
        $request->validate([
            'rejection_reason' => 'required|string',
        ]);

        $company->review($request->user(), [
            'subscription_status' => 'rejected',
            'rejection_reason' => $request->rejection_reason,
            'refund_evidence_path' => null,
        ]);

        return back()->with('success', 'Perusahaan berhasil ditolak.');
    }

    public function cancellationRequests()
    {
        $companies = Company::where('subscription_status', 'cancellation_requested')->with('user')->get();
        return Inertia::render('Admin/Companies/Cancellations', [
            'companies' => $companies
        ]);
    }

    public function approveCancellation(Company $company)
    {
        $company->delete();
        return back()->with('success', 'Company subscription cancelled and data removed.');
    }

    public function dashboard()
    {
        $companies = Company::with(['pickups' => function ($q) {
            $q->where('status', 'completed');
        }])->get();

        $trashStats = $companies->map(function ($c) {
            return [
                'company_name'   => $c->company_name,
                'subscription_plan' => $c->subscription_plan,
                'subscription_status' => $c->subscription_status,
                'organic'        => round($c->pickups->sum('organic_weight'), 2),
                'anorganic'      => round($c->pickups->sum('anorganic_weight'), 2),
                'residue'        => round($c->pickups->sum('residue_weight'), 2),
                'trash_bags'     => (int) $c->pickups->sum('trash_bag_count'),
                'total_pickups'  => $c->pickups->count(),
            ];
        });

        $totals = [
            'organic'       => round($trashStats->sum('organic'), 2),
            'anorganic'     => round($trashStats->sum('anorganic'), 2),
            'residue'       => round($trashStats->sum('residue'), 2),
            'trash_bags'    => (int) $trashStats->sum('trash_bags'),
            'total_pickups' => $trashStats->sum('total_pickups'),
            'total_companies' => $companies->count(),
            'active_companies' => $companies->where('subscription_status', 'active')->count(),
            'pending_companies' => Company::where('subscription_status', 'pending')->count(),
        ];

        return Inertia::render('Admin/Dashboard', [
            'trashStats' => $trashStats,
            'totals'     => $totals,
        ]);
    }

    /**
     * Get real-time coordinates of all active operators.
     */
    // ponytail: active fleet & partner coordinates endpoint; add geofencing alerts when scale exceeds 50 trucks.
    /**
     * ZIP of every pickup proof photo on one date, named by mitra so it can be forwarded as-is.
     */
    public function downloadEvidence(Request $request)
    {
        $date = $request->validate(['date' => 'required|date_format:Y-m-d'])['date'];
        $disk = \Illuminate\Support\Facades\Storage::disk('public');
        $pickups = Pickup::whereDate('pickup_date', $date)
            ->whereNotNull('evidence_pickup_path')
            ->with('company:id,company_name')
            ->get()
            ->filter(fn ($p) => $disk->exists($p->evidence_pickup_path));

        if ($pickups->isEmpty()) {
            return back()->with('error', 'Tidak ada foto bukti pada tanggal ini.');
        }

        $zipPath = tempnam(sys_get_temp_dir(), 'bukti');
        $zip = new \ZipArchive();
        $zip->open($zipPath, \ZipArchive::OVERWRITE);
        foreach ($pickups as $p) {
            $ext = pathinfo($p->evidence_pickup_path, PATHINFO_EXTENSION) ?: 'jpg';
            $name = \Illuminate\Support\Str::slug($p->company?->company_name ?? 'mitra') . "-{$p->status}-{$p->id}.{$ext}";
            $zip->addFile($disk->path($p->evidence_pickup_path), $name);
        }
        $zip->close();

        return response()->download($zipPath, "bukti-penjemputan-{$date}.zip")->deleteFileAfterSend();
    }

    public function liveLocations(Request $request)
    {
        $today = Carbon::today()->toDateString();
        // Crew GPS is always live; mitra statuses and the pickup table follow the chosen date.
        $date = $request->validate(['date' => 'nullable|date_format:Y-m-d'])['date'] ?? $today;
        $cleanups = User::where('role', 'CleanUP')
            ->select('id', 'name', 'email', 'vehicle_id', 'current_lat', 'current_lng', 'last_location_at')
            ->with([
                'vehicle:id,name,license_plate,type,capacity',
                'attendances' => function ($q) use ($today) {
                    $q->whereDate('date', $today)->latest('id');
                },
                'pickups' => function ($q) use ($today) {
                    $q->whereDate('pickup_date', $today)
                      ->whereIn('status', ['on_the_way', 'scheduled'])
                      ->with(['company:id,company_name,address,latitude,longitude', 'pickupPoint:id,name,address,latitude,longitude']);
                },
            ])
            ->get()
            ->map(function ($cleanup) {
                $todayAttendance = $cleanup->attendances->first();
                $lat = $cleanup->current_lat ?? ($todayAttendance?->clock_in_lat ? (float) $todayAttendance->clock_in_lat : null);
                $lng = $cleanup->current_lng ?? ($todayAttendance?->clock_in_lng ? (float) $todayAttendance->clock_in_lng : null);

                $activeTask = $cleanup->pickups->firstWhere('status', 'on_the_way')
                    ?? $cleanup->pickups->firstWhere('status', 'scheduled');

                $isOnline = (bool) ($todayAttendance && $todayAttendance->clock_in_at && !$todayAttendance->clock_out_at);

                return [
                    'id'               => $cleanup->id,
                    'name'             => $cleanup->name,
                    'current_lat'      => $lat,
                    'current_lng'      => $lng,
                    'last_seen'        => ($cleanup->last_location_at ?? $todayAttendance?->clock_in_at)?->toIso8601String(),
                    'last_location_at' => $cleanup->last_location_at?->locale('id')->diffForHumans() ?? ($isOnline ? 'Hadir hari ini' : 'Belum aktif'),
                    'is_online'        => (bool) $isOnline,
                    'vehicle'          => $cleanup->vehicle ? [
                        'id'            => $cleanup->vehicle->id,
                        'name'          => $cleanup->vehicle->name,
                        'license_plate' => $cleanup->vehicle->license_plate,
                        'type'          => $cleanup->vehicle->type,
                        'capacity'      => $cleanup->vehicle->capacity,
                    ] : null,
                    'active_task'      => $activeTask ? [
                        'id'           => $activeTask->id,
                        'status'       => $activeTask->status,
                        'company_name' => $activeTask->destination()['name'],
                        'address'      => $activeTask->destination()['address'],
                        'dest_lat'     => $activeTask->destination()['lat'],
                        'dest_lng'     => $activeTask->destination()['lng'],
                    ] : null,
                ];
            });

        if ($request->boolean('crew_only')) { // polled every 5 seconds: only what moves
            return response()->json(['cleanups' => $cleanups]);
        }

        // Mitra / Companies (koordinat kosong dikirim null; isi via picker admin atau `php artisan companies:geocode`)
        $companies = Company::whereNotNull('address')
            ->where('address', '!=', '')
            ->where('subscription_status', '!=', 'rejected')
            ->with(['pickups' => function ($q) use ($date) {
                $q->whereDate('pickup_date', $date)
                  ->with(['cleanup.vehicle', 'vehicle']);
            }])
            ->get()
            ->map(function ($c) {
                $hasCoords = $c->latitude !== null && $c->longitude !== null && (float) $c->latitude != 0.0;

                $todayPickup = $c->pickups->firstWhere('status', 'completed')
                    ?? $c->pickups->firstWhere('status', 'on_the_way')
                    ?? $c->pickups->first();

                $status = $todayPickup ? $todayPickup->status : 'none';
                $totalWeight = $todayPickup ? (float) (($todayPickup->organic_weight ?? 0) + ($todayPickup->anorganic_weight ?? 0) + ($todayPickup->residue_weight ?? 0)) : 0;
                $assignedVehicle = $todayPickup?->vehicle ?? $todayPickup?->cleanup?->vehicle;

                return [
                    'id'                  => $c->id,
                    'company_name'        => $c->company_name,
                    'pic_name'            => $c->pic_name,
                    'phone'               => $c->phone,
                    'address'             => $c->address,
                    'latitude'            => $hasCoords ? (float) $c->latitude : null,
                    'longitude'           => $hasCoords ? (float) $c->longitude : null,
                    'status'              => $status, // 'completed' | 'on_the_way' | 'scheduled' | 'failed' | 'none'
                    'subscription_plan'   => $c->subscription_plan,
                    'business_category'   => $c->business_category,
                    'driver_name'         => $todayPickup?->cleanup?->name,
                    'vehicle_name'        => $assignedVehicle?->name,
                    'vehicle_plate'       => $assignedVehicle?->license_plate,
                    'vehicle_type'        => $assignedVehicle?->type,
                    'total_weight'        => $totalWeight,
                    'organic_weight'      => (float) ($todayPickup?->organic_weight ?? 0),
                    'anorganic_weight'    => (float) ($todayPickup?->anorganic_weight ?? 0),
                    'residue_weight'      => (float) ($todayPickup?->residue_weight ?? 0),
                    'trash_bag_count'     => (int) ($todayPickup?->trash_bag_count ?? 0),
                    'evidence_url'        => $todayPickup?->evidence_pickup_path ? asset('storage/' . $todayPickup->evidence_pickup_path) : null,
                    'cancellation_reason' => $todayPickup?->cancellation_reason,
                    'pickup_id'           => $todayPickup?->id,
                    'pickup_time'         => $todayPickup?->updated_at?->format('H:i'),
                    'detail_url'          => route('admin.companies.show', $c->id),
                ];
            });

        // OTW on top, then handled pickups newest first (earliest at the bottom), then not-yet-handled ones
        $order = ['on_the_way' => 0, 'completed' => 1, 'failed' => 1, 'scheduled' => 2, 'missed' => 3];
        $pickups = Pickup::whereDate('pickup_date', $date)
            ->with(['company:id,company_name,address,latitude,longitude', 'pickupPoint:id,name,address,latitude,longitude', 'cleanup:id,name,vehicle_id', 'cleanup.vehicle:id,license_plate', 'vehicle:id,license_plate', 'crew:id,name'])
            ->get()
            ->sortBy(fn ($p) => [
                $order[$p->status] ?? 9,
                in_array($p->status, ['scheduled', 'missed'], true) ? 0 : -($p->updated_at?->timestamp ?? 0),
                $p->destination()['name'],
            ])
            ->values()
            ->map(fn ($p) => [
                'id'            => $p->id,
                'company_id'    => $p->company_id,
                'company_name'  => $p->destination()['name'],
                'address'       => $p->destination()['address'],
                'status'        => $p->status,
                'is_backup'     => (bool) $p->parent_pickup_id,
                'crew'          => $p->crew->pluck('name')->sort()->values(),
                'vehicle_plate' => ($p->vehicle ?? $p->cleanup?->vehicle)?->license_plate,
                'evidence_url'  => $p->evidence_pickup_path ? asset('storage/' . $p->evidence_pickup_path) : null,
                'total_weight'  => (float) (($p->organic_weight ?? 0) + ($p->anorganic_weight ?? 0) + ($p->residue_weight ?? 0)),
                'note'          => $p->cancellation_reason,
                'updated_time'  => in_array($p->status, ['scheduled', 'missed'], true) ? null : $p->updated_at?->format('H:i'),
            ]);

        return response()->json([
            'date'      => $date,
            'cleanups'  => $cleanups,
            'companies' => $companies,
            'pickups'   => $pickups,
            // Plan Prioritas per kendaraan on this date; the page matches company_ids to the mitra statuses above.
            'plans'     => \App\Models\VehiclePriority::whereDate('date', $date)
                ->with('vehicle:id,name,license_plate')
                ->get(['vehicle_id', 'company_id'])
                ->groupBy('vehicle_id')
                ->map(fn ($rows) => [
                    'vehicle_id'  => $rows->first()->vehicle_id,
                    'name'        => $rows->first()->vehicle?->name,
                    'plate'       => $rows->first()->vehicle?->license_plate,
                    'company_ids' => $rows->pluck('company_id')->values(),
                ])
                ->sortBy('name')
                ->values(),
        ]);
    }

    /**
     * Geocode alamat mitra via Nominatim (OpenStreetMap).
     * Mengembalikan [null, null] bila tidak ditemukan — sengaja TIDAK memakai koordinat tebakan,
     * agar titik yang tidak akurat tidak tersimpan permanen ke database.
     * Catatan: kebijakan Nominatim maksimal 1 request/detik; jangan panggil dari dalam request web.
     */
    public static function resolveCompanyCoordinates(string $address): array
    {
        $cleanAddress = trim($address);
        if ($cleanAddress === '') {
            return [null, null];
        }

        $hasJember = str_contains(strtolower($cleanAddress), 'jember');
        $queries = [$hasJember ? $cleanAddress : "{$cleanAddress}, Jember"];

        $simplified = preg_replace('/(rt|rw|no|kel|kec)\.?\s*\d+/i', '', $cleanAddress);
        $simplified = preg_replace('/[,\.\-]+/', ' ', $simplified);
        $simplified = trim(preg_replace('/\s+/', ' ', $simplified));
        if ($simplified !== $cleanAddress && $simplified !== '') {
            $queries[] = $hasJember ? $simplified : "{$simplified}, Jember";
        }

        foreach ($queries as $i => $q) {
            if ($i > 0) {
                sleep(1); // patuhi rate limit Nominatim
            }
            try {
                $res = Http::withHeaders([
                    'User-Agent' => 'WelltrashApp/1.0 (info@welltrash.com)',
                    'Accept'     => 'application/json',
                ])->timeout(5)->get('https://nominatim.openstreetmap.org/search', [
                    'format'       => 'json',
                    'q'            => $q,
                    'limit'        => 1,
                    'countrycodes' => 'id',
                ]);

                $first = $res->successful() ? ($res->json()[0] ?? null) : null;
                if ($first && isset($first['lat'], $first['lon'])) {
                    return [(float) $first['lat'], (float) $first['lon']];
                }
            } catch (\Throwable) {
            }
        }

        return [null, null];
    }
}
