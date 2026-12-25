<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use App\Models\Company;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;

class CompanyController extends Controller
{
    public function dashboard()
    {
        $user = Auth::user();

        // Redirect to registration if the user doesn't have a company profile
        if (!$user->company) {
            return redirect()->route('company.register');
        }

        if ($user->company->subscription_status === 'pending') {
            return Inertia::render('Company/Pending');
        }

        if ($user->company->subscription_status === 'rejected') {
            return Inertia::render('Company/Rejected', [
                'company' => $user->company
            ]);
        }

        if ($user->company->subscription_status === 'approved') {
            return Inertia::render('Company/AwaitingPayment', [
                'banks' => config('company.banks'),
                'company' => $user->company
            ]);
        }

        if ($user->company->subscription_status === 'payment_uploaded') {
            return Inertia::render('Company/PendingActivation');
        }

        if ($user->company->subscription_status === 'inactive') {
            return Inertia::render('Company/Inactive');
        }

        $company = $user->company;

        $allowedPlans = ['Rumah Tangga (> 10km)', 'Reguler', 'Prime', 'Premium+'];
        if (!in_array($company->subscription_plan, $allowedPlans)) {
            return redirect()->route('company.mitra')->with('error', 'Akses dashboard hanya tersedia untuk paket Rumah Tangga (> 10km), Reguler, Prime, dan Premium+.');
        }


        $totalOrganic = $company->pickups()->where('status', 'completed')->sum('organic_weight') ?? 0;
        $totalAnorganic = $company->pickups()->where('status', 'completed')->sum('anorganic_weight') ?? 0;
        $totalResidue = $company->pickups()->where('status', 'completed')->sum('residue_weight') ?? 0;
        $totalTrashBags = (int) ($company->pickups()->where('status', 'completed')->sum('trash_bag_count') ?? 0);

        // Calculate Weekly Statistics for the current month
        $currentMonthPickups = $company->pickups()
            ->where('status', 'completed')
            ->whereMonth('pickup_date', \Carbon\Carbon::now()->month)
            ->whereYear('pickup_date', \Carbon\Carbon::now()->year)
            ->get();

        $weeklyStatistics = [
            ['week' => 'Mg 1', 'organic' => 0, 'anorganic' => 0],
            ['week' => 'Mg 2', 'organic' => 0, 'anorganic' => 0],
            ['week' => 'Mg 3', 'organic' => 0, 'anorganic' => 0],
            ['week' => 'Mg 4', 'organic' => 0, 'anorganic' => 0],
        ];

        foreach ($currentMonthPickups as $pickup) {
            $day = \Carbon\Carbon::parse($pickup->pickup_date)->day;
            $weekIndex = min((int) ceil($day / 7) - 1, 3); // Group days 22-31 into week 4

            $weeklyStatistics[$weekIndex]['organic'] += $pickup->organic_weight ?? 0;
            $weeklyStatistics[$weekIndex]['anorganic'] += $pickup->anorganic_weight ?? 0;
        }

        $kgExpr = \Illuminate\Support\Facades\DB::raw('COALESCE(organic_weight,0) + COALESCE(anorganic_weight,0) + COALESCE(residue_weight,0)');
        $monthKg = fn ($date) => (float) $company->pickups()->where('status', 'completed')
            ->whereYear('pickup_date', $date->year)->whereMonth('pickup_date', $date->month)->sum($kgExpr);

        $upcoming = $company->pickups()
            ->whereIn('status', ['scheduled', 'on_the_way'])
            ->whereDate('pickup_date', '>=', \Carbon\Carbon::today())
            ->orderBy('pickup_date')->orderBy('pickup_point_id')->limit(3)
            ->with('pickupPoint:id,name')
            ->get(['id', 'pickup_date', 'status', 'pickup_point_id']);

        $recent = $company->pickups()
            ->where('status', 'completed')
            ->orderByDesc('pickup_date')->limit(5)
            ->with('pickupPoint:id,name')
            ->get(['id', 'pickup_date', 'pickup_point_id', 'organic_weight', 'anorganic_weight', 'residue_weight', 'trash_bag_count']);

        // Per-point totals for this month (only partners with several pickup points)
        $pointsSummary = $company->pickupPoints()->get(['id', 'name', 'is_active'])
            ->map(function ($pt) use ($company, $kgExpr) {
                $q = fn () => $company->pickups()->where('pickup_point_id', $pt->id)->where('status', 'completed')
                    ->whereYear('pickup_date', now()->year)->whereMonth('pickup_date', now()->month);

                return [
                    'id'     => $pt->id,
                    'name'   => $pt->name,
                    'active' => $pt->is_active,
                    'trips'  => $q()->count(),
                    'kg'     => round((float) $q()->sum($kgExpr), 1),
                    'bags'   => (int) $q()->sum('trash_bag_count'),
                ];
            })
            ->filter(fn ($row) => $row['active'] || $row['trips'] > 0) // inactive points only while they have data
            ->values();

        // Trashbag per bulan, 6 bulan terakhir (termasuk bulan ini)
        $from = \Carbon\Carbon::now()->startOfMonth()->subMonthsNoOverflow(5);
        $bagsByMonth = $company->pickups()
            ->where('status', 'completed')
            ->whereDate('pickup_date', '>=', $from)
            ->get(['pickup_date', 'trash_bag_count'])
            ->groupBy(fn ($p) => \Carbon\Carbon::parse($p->pickup_date)->format('Y-m'))
            ->map(fn ($g) => (int) $g->sum('trash_bag_count'));
        $monthlyTrashBags = collect(range(0, 5))->map(function ($i) use ($from, $bagsByMonth) {
            $m = $from->copy()->addMonthsNoOverflow($i);
            return ['month' => $m->format('Y-m'), 'bags' => $bagsByMonth[$m->format('Y-m')] ?? 0];
        })->values();

        return Inertia::render('Company/Dashboard', [
            'company' => $company,
            'monthly_trash_bags' => $monthlyTrashBags,
            'points_summary' => $pointsSummary,
            'month_kg' => [
                'this' => $monthKg(\Carbon\Carbon::now()),
                'last' => $monthKg(\Carbon\Carbon::now()->subMonthNoOverflow()),
            ],
            'upcoming' => $upcoming,
            'recent' => $recent,
            'statistics' => [
                'total_organic' => $totalOrganic,
                'total_anorganic' => $totalAnorganic,
                'total_residue' => $totalResidue,
                'total_trash_bags' => $totalTrashBags,
            ],
            'weekly_statistics' => $weeklyStatistics,
        ]);
    }

    public function register()
    {
        $user = Auth::user();
        if ($user->company) {
            return redirect()->route('company.dashboard');
        }

        return Inertia::render('Company/Register');
    }

    public function reregister()
    {
        $user = Auth::user();
        if ($user->company && $user->company->subscription_status === 'rejected') {
            $user->company->delete();
        }
        return redirect()->route('company.register');
    }

    public function storePayment(Request $request)
    {
        $request->validate([
            'payment_evidence' => 'required|file|mimes:jpeg,png,jpg,pdf|max:5120',
        ]);

        $company = Auth::user()->company;
        if ($company && $company->subscription_status === 'approved') {
            $path = $request->file('payment_evidence')->store('documents/payments', 'public');
            $company->update([
                'payment_evidence_path' => $path,
                'subscription_status' => 'payment_uploaded'
            ]);
            return redirect()->route('company.dashboard')->with('success', 'Bukti pembayaran berhasil diunggah. Menunggu aktivasi admin.');
        }

        return back()->with('error', 'Tidak dapat mengunggah pembayaran pada status saat ini.');
    }

    public function history()
    {
        $user = Auth::user();

        if (!$user->company) {
            return redirect()->route('company.register');
        }

        $company = $user->company;

        $allowedPlans = ['Rumah Tangga (> 10km)', 'Reguler', 'Prime', 'Premium+'];
        if (!in_array($company->subscription_plan, $allowedPlans)) {
            return redirect()->route('company.mitra')->with('error', 'Fitur ini hanya tersedia untuk paket Rumah Tangga (> 10km), Reguler, Prime, dan Premium+.');
        }


        $pickups = $company->pickups()->with(['cleanup', 'pickupPoint:id,name'])
            ->where(function ($query) {
                $query->whereDate('pickup_date', '<', \Carbon\Carbon::today()->toDateString())
                      ->orWhereIn('status', ['completed', 'failed']);
            })
            ->orderBy('pickup_date', 'desc')
            ->paginate(5);

        return Inertia::render('Company/History', [
            'company' => $company,
            'pickups' => $pickups
        ]);
    }

    public function laporanPdf()
{
    $user = Auth::user();

    if (!$user->company) {
        return redirect()->route('company.register');
    }

    $company = $user->company;

    $allowedPlans = ['Rumah Tangga (> 10km)', 'Reguler', 'Prime', 'Premium+'];

    if (!in_array($company->subscription_plan, $allowedPlans)) {
        return redirect()->route('company.mitra')
            ->with('error', 'Fitur ini hanya tersedia untuk paket Rumah Tangga (> 10km), Reguler, Prime, dan Premium+.');
    }


    try {
        $pdf = $company->wasteReportPdf();

        return $pdf->stream('laporan-sampah.pdf');

    } catch (\Exception $e) {
        \Log::error('Laporan PDF Error: ' . $e->getMessage());
        return back()->with('error', 'Gagal mengunduh laporan. Silakan coba lagi.');
    }
}

    public function store(Request $request)
    {
        $request->validate([
            'company_name' => 'required|string|max:255',
            'pic_name' => 'required|string|max:255',
            'address' => 'required|string|max:255',
            'latitude' => 'nullable|numeric|between:-90,90',
            'longitude' => 'nullable|numeric|between:-180,180',
            'phone' => 'required|string|max:20',
            'business_category' => 'nullable|string|max:255',
            'subscription_plan' => 'required|string|in:Rumah Tangga (> 10km),Reguler,Prime,Premium+',
            'signed_mou' => 'required|file|mimes:pdf|max:10240',
            'pickup_schedule' => [
                'nullable',
                'array',
                function ($attribute, $value, $fail) use ($request) {
                    $plan = $request->subscription_plan;
                    if ($plan === 'Request') return; // no schedule needed
                    if (empty($value)) {
                        $fail('Jadwal penjemputan wajib dipilih.');
                        return;
                    }
                    $maxDays = in_array($plan, ['Prime', 'Premium+']) ? 7 : 5;
                    if (count($value) > $maxDays) {
                        $fail("Paket {$plan} maksimal hanya dapat memilih {$maxDays} hari penjemputan.");
                    }
                }
            ],
            'pickup_schedule.*' => 'string|in:Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu',
        ]);

        $lat = $request->filled('latitude') ? (float) $request->latitude : null;
        $lng = $request->filled('longitude') ? (float) $request->longitude : null;

        // ponytail: fallback geocoding via OpenStreetMap Nominatim; upgrade to Google Geocoding API if rate limits exceeded.
        if (is_null($lat) || is_null($lng)) {
            $query = $request->address;
            if (!str_contains(strtolower($query), 'jember')) {
                $query .= ', Jember';
            }
            try {
                $geoRes = Http::withHeaders(['User-Agent' => 'WelltrashApp/1.0'])
                    ->timeout(3)
                    ->get('https://nominatim.openstreetmap.org/search', [
                        'format' => 'json',
                        'q'      => $query,
                        'limit'  => 1,
                    ]);
                if ($geoRes->successful() && !empty($geoRes->json())) {
                    $first = $geoRes->json()[0];
                    $lat = (float) $first['lat'];
                    $lng = (float) $first['lon'];
                }
            } catch (\Throwable) {
            }
        }

        $user = Auth::user();

        $signedMouPath = $request->file('signed_mou')->store('documents/mous', 'public');

        Company::create([
            'user_id' => $user->id,
            'company_name' => $request->company_name,
            'pic_name' => $request->pic_name,
            'address' => $request->address,
            'latitude' => $lat,
            'longitude' => $lng,
            'phone' => $request->phone,
            'business_category' => $request->business_category,
            'subscription_plan' => $request->subscription_plan,
            'subscription_status' => 'pending', 
            'signed_mou_path' => $signedMouPath,
            'pickup_schedule' => $request->pickup_schedule,
            'payment_evidence_path' => null,
        ]);

        return redirect()->route('company.dashboard')->with('success', 'Registration submitted back for approval.');
    }

    public function schedule()
    {
        $user = Auth::user();
        if (!$user->company) {
            return redirect()->route('company.register');
        }


        $allowedPlans = ['Rumah Tangga (> 10km)', 'Reguler', 'Prime', 'Premium+'];
        if (!in_array($user->company->subscription_plan, $allowedPlans)) {
            return redirect()->route('company.mitra')->with('error', 'Fitur ini hanya tersedia untuk paket Rumah Tangga (> 10km), Reguler, Prime, dan Premium+.');
        }

        // Only active companies can manage normal schedules
        if ($user->company->subscription_status !== 'active') {
            return redirect()->route('company.dashboard')->with('error', 'Status langganan Anda belum aktif.');
        }

        // Fetch their current schedule and the pickups generated for them
        $company = $user->company;
        $pickups = $company->pickups()->with('pickupPoint:id,name')
            ->whereDate('pickup_date', '>=', \Carbon\Carbon::today()->toDateString())
            ->orderBy('pickup_date', 'asc')
            ->orderBy('pickup_point_id')
            ->paginate(10);

        return Inertia::render('Company/Schedule', [
            'company' => $company,
            'pickups' => $pickups
        ]);
    }

    public function updateSchedule(Request $request)
    {
        $request->validate([
            'pickup_schedule' => [
                'required',
                'array',
                'min:1',
                function ($attribute, $value, $fail) use ($request) {
                    $company = Auth::user()->company;
                    $plan = $company ? $company->subscription_plan : null;
                    $maxDays = in_array($plan, ['Prime', 'Premium+']) ? 7 : 5;
                    if (count($value) > $maxDays) {
                        $fail("Paket {$plan} maksimal hanya dapat memilih {$maxDays} hari penjemputan.");
                    }
                }
            ],
            'pickup_schedule.*' => 'string|in:Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu',
        ]);

        $company = Auth::user()->company;

        
        // 1. Update the schedule
        $company->update([
            'pickup_schedule' => $request->pickup_schedule
        ]);

        // 2. Rebuild upcoming not-started pickups from the new schedule (backup trips are kept)
        $company->regenerateUpcomingPickups();

        return back()->with('success', 'Jadwal berhasil diperbarui dan jadwal pengambilan mendatang telah disesuaikan.');
    }

    public function unsubscribeRequest()
    {
        $user = Auth::user();
        
        if ($user->company && $user->company->subscription_status === 'active') {
            $user->company->update(['subscription_status' => 'cancellation_requested']);
            return back()->with('success', 'Permintaan pembatalan layanan telah dikirim ke Admin.');
        }

        return back()->with('error', 'Tidak dapat memproses permintaan.');
    }

    public function mitra()
    {
        $user = Auth::user();
        if (!$user->company) {
            return redirect()->route('company.register');
        }

        $company = $user->company;
 
        return Inertia::render('Company/Mitra', [
            'company' => $company,
            'pickup_points' => $company->pickupPoints()->where('is_active', true)->get(['id', 'name', 'address', 'latitude', 'longitude']),
            'email' => $user->email,
        ]);
    }

    public function updateLogo(Request $request)
    {
        $company = Auth::user()->company;
        abort_unless($company, 404);

        $request->validate([
            'logo' => 'required|image|mimes:jpg,jpeg,png,webp|max:2048',
        ], [
            'logo.image' => 'File harus berupa gambar.',
            'logo.mimes' => 'Format gambar harus JPG, PNG, atau WEBP.',
            'logo.max' => 'Ukuran gambar maksimal 2 MB.',
        ]);

        $old = $company->logo_path;
        $company->update(['logo_path' => $request->file('logo')->store('company-logos', 'public')]);
        if ($old) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($old);
        }

        return back()->with('success', 'Foto profil berhasil diperbarui.');
    }

    public function updateCoordinates(Request $request)
    {
        $company = Auth::user()->company;
        abort_unless($company, 404);

        $validated = $request->validate([
            'latitude'  => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
        ]);

        // 'manual' keeps the geocoder from overwriting a point the mitra chose
        $company->update([
            'latitude'           => (float) $validated['latitude'],
            'longitude'          => (float) $validated['longitude'],
            'coordinates_source' => 'manual',
        ]);

        return back()->with('success', 'Titik koordinat penjemputan berhasil diperbarui.');
    }

    public function upgradeService(Request $request)
    {
        $request->validate([
            'subscription_plan' => 'required|string|in:Rumah Tangga (> 10km),Reguler,Prime,Premium+'
        ]);

        $customMessages = 'Permintaan peningkatan layanan ke ' . $request->subscription_plan . ' berhasil diajukan.';
        
        $company = Auth::user()->company;
        if ($company) {
            // Alternatively, in a real app this might go to 'pending approval'. But here we just update it.
            $company->update([
                'subscription_plan' => $request->subscription_plan
            ]);
            return back()->with('success', $customMessages);
        }

        return back()->with('error', 'Gagal memproses peningkatan layanan.');
    }

    public function billing()
    {
        $user = Auth::user();
        if (!$user->company) {
            return redirect()->route('company.register');
        }

        $company = $user->company;
 
        return Inertia::render('Company/Billing', [
            'company' => $company,
            'banks' => config('company.banks'),
        ]);
    }

    public function uploadPayment(Request $request)
    {
        if ($request->hasFile('payment_evidence')) {
            $file = $request->file('payment_evidence');
            if (!$file->isValid()) {
                return back()->withErrors([
                    'payment_evidence' => 'Gagal mengunggah file. Pastikan ukuran file tidak melebihi 2MB.'
                ]);
            }
        }

        $request->validate([
            'payment_evidence' => 'required|file|mimes:jpeg,png,jpg,pdf|max:2048',
        ], [
            'payment_evidence.required' => 'Bukti pembayaran wajib diunggah.',
            'payment_evidence.file' => 'Bukti pembayaran harus berupa file.',
            'payment_evidence.mimes' => 'Format file harus jpeg, png, jpg, atau pdf.',
            'payment_evidence.max' => 'Ukuran file maksimal adalah 2MB.',
        ]);

        $company = Auth::user()->company;
        if ($company) {
            $paymentEvidencePath = $request->file('payment_evidence')->store('documents/payments', 'public');
            
            $company->update([
                'payment_evidence_path' => $paymentEvidencePath,
                'subscription_status' => 'payment_uploaded',
            ]);

            return back()->with('success', 'Bukti pembayaran berhasil diunggah. Menunggu verifikasi dan aktivasi oleh admin.');
        }

        return back()->with('error', 'Gagal memproses pembayaran.');
    }

    public function activities()
    {
        $user = Auth::user();
        if (!$user->company) {
            return redirect()->route('company.register');
        }

        $company = $user->company;


        $allowedPlans = ['Rumah Tangga (> 10km)', 'Reguler', 'Prime', 'Premium+'];
        if (!in_array($company->subscription_plan, $allowedPlans)) {
            return redirect()->route('company.mitra')->with('error', 'Fitur ini hanya tersedia untuk paket Rumah Tangga (> 10km), Reguler, Prime, dan Premium+.');
        }

        $activities = $company->activities()
            ->orderBy('activity_date', 'desc')
            ->paginate(5);

        return Inertia::render('Company/Activities', [
            'company' => $company,
            'activities' => $activities,
            'plan' => $company->subscription_plan
        ]);
    }

    /**
     * Get live GPS tracking for today's pickup if currently on the way.
     */
    // ponytail: single active OTW operator tracking per company; expand to multi-route if company has multiple daily pickups.
    public function activeTracking()
    {
        $company = Auth::user()->company;
        if (!$company) {
            return response()->json(['tracking_active' => false]);
        }

        $today = Carbon::today()->toDateString();
        $activePickup = $company->pickups()
            ->with([
                'cleanup' => function ($q) {
                    $q->select('id', 'name', 'vehicle_id', 'current_lat', 'current_lng', 'last_location_at')
                      ->with('vehicle:id,name,license_plate,type,capacity');
                },
                'vehicle:id,name,license_plate,type,capacity',
            ])
            ->whereDate('pickup_date', $today)
            ->where('status', 'on_the_way')
            ->latest()
            ->first();

        if (!$activePickup || !$activePickup->cleanup) {
            return response()->json(['tracking_active' => false]);
        }

        $cleanup = $activePickup->cleanup;
        $assignedVehicle = $activePickup->vehicle ?? $cleanup->vehicle;

        // The truck is where its freshest phone is: any crew member on shift in the same vehicle, not only whoever pressed OTW.
        $located = ! $assignedVehicle ? $cleanup : (User::where('role', 'CleanUP')
            ->where('vehicle_id', $assignedVehicle->id)
            ->whereNotNull('current_lat')
            ->whereNotNull('last_location_at')
            ->where(fn ($q) => $q->whereKey($cleanup->id)->orWhereHas('attendances', fn ($a) => $a
                ->whereDate('date', $today)->whereNotNull('clock_in_at')->whereNull('clock_out_at')))
            ->orderByDesc('last_location_at')
            ->first() ?? $cleanup);

        return response()->json([
            'tracking_active' => true,
            'pickup' => [
                'id'          => $activePickup->id,
                'status'      => $activePickup->status,
                'pickup_date' => $activePickup->pickup_date,
            ],
            'driver' => [
                'name'             => $cleanup->name,
                'lat'              => $located->current_lat,
                'lng'              => $located->current_lng,
                'last_updated'     => $located->last_location_at?->locale('id')->diffForHumans(),
                'is_recent'        => $located->last_location_at && $located->last_location_at->gt(Carbon::now()->subMinutes(5)),
            ],
            'vehicle' => $assignedVehicle ? [
                'name'          => $assignedVehicle->name,
                'license_plate' => $assignedVehicle->license_plate,
                'type'          => $assignedVehicle->type,
                'capacity'      => $assignedVehicle->capacity,
            ] : null,
            'destination' => (fn ($d) => [
                'company_name' => $d['name'],
                'address'      => $d['address'],
                'lat'          => $d['lat'],
                'lng'          => $d['lng'],
            ])($activePickup->setRelation('company', $company)->loadMissing('pickupPoint')->destination()),
        ]);
    }
}
