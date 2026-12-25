<?php

// ponytail: single unified operator mobile API controller; split into domain controllers when operator features expand into vehicle tracking / telemetry.
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Company;
use App\Models\CompanyActivity;
use App\Models\LeaveRequest;
use App\Models\OvertimeRequest;
use App\Models\Pickup;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\HrisService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

defined('DAILY_RATE')     || define('DAILY_RATE', 67692);
defined('MIN_WORK_HOURS') || define('MIN_WORK_HOURS', 8);

class OperatorApiController extends Controller
{
    /**
     * Operator login via mobile app.
     * Authenticates against HRIS as Single Source of Truth, with local fallback.
     */
    public function login(Request $request, HrisService $hrisService): JsonResponse
    {
        $request->validate([
            'email'       => 'required|string',
            'password'    => 'required|string',
            'device_name' => 'nullable|string|max:100',
            'remember'    => 'nullable|boolean',
        ]);

        $identifier = trim($request->input('email') ?? $request->input('username') ?? '');
        $password = $request->input('password');

        $user = null;

        // 1. Authenticate with HRIS (Single Source of Truth)
        if ($hrisService->isConfigured()) {
            try {
                $hrisData = $hrisService->verifyCredentials($identifier, $password);

                if ($hrisData !== null) {
                    if (!empty($hrisData['verified'])) {
                        $hrisUser = $hrisData['user'];

                        if (!($hrisUser['is_active'] ?? true)) {
                            return response()->json([
                                'success' => false,
                                'message' => 'Akun karyawan Anda dinonaktifkan di HRIS. Silakan hubungi Direktur/Manajemen.',
                            ], 403);
                        }

                        $user = $hrisService->syncUserFromHrisData($hrisUser, $password);
                    } else {
                        // HRIS answered "tidak" (kredensial salah atau akun dinonaktifkan)
                        $candidate = User::where('email', $identifier)
                            ->orWhere('employee_code', strtoupper($identifier))
                            ->first();

                        // Karyawan internal tidak boleh fallback ke password lokal jika HRIS menolak
                        if ($candidate && $candidate->employee_code) {
                            $isInactive = !empty($hrisData['message']) && (
                                str_contains(strtolower($hrisData['message']), 'tidak aktif') ||
                                str_contains(strtolower($hrisData['message']), 'dinonaktifkan')
                            );

                            return response()->json([
                                'success' => false,
                                'message' => $isInactive
                                    ? 'Akun karyawan Anda dinonaktifkan di HRIS. Silakan hubungi Direktur/Manajemen.'
                                    : 'Email/kode karyawan atau password salah.',
                            ], $isInactive ? 403 : 401);
                        }
                    }
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('HRIS auth connection warning: ' . $e->getMessage());
            }
        }

        // 2. Fallback to local authentication (if HRIS offline or local account)
        if (!$user) {
            $user = User::where('email', $identifier)
                ->orWhere('employee_code', strtoupper($identifier))
                ->first();

            if (!$user || !Hash::check($password, $user->password)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Email/kode karyawan atau password salah.',
                ], 401);
            }
        }

        if ($user->is_active === false) {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda dinonaktifkan. Hubungi admin.',
            ], 403);
        }

        if (! $user->hasRole(User::APP_ROLES)) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Akun ini tidak memiliki akses aplikasi operasional.',
            ], 403);
        }

        $remember = $request->has('remember') ? $request->boolean('remember') : true;
        $expiresAt = $remember ? null : now()->addHours(12);
        $token = $user->createToken($request->device_name ?: 'android-operator', ['*'], $expiresAt)->plainTextToken;
        $user->load('vehicle:id,name,license_plate,type,capacity');

        return response()->json([
            'success'  => true,
            'message'  => 'Login berhasil.',
            'remember' => $remember,
            'token'    => $token,
            'user'    => [
                'id'            => $user->id,
                'name'          => $user->name,
                'email'         => $user->email,
                'employee_code' => $user->employee_code,
                'role'          => $user->role,
                'daily_salary'  => $user->daily_salary,
                'vehicle'      => $user->vehicle ? [
                    'id'            => $user->vehicle->id,
                    'name'          => $user->vehicle->name,
                    'license_plate' => $user->vehicle->license_plate,
                    'type'          => $user->vehicle->type,
                    'capacity'      => $user->vehicle->capacity,
                ] : null,
            ],
        ]);
    }

    /**
     * Get authenticated operator profile.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->load('vehicle:id,name,license_plate,type,capacity');

        return response()->json([
            'success' => true,
            'user'    => [
                'id'            => $user->id,
                'name'          => $user->name,
                'email'         => $user->email,
                'employee_code' => $user->employee_code,
                'role'          => $user->role,
                'daily_salary'  => $user->daily_salary,
                'vehicle'      => $user->vehicle ? [
                    'id'            => $user->vehicle->id,
                    'name'          => $user->vehicle->name,
                    'license_plate' => $user->vehicle->license_plate,
                    'type'          => $user->vehicle->type,
                    'capacity'      => $user->vehicle->capacity,
                ] : null,
            ],
        ]);
    }

    /**
     * List active operational vehicles for operator selection.
     */
    public function vehicles(Request $request): JsonResponse
    {
        return response()->json([
            'success'  => true,
            'vehicles' => Vehicle::selectionList($request->user()?->id),
        ]);
    }

    /**
     * Select/assign active operational vehicle for current operator.
     */
    public function selectVehicle(Request $request): JsonResponse
    {
        $request->validate([
            'vehicle_id' => 'nullable|exists:vehicles,id',
        ]);

        $user = $request->user();

        if ($request->filled('vehicle_id')) {
            $vehicle = Vehicle::find($request->vehicle_id);
            if ($error = $vehicle->assignTo($user)) {
                return response()->json(['success' => false, 'message' => $error], 422);
            }

            $message = "Armada operasional berhasil dipilih: {$vehicle->name} ({$vehicle->license_plate}).";
        } else {
            $user->update(['vehicle_id' => null]);
            $message = 'Armada operasional berhasil dilepas.';
        }

        $user->load('vehicle:id,name,license_plate,type,capacity');

        return response()->json([
            'success' => true,
            'message' => $message,
            'vehicle' => $user->vehicle ? [
                'id'            => $user->vehicle->id,
                'name'          => $user->vehicle->name,
                'license_plate' => $user->vehicle->license_plate,
                'type'          => $user->vehicle->type,
                'capacity'      => $user->vehicle->capacity,
            ] : null,
        ]);
    }

    /**
     * Operator logout and revoke token.
     */
    /**
     * Register this phone for push. A phone that switches account moves to the new owner (one row per installation).
     */
    public function registerPushDevice(Request $request): JsonResponse
    {
        $data = $request->validate(['fid' => 'required|string|max:255']);

        \App\Models\PushDevice::updateOrCreate(
            ['fid' => $data['fid']],
            ['user_id' => $request->user()->id, 'last_seen_at' => now()],
        );

        return response()->json(['success' => true]);
    }

    /** The bell: latest 50 notifications of the signed-in user, newest first, plus the unread count. */
    public function notifications(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'unread_count' => $user->unreadNotifications()->count(),
            'data'         => $user->notifications()->latest()->limit(50)->get()->map(fn ($n) => [
                'id'         => $n->id,
                'title'      => $n->data['title'] ?? 'Welltrash',
                'body'       => $n->data['body'] ?? '',
                'type'       => $n->data['type'] ?? null,
                'read'       => $n->read_at !== null,
                'created_at' => $n->created_at?->toIso8601String(),
            ]),
        ]);
    }

    /** Mark one notification (id) or all of them as read. Only the owner's own notifications are touched. */
    public function readNotifications(Request $request): JsonResponse
    {
        $data = $request->validate(['id' => 'nullable|string|max:64']);
        $query = $request->user()->unreadNotifications();
        if (!empty($data['id'])) {
            $query->where('id', $data['id']);
        }
        $query->update(['read_at' => now()]);

        return response()->json(['success' => true, 'unread_count' => $request->user()->unreadNotifications()->count()]);
    }

    public function logout(Request $request): JsonResponse
    {
        // Stop pushes to this phone for this account (the app sends its Firebase Installation ID).
        if ($request->filled('fid')) {
            \App\Models\PushDevice::where('fid', (string) $request->input('fid'))->where('user_id', $request->user()->id)->delete();
        }
        $request->user()->currentAccessToken()->delete();
        $request->user()->update(['vehicle_id' => null]); // logging out frees the vehicle for the next driver

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil.',
        ]);
    }

    /**
     * List pickups scheduled for a specific date (defaults to today).
     */
    public function pickups(Request $request): JsonResponse
    {
        $targetDate = $request->query('date', Carbon::today()->toDateString());

        $pickups = Pickup::with([
                'company:id,company_name,pic_name,phone,address,latitude,longitude,subscription_plan,business_category',
                'pickupPoint:id,name,address,latitude,longitude',
                'cleanup:id,name',
                'vehicle:id,name,license_plate',
                'parentPickup:id,cleanup_id',
                'parentPickup.cleanup:id,name',
                'backupPickups:id,parent_pickup_id,status,cleanup_id',
                'crew:id,name', // everyone on the vehicle, for "dijemput oleh" in the mitra sheet
            ])
            ->whereDate('pickup_date', $targetDate)
            ->get();

        // Mitra prioritas of the vehicle this crew is in, for that date; other vehicles' plans don't apply.
        $priorityIds = \App\Models\VehiclePriority::companyIdsFor($request->user()->vehicle_id, $targetDate);
        $pickups->each(fn ($p) => $p->setAttribute('is_priority', in_array($p->company_id, $priorityIds)));

        return response()->json([
            'success'  => true,
            'date'     => $targetDate,
            'is_today' => Carbon::parse($targetDate)->isToday(),
            'pickups'  => $pickups,
        ]);
    }

    /**
     * Update pickup status (on_the_way, completed, failed).
     */
    public function updatePickupStatus(Request $request, Pickup $pickup): JsonResponse
    {
        if (! Carbon::parse($pickup->pickup_date)->isToday()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda hanya dapat memperbarui status untuk jadwal HARI INI.',
            ], 422);
        }

        if ($refusal = $pickup->refusalFor($request->user())) {
            return response()->json(['success' => false, 'message' => $refusal], 422);
        }

        // Completion only through submitPickup (weights + photo), never as a bare status.
        $request->validate([
            'status'              => 'required|in:on_the_way,failed,scheduled',
            'cancellation_reason' => 'required_if:status,failed|nullable|string|max:1000',
            'lat'                 => 'nullable|numeric|between:-90,90',
            'lng'                 => 'nullable|numeric|between:-180,180',
        ]);

        // "Batalkan OTW": an ongoing trip goes back to the queue, free for any crew to take.
        if ($request->status === 'scheduled') {
            if ($pickup->status !== 'on_the_way') {
                return response()->json([
                    'success' => false,
                    'message' => 'Hanya penjemputan yang sedang menuju lokasi yang bisa dibatalkan OTW-nya.',
                ], 422);
            }
            $pickup->update(['status' => 'scheduled', 'cleanup_id' => null, 'vehicle_id' => null]);
            $pickup->crew()->detach();
        } else {
            $pickup->update([
                'cleanup_id'          => $request->user()->id,
                'vehicle_id'          => $request->user()->vehicle_id,
                'status'              => $request->status,
                'cancellation_reason' => $request->status === 'failed' ? $request->cancellation_reason : null,
            ]);
            $pickup->recordCrew();
        }

        if ($request->filled('lat') && $request->filled('lng')) {
            $request->user()->update([
                'current_lat'      => (float) $request->lat,
                'current_lng'      => (float) $request->lng,
                'last_location_at' => Carbon::now(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Status jadwal pickup berhasil diperbarui.',
            'pickup'  => $pickup->fresh(['company', 'pickupPoint:id,name,address,latitude,longitude']),
        ]);
    }
    /**
     * Update operator GPS location.
     */
    // ponytail: operator mobile GPS ping; upgrade to background telemetry stream if native app tracks continuous paths.
    public function updateLocation(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'lat' => 'required|numeric|between:-90,90',
            'lng' => 'required|numeric|between:-180,180',
        ]);

        $request->user()->update([
            'current_lat'      => $validated['lat'],
            'current_lng'      => $validated['lng'],
            'last_location_at' => Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Lokasi operator berhasil diperbarui.',
            // The app's shift GPS runs on its own (also with the app closed) and stops when this turns false.
            'tracking' => (($shift = Attendance::currentFor($request->user()->id)) && $shift->clock_in_at && ! $shift->clock_out_at)
                || $request->user()->pickups()->whereDate('pickup_date', Carbon::today())->where('status', 'on_the_way')->exists(),
        ]);
    }



    /**
     * Submit pickup completion details with evidence photo & weights.
     */
    public function submitPickup(Request $request, Pickup $pickup): JsonResponse
    {
        $pickupDate = Carbon::parse($pickup->pickup_date)->startOfDay();

        $isGraceAllowed = false;
        if ($request->filled('offline_recorded_at')) {
            try {
                $recordedAt = Carbon::parse($request->offline_recorded_at)->setTimezone(config('app.timezone', 'Asia/Jakarta'));
                $hourDiff = abs($recordedAt->diffInHours(Carbon::now()));
                if (($recordedAt->isSameDay($pickupDate) || $recordedAt->diffInDays($pickupDate) <= 1) && $hourDiff <= 48) {
                    $isGraceAllowed = true;
                }
            } catch (\Exception) {
                // fallback
            }
        }

        if (! $pickupDate->isToday() && ! $isGraceAllowed) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Anda hanya dapat mensubmit untuk jadwal HARI INI atau antrean offline dalam batas toleransi (48 jam). Minta admin menyelesaikan penjemputan ini secara manual.',
            ], 422);
        }

        if ($refusal = $pickup->refusalFor($request->user())) {
            return response()->json(['success' => false, 'message' => $refusal], 422);
        }

        $request->validate([
            'trash_bag_count'      => 'nullable|integer|min:0',
            'organic_weight'       => 'nullable|numeric|min:0',
            'anorganic_weight'     => 'nullable|numeric|min:0',
            'residue_weight'       => 'nullable|numeric|min:0',
            'evidence_pickup_path' => 'required|image|max:5120',
            'offline_recorded_at'  => 'nullable|string',
            'has_remaining_trash'  => 'nullable|boolean',
            'remaining_trash_note' => 'nullable|string|max:500',
        ]);

        $trashBagCount = $request->filled('trash_bag_count') ? (int) $request->trash_bag_count : null;
        $hasTrashBag   = $trashBagCount !== null && $trashBagCount > 0;
        $hasWeight     = $request->filled('organic_weight') || $request->filled('anorganic_weight') || $request->filled('residue_weight');

        if (! $hasTrashBag && ! $hasWeight) {
            return response()->json([
                'success' => false,
                'message' => 'Harap masukkan jumlah trashbag atau berat tonase sampah.',
            ], 422);
        }

        $evidencePickupPath = $request->file('evidence_pickup_path')->store('pickups/evidence', 'public');
        $hasRemainingTrash = $request->boolean('has_remaining_trash');

        $backup = $pickup->completeWithPayload([
            'cleanup_id'           => $request->user()->id,
            'vehicle_id'           => $pickup->vehicle_id ?? $request->user()->vehicle_id,
            'organic_weight'       => (float) $request->input('organic_weight', 0),
            'anorganic_weight'     => (float) $request->input('anorganic_weight', 0),
            'residue_weight'       => (float) $request->input('residue_weight', 0),
            'trash_bag_count'      => $trashBagCount,
            'evidence_pickup_path' => $evidencePickupPath,
        ], $hasRemainingTrash, $request->input('remaining_trash_note'));
        $pickup->recordCrew();

        return response()->json([
            'success'       => true,
            'message'       => $backup
                ? 'Pengambilan sampah direkam & tugas backup untuk sisa sampah telah dibuat.'
                : 'Berhasil merekam pengambilan sampah!',
            'pickup_id'     => $pickup->id,
            'pickup'        => $pickup->fresh(['company', 'pickupPoint:id,name,address,latitude,longitude']),
            'backup_pickup' => $backup?->load(['company', 'pickupPoint:id,name,address,latitude,longitude']),
        ]);
    }

    /**
     * Operator pickup history.
     */
    public function history(Request $request): JsonResponse
    {
        $pickups = Pickup::with([
                'company:id,company_name,pic_name,address',
                'pickupPoint:id,name,address',
                'cleanup:id,name',
                'crew:id,name',
                'vehicle:id,name,license_plate',
            ])
            ->whereRelation('crew', 'users.id', $request->user()->id)
            ->whereIn('status', ['completed', 'failed'])
            ->orderBy('pickup_date', 'desc')
            ->paginate((int) $request->query('per_page', 20));

        return response()->json([
            'success' => true,
            'pickups' => $pickups,
        ]);
    }

    /**
     * Active companies list for operator dropdowns.
     */
    public function companies(): JsonResponse
    {
        $companies = Company::where('subscription_status', 'active')
            ->select('id', 'company_name', 'address', 'pic_name', 'phone')
            ->withPickupTotals()
            ->orderBy('company_name')
            ->get();

        return response()->json([
            'success'   => true,
            'companies' => Company::normalizePickupTotals($companies),
        ]);
    }

    /**
     * Waste processing activities documented by operators.
     */
    public function activities(): JsonResponse
    {
        $activities = CompanyActivity::with('company:id,company_name')
            ->orderBy('activity_date', 'desc')
            ->limit(50)
            ->get();

        return response()->json([
            'success'    => true,
            'activities' => $activities,
        ]);
    }

    /**
     * Store operator waste processing activity.
     */
    public function storeActivity(Request $request): JsonResponse
    {
        $request->validate([
            'company_id'    => 'required|exists:companies,id',
            'activity_date' => 'required|date',
            'note'          => 'nullable|string|max:1000',
            'media'         => 'nullable|file|mimes:jpeg,png,jpg,mp4,mov,avi|max:20480',
        ]);

        $company = Company::findOrFail($request->company_id);

        $mediaPath = null;
        $mediaType = null;

        if ($request->hasFile('media')) {
            $file = $request->file('media');
            $mimeType = $file->getMimeType();

            if (str_starts_with($mimeType, 'video/')) {
                $mediaType = 'video';
                $mediaPath = $file->store('documents/activities/videos', 'public');
            } else {
                $mediaType = 'image';
                $mediaPath = $file->store('documents/activities/images', 'public');
            }
        }

        $activity = $company->activities()->create([
            'activity_date' => $request->activity_date,
            'note'          => $request->note,
            'media_path'    => $mediaPath,
            'media_type'    => $mediaType,
        ]);

        return response()->json([
            'success'  => true,
            'message'  => 'Aktivitas berhasil didokumentasikan.',
            'activity' => $activity->load('company:id,company_name'),
        ], 201);
    }

    /**
     * Attendance status for today.
     */
    public function attendanceStatus(Request $request): JsonResponse
    {
        $user  = $request->user();
        $today = Carbon::today()->toDateString();

        $attendance = Attendance::currentFor($user->id);

        $todayApprovedOvertime = OvertimeRequest::where('user_id', $user->id)
            ->where('date', $today)
            ->where('status', 'approved')
            ->exists();

        return response()->json([
            'success'               => true,
            'date'                  => $today,
            'attendance'            => $attendance,
            'todayApprovedOvertime' => $todayApprovedOvertime,
            // Approved izin/sakit today: the app hides clock-in/tasks (the server refuses them anyway).
            'leaveToday'            => ($leave = $user->approvedLeaveOn()) ? ['type' => $leave->type, 'reason' => $leave->reason] : null,
        ]);
    }

    /**
     * Attendance monthly summary & salary preview.
     */
    public function attendanceSummary(Request $request): JsonResponse
    {
        $user          = $request->user();
        $selectedMonth = $request->query('month', Carbon::now()->format('Y-m'));
        [$year, $month] = explode('-', $selectedMonth);

        $attendances = Attendance::where('user_id', $user->id)
            ->whereYear('date', $year)
            ->whereMonth('date', $month)
            ->orderBy('date', 'desc')
            ->get();

        $leaveRequests = LeaveRequest::where('user_id', $user->id)
            ->whereYear('date', $year)
            ->whereMonth('date', $month)
            ->orderBy('date', 'desc')
            ->get();

        $overtimeRequests = OvertimeRequest::where('user_id', $user->id)
            ->orderBy('date', 'desc')
            ->limit(20)
            ->get();

        $qualifiedDays    = $attendances->filter(fn ($a) => ($a->work_hours ?? 0) >= MIN_WORK_HOURS)->count();
        $totalHours       = round($attendances->sum('work_hours'), 1);
        $estimatedSalary  = $qualifiedDays * DAILY_RATE;

        $totalOvertimeHours = round(
            $attendances->where('overtime_approved', true)->sum('overtime_hours'),
            1
        );
        $overtimeSalary = $totalOvertimeHours * 10000;

        return response()->json([
            'success'           => true,
            'selected_month'    => $selectedMonth,
            'attendances'       => $attendances,
            'leave_requests'    => $leaveRequests,
            'overtime_requests' => $overtimeRequests,
            'summary'           => [
                'total_days'           => $attendances->count(),
                'qualified_days'       => $qualifiedDays,
                'total_hours'          => $totalHours,
                'estimated_salary'     => $estimatedSalary,
                'daily_rate'           => DAILY_RATE,
                'min_hours'            => MIN_WORK_HOURS,
                'total_overtime_hours' => $totalOvertimeHours,
                'overtime_salary'      => $overtimeSalary,
            ],
        ]);
    }

    /**
     * The caller's own HRIS attendance recap and salary slips (every role, own data only).
     */
    public function hrSelfService(Request $request, HrisService $hrisService): JsonResponse
    {
        $month = $request->validate(['month' => 'nullable|date_format:Y-m'])['month'] ?? Carbon::now()->format('Y-m');
        $code = $request->user()->employee_code;

        if (empty($code)) {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda belum terhubung ke data karyawan HRIS. Hubungi Direktur.',
            ], 422);
        }

        $data = $hrisService->fetchSelfService($code, $month);
        if (!$data) {
            return response()->json([
                'success' => false,
                'message' => 'Data HRIS sedang tidak dapat diakses. Coba lagi nanti.',
            ], 503);
        }

        return response()->json($data);
    }

    /**
     * Employee asks for a kasbon (tenor 1, deducted in full) or a cicilan (tenor 2–6); HRIS keeps it pending for the Director.
     */
    public function hrCashAdvanceRequest(Request $request, HrisService $hrisService): JsonResponse
    {
        $data = $request->validate([
            'amount' => 'required|numeric|min:10000',
            'tenor'  => 'required|integer|between:1,6',
            'note'   => 'required|string|max:255',
        ]);
        $code = $request->user()->employee_code;
        if (empty($code)) {
            return response()->json([
                'success' => false,
                'message' => 'Akun Anda belum terhubung ke data karyawan HRIS. Hubungi Direktur.',
            ], 422);
        }

        [$status, $body] = $hrisService->requestCashAdvance($code, (float) $data['amount'], (int) $data['tenor'], $data['note']);
        if ($status === 201) {
            $kind = $data['tenor'] > 1 ? 'cicilan' : 'kasbon';
            $body['message'] = "Pengajuan {$kind} terkirim. Menunggu persetujuan Direktur.";

            // Only the Director tier approves kasbon/cicilan (in HRIS); sent after the response so the crew never waits on FCM.
            $rp = fn ($v) => 'Rp' . number_format($v, 0, ',', '.');
            $terms = $data['tenor'] > 1 ? " · {$data['tenor']}× " . $rp(ceil($data['amount'] / $data['tenor'])) . '/bln' : ' · potong penuh';
            $name = $request->user()->name;
            \Illuminate\Support\defer(fn () => app(\App\Services\FcmService::class)->toRoles(
                User::ACCOUNT_ROLES,
                "Pengajuan {$kind} baru",
                "{$name} · " . $rp($data['amount']) . "{$terms}\n{$data['note']}\nSetujui di HRIS › Kasbon & Cicilan.",
                ['type' => 'approval', 'kind' => 'cash_advance'],
            ));
        }

        return response()->json($body, $status >= 500 ? 503 : $status);
    }

    /**
     * Clock in.
     */
    public function clockIn(Request $request, HrisService $hrisService): JsonResponse
    {
        $request->validate([
            'photo'               => 'nullable|image|max:5120',
            'lat'                 => 'nullable|numeric',
            'lng'                 => 'nullable|numeric',
            'offline_recorded_at' => 'nullable|date',
        ]);

        $user = $request->user();

        // Clock-in queued on the phone without signal: record it at the time it was tapped, so pickups done
        // offline that day can sync. shortcut: trusts the phone's clock within 48h (same as offline pickups),
        // upgrade to a server-signed offline token if backdating becomes a payroll problem.
        $clockInAt = Carbon::now();
        if ($request->filled('offline_recorded_at')) {
            $recordedAt = Carbon::parse($request->offline_recorded_at)->setTimezone(config('app.timezone'));
            if ($recordedAt->lt(Carbon::now()->subHours(48))) {
                return response()->json([
                    'success' => false,
                    'message' => 'Presensi offline melewati batas toleransi 48 jam. Hubungi admin.',
                ], 422);
            }
            $clockInAt = $recordedAt->min(Carbon::now());
        }
        $today = $clockInAt->toDateString();

        $existing = Attendance::where('user_id', $user->id)
            ->whereDate('date', $today)
            ->first();

        if ($existing) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah melakukan absen masuk hari ini.',
            ], 422);
        }

        if (($open = Attendance::currentFor($user->id)) && ! $open->clock_out_at) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum absen pulang untuk shift ' . $open->date->format('d/m/Y') . '. Lakukan absen pulang terlebih dahulu.',
            ], 422);
        }

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('attendance/clock_in', 'public')
            : null;

        $attendance = Attendance::create([
            'user_id'        => $user->id,
            'date'           => $today,
            'clock_in_at'    => $clockInAt,
            'clock_in_photo' => $photoPath,
            'clock_in_lat'   => $request->lat,
            'clock_in_lng'   => $request->lng,
            'status'         => 'incomplete',
        ]);

        if ($request->filled('lat') && $request->filled('lng')) {
            $user->update([
                'current_lat'      => (float) $request->lat,
                'current_lng'      => (float) $request->lng,
                'last_location_at' => $clockInAt, // an offline position is as old as the clock-in, not "now"
            ]);
        }

        $hrisService->pushAttendanceLater($attendance);

        return response()->json([
            'success'    => true,
            'message'    => 'Absen masuk berhasil dicatat!',
            'attendance' => $attendance,
        ]);
    }

    /**
     * Clock out.
     */
    public function clockOut(Request $request, HrisService $hrisService): JsonResponse
    {
        $request->validate([
            'photo' => 'nullable|image|max:5120',
            'lat'   => 'nullable|numeric',
            'lng'   => 'nullable|numeric',
        ]);

        $user = $request->user();

        $attendance = Attendance::currentFor($user->id);

        if (! $attendance) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum melakukan absen masuk hari ini.',
            ], 422);
        }

        if ($attendance->clock_out_at) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah melakukan absen pulang hari ini.',
            ], 422);
        }

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('attendance/clock_out', 'public')
            : null;

        $clockOut  = Carbon::now();
        $workHours = round($attendance->clock_in_at->diffInMinutes($clockOut) / 60, 2);

        $attendance->update([
            'clock_out_at'    => $clockOut,
            'clock_out_photo' => $photoPath,
            'clock_out_lat'   => $request->lat,
            'clock_out_lng'   => $request->lng,
            'work_hours'      => $workHours,
            'status'          => 'present',
        ]);

        // Auto-release armada operasional agar siap digunakan driver shift berikutnya
        $user->update(['vehicle_id' => null]);

        $hrisService->pushAttendanceLater($attendance);

        return response()->json([
            'success'    => true,
            'message'    => 'Absen pulang berhasil dicatat! Durasi kerja: ' . number_format($workHours, 1) . ' jam.',
            'attendance' => $attendance,
        ]);
    }

    /**
     * Request overtime.
     */
    public function requestOvertime(Request $request): JsonResponse
    {
        $request->validate([
            'date'   => 'required|date|after_or_equal:today',
            'reason' => 'required|string|max:500',
        ]);

        $user = $request->user();

        $exists = OvertimeRequest::where('user_id', $user->id)
            ->where('date', $request->date)
            ->exists();

        if ($exists) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah memiliki pengajuan lembur untuk tanggal tersebut.',
            ], 422);
        }

        $overtimeRequest = OvertimeRequest::create([
            'user_id' => $user->id,
            'date'    => $request->date,
            'reason'  => $request->reason,
            'status'  => 'pending',
        ]);

        return response()->json([
            'success'          => true,
            'message'          => 'Pengajuan lembur berhasil dikirim. Tunggu persetujuan admin.',
            'overtime_request' => $overtimeRequest,
        ]);
    }

    /**
     * Overtime clock in.
     */
    public function clockInOvertime(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => 'nullable|image|max:5120',
            'lat'   => 'nullable|numeric',
            'lng'   => 'nullable|numeric',
        ]);

        $user  = $request->user();
        $today = Carbon::today()->toDateString();

        $attendance = Attendance::where('user_id', $user->id)
            ->whereDate('date', $today)
            ->first();

        if (! $attendance || $attendance->status !== 'present') {
            return response()->json([
                'success' => false,
                'message' => 'Anda harus menyelesaikan absen jam kerja reguler terlebih dahulu.',
            ], 422);
        }

        if ($attendance->overtime_clock_in_at) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah melakukan absen masuk lembur hari ini.',
            ], 422);
        }

        $approvedRequest = OvertimeRequest::where('user_id', $user->id)
            ->where('date', $today)
            ->where('status', 'approved')
            ->first();

        if (! $approvedRequest) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum memiliki izin lembur yang disetujui admin untuk hari ini.',
            ], 422);
        }

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('attendance/overtime_in', 'public')
            : null;

        $attendance->update([
            'overtime_clock_in_at'    => Carbon::now(),
            'overtime_clock_in_photo' => $photoPath,
            'overtime_clock_in_lat'   => $request->lat,
            'overtime_clock_in_lng'   => $request->lng,
            'overtime_approved'       => true,
        ]);

        return response()->json([
            'success'    => true,
            'message'    => 'Absen masuk lembur berhasil dicatat!',
            'attendance' => $attendance,
        ]);
    }

    /**
     * Overtime clock out.
     */
    public function clockOutOvertime(Request $request, HrisService $hrisService): JsonResponse
    {
        $request->validate([
            'photo' => 'nullable|image|max:5120',
            'lat'   => 'nullable|numeric',
            'lng'   => 'nullable|numeric',
        ]);

        $user = $request->user();

        $attendance = Attendance::currentFor($user->id);

        if (! $attendance || ! $attendance->overtime_clock_in_at) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum melakukan absen masuk lembur hari ini.',
            ], 422);
        }

        if ($attendance->overtime_clock_out_at) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah melakukan absen pulang lembur hari ini.',
            ], 422);
        }

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('attendance/overtime_out', 'public')
            : null;

        $clockOut = Carbon::now();
        $overtimeHours = $attendance->overtime_approved
            ? round($attendance->overtime_clock_in_at->diffInMinutes($clockOut) / 60, 2)
            : 0;

        $attendance->update([
            'overtime_clock_out_at'    => $clockOut,
            'overtime_clock_out_photo' => $photoPath,
            'overtime_clock_out_lat'   => $request->lat,
            'overtime_clock_out_lng'   => $request->lng,
            'overtime_hours'           => $overtimeHours,
        ]);

        // Auto-release armada operasional
        $request->user()->update(['vehicle_id' => null]);

        $hrisService->pushAttendanceLater($attendance);

        return response()->json([
            'success'    => true,
            'message'    => 'Absen pulang lembur berhasil dicatat! Durasi lembur: ' . number_format($overtimeHours, 1) . ' jam.',
            'attendance' => $attendance,
        ]);
    }

    /**
     * Store leave request (izin / sakit).
     */
    public function storeLeaveRequest(Request $request): JsonResponse
    {
        $request->validate(LeaveRequest::rules());

        $user = $request->user();
        $date = Carbon::parse($request->date)->toDateString();

        $hasAttendance = Attendance::where('user_id', $user->id)
            ->whereDate('date', $date)
            ->exists();

        if ($hasAttendance) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah melakukan absensi pada tanggal tersebut.',
            ], 422);
        }

        // A rejected request does not block a new one (e.g. resubmitted with a doctor's note).
        $existing = LeaveRequest::where('user_id', $user->id)
            ->whereDate('date', $date)
            ->where('status', '!=', 'rejected')
            ->first();

        if ($existing) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah mengajukan izin/sakit untuk tanggal tersebut.',
            ], 422);
        }

        $proofImagePath = null;
        if ($request->hasFile('proof_image')) {
            $proofImagePath = $request->file('proof_image')->store('leave_requests', 'public');
        }

        $leave = LeaveRequest::submit($user->id, $date, [
            'type'        => $request->type,
            'category'    => $request->type === 'izin' ? $request->category : null,
            'reason'      => $request->reason,
            'proof_image' => $proofImagePath,
        ]);

        return response()->json([
            'success'       => true,
            'message'       => 'Pengajuan izin/sakit berhasil dikirim.',
            'leave_request' => $leave,
        ], 201);
    }
}
