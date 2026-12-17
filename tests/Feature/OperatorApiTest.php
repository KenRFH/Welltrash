<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Pickup;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OperatorApiTest extends TestCase
{
    use RefreshDatabase;

    private function createOperator(array $overrides = []): User
    {
        return User::create(array_merge([
            'name'     => 'Operator CleanUP',
            'email'    => 'operator@welltrash.test',
            'password' => Hash::make('password123'),
            'role'     => 'CleanUP',
        ], $overrides));
    }

    public function test_login_rejects_invalid_credentials(): void
    {
        $this->createOperator();

        $response = $this->postJson('/api/operator/login', [
            'email'    => 'operator@welltrash.test',
            'password' => 'wrongpassword',
        ]);

        $response->assertStatus(401)
            ->assertJson(['success' => false]);
    }

    public function test_login_rejects_inactive_hris_employee_even_if_local_password_matches(): void
    {
        config(['services.hris.url' => 'https://hris.test', 'services.hris.api_key' => 'secret_key']);
        \Illuminate\Support\Facades\Http::fake([
            'https://hris.test/api/v1/internal/verify-credentials' => \Illuminate\Support\Facades\Http::response([
                'success' => false,
                'verified' => false,
                'message' => 'Akun karyawan tidak aktif atau telah dinonaktifkan di HRIS.',
            ], 403),
        ]);

        $this->createOperator([
            'email' => 'inactive@welltrash.test',
            'employee_code' => 'WT-099',
            'password' => Hash::make('password123'),
        ]);

        $response = $this->postJson('/api/operator/login', [
            'email' => 'inactive@welltrash.test',
            'password' => 'password123',
        ]);

        $response->assertStatus(403)
            ->assertJson([
                'success' => false,
                'message' => 'Akun karyawan Anda dinonaktifkan di HRIS. Silakan hubungi Direktur/Manajemen.',
            ]);

        config(['services.hris.api_key' => '']);
    }

    public function test_login_rejects_non_cleanup_role(): void
    {
        User::create([
            'name'     => 'Client User',
            'email'    => 'client@welltrash.test',
            'password' => Hash::make('password123'),
            'role'     => 'client',
        ]);

        $response = $this->postJson('/api/operator/login', [
            'email'    => 'client@welltrash.test',
            'password' => 'password123',
        ]);

        $response->assertStatus(403)
            ->assertJson(['success' => false]);
    }

    public function test_operator_login_issues_token_and_me_returns_profile(): void
    {
        $operator = $this->createOperator();

        $loginResponse = $this->postJson('/api/operator/login', [
            'email'    => 'operator@welltrash.test',
            'password' => 'password123',
        ]);

        $loginResponse->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure(['token', 'user']);

        $token = $loginResponse->json('token');

        $meResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/operator/me');

        $meResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'user'    => [
                    'id'    => $operator->id,
                    'email' => 'operator@welltrash.test',
                    'role'  => 'CleanUP',
                ],
            ]);
    }

    public function test_operator_login_respects_remember_preference(): void
    {
        $operator = $this->createOperator();

        $this->postJson('/api/operator/login', [
            'email'    => 'operator@welltrash.test',
            'password' => 'password123',
            'remember' => true,
        ])->assertOk()->assertJson(['remember' => true]);

        $persistentToken = $operator->tokens()->latest('id')->first();
        $this->assertNull($persistentToken->expires_at);

        $this->postJson('/api/operator/login', [
            'email'    => 'operator@welltrash.test',
            'password' => 'password123',
            'remember' => false,
        ])->assertOk()->assertJson(['remember' => false]);

        $sessionToken = $operator->tokens()->latest('id')->first();
        $this->assertNotNull($sessionToken->expires_at);
    }
    public function test_admin_can_login_to_operator_app_and_access_routes(): void
    {
        $admin = User::create([
            'name'     => 'Admin Operasional',
            'email'    => 'admin.ops@welltrash.test',
            'password' => Hash::make('admin123'),
            'role'     => 'director',
        ]);

        $loginResponse = $this->postJson('/api/operator/login', [
            'email'    => 'admin.ops@welltrash.test',
            'password' => 'admin123',
        ]);

        $loginResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'user'    => [
                    'id'    => $admin->id,
                    'email' => 'admin.ops@welltrash.test',
                    'role'  => 'director',
                ],
            ]);

        $token = $loginResponse->json('token');

        $meResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/operator/me');

        $meResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'user'    => [
                    'id'    => $admin->id,
                    'role'  => 'director',
                ],
            ]);
    }


    public function test_operator_can_view_pickups_and_submit_completion(): void
    {
        Storage::fake('public');
        $operator = $this->createOperator();
        $this->clockIn($operator);
        $token = $operator->createToken('test')->plainTextToken;

        $clientUser = User::create([
            'name'     => 'PT ABC Client',
            'email'    => 'company@welltrash.test',
            'password' => Hash::make('password123'),
            'role'     => 'client',
        ]);

        $company = Company::create([
            'user_id'             => $clientUser->id,
            'company_name'        => 'PT ABC Indonesia',
            'pic_name'            => 'Budi',
            'phone'               => '081234567890',
            'address'             => 'Jl. Sudirman No 1',
            'business_category'   => 'F&B',
            'subscription_plan'   => 'Premium',
            'subscription_status' => 'active',
        ]);

        $today = Carbon::today()->toDateString();
        $pickup = Pickup::create([
            'company_id'  => $company->id,
            'cleanup_id'  => $operator->id,
            'pickup_date' => $today,
            'status'      => 'scheduled',
        ]);

        $listResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/operator/pickups?date=' . $today);

        $listResponse->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(1, 'pickups');

        $fakePhoto = UploadedFile::fake()->image('evidence.jpg');
        $submitResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson("/api/operator/pickups/{$pickup->id}/submit", [
                'trash_bag_count'      => 4,
                'organic_weight'       => 12.5,
                'anorganic_weight'     => 8.0,
                'residue_weight'       => 3.2,
                'evidence_pickup_path' => $fakePhoto,
            ]);

        $submitResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'pickup'  => [
                    'status'          => 'completed',
                    'trash_bag_count' => 4,
                ],
            ]);

        $this->assertDatabaseHas('pickups', [
            'id'              => $pickup->id,
            'status'          => 'completed',
            'trash_bag_count' => 4,
        ]);
    }

    public function test_operator_attendance_flow(): void
    {
        $operator = $this->createOperator();
        $token = $operator->createToken('test')->plainTextToken;

        // Clock in
        $clockInResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/attendance/clock-in', [
                'lat' => -6.2088,
                'lng' => 106.8456,
            ]);

        $clockInResponse->assertStatus(200)
            ->assertJson(['success' => true]);

        // Status check
        $statusResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/operator/attendance/status');

        $statusResponse->assertStatus(200)
            ->assertJson([
                'success'    => true,
                'attendance' => [
                    'user_id' => $operator->id,
                    'status'  => 'incomplete',
                ],
            ]);

        // Clock out
        $clockOutResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/attendance/clock-out', [
                'lat' => -6.2088,
                'lng' => 106.8456,
            ]);

        $clockOutResponse->assertStatus(200)
            ->assertJson([
                'success'    => true,
                'attendance' => [
                    'status' => 'present',
                ],
            ]);
    }

    public function test_one_upload_counts_for_the_whole_vehicle_crew(): void
    {
        Storage::fake('public');
        $truck = \App\Models\Vehicle::create(['name' => 'Truk 1', 'license_plate' => 'P 1 WT', 'type' => 'Truk', 'status' => 'active', 'quota' => 3]);
        $other = \App\Models\Vehicle::create(['name' => 'Truk 2', 'license_plate' => 'P 2 WT', 'type' => 'Truk', 'status' => 'active', 'quota' => 3]);
        [$a, $b, $c] = collect(['a', 'b', 'c'])->map(fn ($n) => $this->createOperator(['email' => "$n@welltrash.test", 'name' => strtoupper($n)]))->all();
        $a->update(['vehicle_id' => $truck->id]);
        $b->update(['vehicle_id' => $truck->id]);
        $c->update(['vehicle_id' => $other->id]);
        foreach ([$a, $b, $c] as $u) $this->clockIn($u);
        // D picked the same truck before the shift and never clocked in; E clocked in and out already today.
        $d = $this->createOperator(['email' => 'd@welltrash.test', 'name' => 'D', 'vehicle_id' => $truck->id]);
        $e = $this->createOperator(['email' => 'e@welltrash.test', 'name' => 'E', 'vehicle_id' => $truck->id]);
        \App\Models\Attendance::create(['user_id' => $e->id, 'date' => Carbon::today(), 'clock_in_at' => now()->subHours(9), 'clock_out_at' => now()->subHour(), 'status' => 'present']);

        $company = Company::create(['user_id' => User::create(['name' => 'PT X', 'email' => 'x@co.test', 'password' => 'x', 'role' => 'client'])->id,
            'company_name' => 'PT X', 'pic_name' => 'X', 'phone' => '0812', 'address' => 'Jl. X', 'subscription_status' => 'active']);
        $pickup = Pickup::create(['company_id' => $company->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'scheduled']);
        $as = function (User $u) {
            $this->app['auth']->forgetGuards(); // the test app keeps the last Sanctum user between requests
            return $this->withHeader('Authorization', 'Bearer ' . $u->createToken('t')->plainTextToken);
        };

        // A starts it, B on the same truck finishes it (used to be refused as "dikerjakan oleh A").
        $as($a)->putJson("/api/operator/pickups/{$pickup->id}/status", ['status' => 'on_the_way'])->assertOk();
        $as($c)->putJson("/api/operator/pickups/{$pickup->id}/status", ['status' => 'on_the_way'])->assertStatus(422);
        $as($b)->postJson("/api/operator/pickups/{$pickup->id}/submit", ['trash_bag_count' => 2, 'evidence_pickup_path' => UploadedFile::fake()->image('e.jpg')])->assertOk();

        $pickup->refresh();
        $this->assertSame($b->id, $pickup->cleanup_id);
        $this->assertEqualsCanonicalizing([$a->id, $b->id], $pickup->crew()->pluck('users.id')->all(), 'only crew on shift; D and E are not on this trip');

        // A's history and the admin per-person count include it even though B uploaded.
        $as($a)->getJson('/api/operator/pickups/history')->assertOk()->assertJsonPath('pickups.data.0.id', $pickup->id);
        $as($c)->getJson('/api/operator/pickups/history')->assertOk()->assertJsonCount(0, 'pickups.data');
        $this->assertSame(1, $a->crewPickups()->where('status', 'completed')->count());
    }

    public function test_night_shift_clocks_out_after_midnight_on_the_same_row(): void
    {
        $operator = $this->createOperator();
        $auth = ['Authorization' => 'Bearer ' . $operator->createToken('test')->plainTextToken];

        $this->travelTo(Carbon::parse('2026-12-03 16:00'));
        $this->withHeaders($auth)->postJson('/api/operator/attendance/clock-in', ['lat' => -6.2, 'lng' => 106.8])->assertOk();

        $this->travelTo(Carbon::parse('2026-12-04 01:00'));
        // Still the 3rd's shift: status shows it open and a new clock-in is refused until clock-out.
        $this->withHeaders($auth)->getJson('/api/operator/attendance/status')
            ->assertJsonPath('attendance.status', 'incomplete')
            ->assertJsonPath('attendance.clock_out_at', null);
        $this->withHeaders($auth)->postJson('/api/operator/attendance/clock-in', ['lat' => -6.2, 'lng' => 106.8])->assertStatus(422);

        $this->withHeaders($auth)->postJson('/api/operator/attendance/clock-out', ['lat' => -6.2, 'lng' => 106.8])
            ->assertOk()
            ->assertJsonPath('attendance.status', 'present')
            ->assertJsonPath('attendance.work_hours', '9.00');
        $this->assertSame(1, \App\Models\Attendance::count());

        // A clock-out forgotten for longer than a shift no longer blocks the next day's clock-in.
        $this->travelTo(Carbon::parse('2026-12-05 08:00'));
        \App\Models\Attendance::create(['user_id' => $operator->id, 'date' => '2026-12-04', 'clock_in_at' => Carbon::parse('2026-12-04 07:00'), 'status' => 'incomplete']);
        $this->withHeaders($auth)->postJson('/api/operator/attendance/clock-in', ['lat' => -6.2, 'lng' => 106.8])->assertOk();
    }

    public function test_clock_in_and_out_are_pushed_to_hris(): void
    {
        config(['services.hris.url' => 'https://hris.test', 'services.hris.api_key' => 'test-key']);
        \Illuminate\Support\Facades\Http::fake(['hris.test/*' => \Illuminate\Support\Facades\Http::response(['success' => true])]);

        $operator = $this->createOperator(['employee_code' => 'WT-001']);
        $token = $operator->createToken('test')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/attendance/clock-in', ['lat' => -6.2, 'lng' => 106.8])
            ->assertOk();
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/attendance/clock-out', ['lat' => -6.2, 'lng' => 106.8])
            ->assertOk();

        $sent = \Illuminate\Support\Facades\Http::recorded(
            fn ($req) => $req->url() === 'https://hris.test/api/v1/internal/attendance'
        );
        $this->assertCount(2, $sent);
        [$clockInReq] = $sent[0];
        [$clockOutReq] = $sent[1];
        $this->assertSame('test-key', $clockInReq->header('X-HRIS-KEY')[0]);
        $this->assertSame('WT-001', $clockInReq['employee_code']);
        $this->assertSame(Carbon::today()->toDateString(), $clockInReq['date']);
        $this->assertNull($clockInReq['clock_out_at']);
        $this->assertNotNull($clockOutReq['clock_out_at']);
        $this->assertSame(0, $clockOutReq['pickups_completed']);

        // The day's completed pickups go along, for the Director's review of hours above 8.
        $company = Company::create(['user_id' => $this->createOperator(['email' => 'mitra@welltrash.test', 'role' => 'company'])->id, 'company_name' => 'PT A', 'pic_name' => 'B', 'address' => 'Jl', 'phone' => '0812', 'business_category' => 'resto', 'subscription_plan' => 'basic', 'subscription_status' => 'active']);
        foreach (['completed', 'completed', 'scheduled'] as $status) {
            \App\Models\Pickup::create(['company_id' => $company->id, 'cleanup_id' => $operator->id, 'pickup_date' => Carbon::today(), 'status' => $status]);
        }
        app(\App\Services\HrisService::class)->pushAttendance(\App\Models\Attendance::where('user_id', $operator->id)->first());
        $this->assertSame(2, \Illuminate\Support\Facades\Http::recorded()->last()[0]['pickups_completed']);

        // Operator without HRIS employee code is not pushed
        \Illuminate\Support\Facades\Http::fake();
        $this->assertFalse(app(\App\Services\HrisService::class)->pushAttendance(
            \App\Models\Attendance::create(['user_id' => $this->createOperator(['email' => 'x@welltrash.test'])->id, 'date' => Carbon::today(), 'clock_in_at' => Carbon::now(), 'status' => 'incomplete'])
        ));
    }

    public function test_leave_review_is_pushed_to_hris_with_proof(): void
    {
        config(['services.hris.url' => 'https://hris.test', 'services.hris.api_key' => 'test-key']);
        \Illuminate\Support\Facades\Http::fake(['hris.test/*' => \Illuminate\Support\Facades\Http::response(['success' => true])]);
        Storage::fake('public');

        $operator = $this->createOperator(['employee_code' => 'WT-001']);
        $this->withHeader('Authorization', 'Bearer ' . $operator->createToken('t')->plainTextToken)
            ->post('/api/operator/leave-request', [
                'date' => Carbon::today()->toDateString(), 'type' => 'sakit', 'reason' => 'Demam',
                'proof_image' => UploadedFile::fake()->image('surat.jpg'),
            ], ['Accept' => 'application/json'])->assertCreated();

        $leave = \App\Models\LeaveRequest::sole();
        $this->assertNotNull($leave->proof_image, 'proof image must be saved');

        $admin = $this->createOperator(['email' => 'admin@welltrash.test', 'role' => 'director']);
        $this->actingAs($admin)
            ->patch(route('admin.attendance.leave.review', $leave), ['status' => 'approved'])
            ->assertRedirect();

        \Illuminate\Support\Facades\Http::assertSent(fn ($req) => $req->url() === 'https://hris.test/api/v1/internal/leave'
            && $req['employee_code'] === 'WT-001'
            && $req['type'] === 'sakit'
            && $req['status'] === 'approved'
            && str_contains((string) $req['proof_url'], 'leave_requests/'));
    }

    public function test_izin_category_is_saved_labelled_and_sent_to_hris(): void
    {
        config(['services.hris.url' => 'https://hris.test', 'services.hris.api_key' => 'test-key']);
        \Illuminate\Support\Facades\Http::fake(['hris.test/*' => \Illuminate\Support\Facades\Http::response(['success' => true])]);

        $operator = $this->createOperator(['employee_code' => 'WT-001']);
        $auth = ['Authorization' => 'Bearer ' . $operator->createToken('t')->plainTextToken];
        $date = Carbon::today()->toDateString();

        $this->postJson('/api/operator/leave-request', ['date' => $date, 'type' => 'izin', 'category' => 'bogus', 'reason' => 'x'], $auth)
            ->assertStatus(422)->assertJsonValidationErrors('category');
        // Old APKs send no category: still accepted, shown as plain "Izin".
        $this->postJson('/api/operator/leave-request', ['date' => Carbon::tomorrow()->toDateString(), 'type' => 'izin', 'reason' => 'x'], $auth)->assertCreated();
        $this->postJson('/api/operator/leave-request', ['date' => $date, 'type' => 'izin', 'category' => 'duka', 'reason' => 'Kakek wafat'], $auth)->assertCreated();

        $leave = \App\Models\LeaveRequest::whereDate('date', $date)->sole();
        $this->assertSame('Izin Duka / Keluarga Meninggal', $leave->label);
        $this->assertSame('Izin', \App\Models\LeaveRequest::whereDate('date', Carbon::tomorrow())->sole()->label);

        $admin = $this->createOperator(['email' => 'admin@welltrash.test', 'role' => 'director']);
        $this->actingAs($admin, 'sanctum')->getJson('/api/admin/approvals')
            ->assertJsonFragment(['title' => 'Pengajuan Izin Duka / Keluarga Meninggal', 'leave_type' => 'izin']);
        $this->actingAs($admin)->patch(route('admin.attendance.leave.review', $leave), ['status' => 'approved'])->assertRedirect();

        \Illuminate\Support\Facades\Http::assertSent(fn ($req) => $req->url() === 'https://hris.test/api/v1/internal/leave'
            && $req['type'] === 'izin'
            && $req['reason'] === '[Izin Duka / Keluarga Meninggal] Kakek wafat');
    }

    public function test_every_role_sees_only_own_hris_attendance_and_salary(): void
    {
        config(['services.hris.url' => 'https://hris.test', 'services.hris.api_key' => 'test-key']);
        \Illuminate\Support\Facades\Http::fake([
            'hris.test/api/v1/internal/employees/WT-002/*' => \Illuminate\Support\Facades\Http::response(['success' => true, 'recap' => ['present' => 3], 'payroll' => [['net' => 1500000]]]),
            'hris.test/*' => \Illuminate\Support\Facades\Http::response([], 500),
        ]);

        foreach (['CleanUP' => 'WT-001', 'director' => 'WT-002'] as $role => $code) {
            $user = $this->createOperator(['email' => "{$role}@welltrash.test", 'role' => $role, 'employee_code' => $code]);
            $this->app['auth']->forgetGuards(); // test app keeps the previous request's user otherwise
            $res = $this->withHeader('Authorization', 'Bearer ' . $user->createToken('t')->plainTextToken)
                ->getJson('/api/operator/hr?month=2026-11');

            // The caller's own code is what goes to HRIS; WT-001 is faked as HRIS failing.
            $role === 'director'
                ? $res->assertOk()->assertJsonPath('payroll.0.net', 1500000)
                : $res->assertStatus(503);
        }
        \Illuminate\Support\Facades\Http::assertSent(fn ($req) => str_contains($req->url(), '/employees/WT-002/self-service?month=2026-11'));

        $noCode = $this->createOperator(['email' => 'nocode@welltrash.test']);
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $noCode->createToken('t')->plainTextToken)
            ->getJson('/api/operator/hr')->assertStatus(422);
    }

    public function test_kasbon_request_goes_to_hris_with_own_code_and_passes_the_limit_message_back(): void
    {
        config(['services.hris.url' => 'https://hris.test', 'services.hris.api_key' => 'test-key']);
        \Illuminate\Support\Facades\Http::fakeSequence('hris.test/api/v1/internal/cash-advances')
            ->push(['success' => true, 'data' => ['id' => 9, 'status' => 'pending']], 201)
            ->push(['success' => false, 'message' => 'Melebihi batas kasbon. Sisa batas Anda Rp0'], 422);

        $user = $this->createOperator(['employee_code' => 'WT-009']);
        $ask = fn () => $this->withHeader('Authorization', 'Bearer ' . $user->createToken('t')->plainTextToken)
            ->postJson('/api/operator/hr/cash-advance', ['amount' => 300000, 'tenor' => 3, 'note' => 'Servis motor']);

        $director = $this->createOperator(['email' => 'dir@welltrash.test', 'role' => 'director']);
        $coordinator = $this->createOperator(['email' => 'coord@welltrash.test', 'role' => 'coordinator']);
        $ask()->assertCreated()->assertJsonPath('message', 'Pengajuan cicilan terkirim. Menunggu persetujuan Direktur.');
        app(\Illuminate\Support\Defer\DeferredCallbackCollection::class)->invoke();
        $notice = $director->notifications()->first()?->data;
        $this->assertSame('Pengajuan cicilan baru', $notice['title'] ?? null);
        $this->assertStringContainsString('Rp300.000 · 3× Rp100.000/bln', $notice['body']);
        $this->assertSame(0, $coordinator->notifications()->count(), 'only the Director tier approves kasbon');

        $ask()->assertStatus(422)->assertJsonPath('message', 'Melebihi batas kasbon. Sisa batas Anda Rp0');
        \Illuminate\Support\Facades\Http::assertSent(fn ($req) => $req['employee_code'] === 'WT-009' && $req['tenor'] === 3 && $req->hasHeader('X-HRIS-KEY', 'test-key'));

        $this->withHeader('Authorization', 'Bearer ' . $user->createToken('t')->plainTextToken)
            ->postJson('/api/operator/hr/cash-advance', ['amount' => 300000, 'tenor' => 7, 'note' => 'x'])->assertStatus(422);
    }

    public function test_operator_can_update_pickup_status_and_logout(): void
    {
        $operator = $this->createOperator();
        $this->clockIn($operator);
        $token = $operator->createToken('test')->plainTextToken;

        $clientUser = User::create([
            'name'     => 'PT ABC Client 2',
            'email'    => 'company2@welltrash.test',
            'password' => Hash::make('password123'),
            'role'     => 'client',
        ]);

        $company = Company::create([
            'user_id'             => $clientUser->id,
            'company_name'        => 'PT ABC Dua',
            'pic_name'            => 'Budi Dua',
            'phone'               => '081234567891',
            'address'             => 'Jl. Thamrin No 2',
            'business_category'   => 'Retail',
            'subscription_plan'   => 'Standard',
            'subscription_status' => 'active',
        ]);

        $pickup = Pickup::create([
            'company_id'  => $company->id,
            'cleanup_id'  => $operator->id,
            'pickup_date' => Carbon::today()->toDateString(),
            'status'      => 'scheduled',
        ]);

        // Update status to on_the_way
        $updateResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->putJson("/api/operator/pickups/{$pickup->id}/status", [
                'status' => 'on_the_way',
            ]);

        $updateResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'pickup'  => ['status' => 'on_the_way'],
            ]);

        // Logout
        $logoutResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/logout');

        $logoutResponse->assertStatus(200)
            ->assertJson(['success' => true]);

        // Token deleted from DB
        $this->assertDatabaseCount('personal_access_tokens', 0);

        // Reusing token on fresh guard must fail
        $this->app['auth']->forgetGuards();
        $forbiddenResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/operator/me');

        $forbiddenResponse->assertStatus(401);
    }

    public function test_operator_can_list_companies_and_store_activity(): void
    {
        Storage::fake('public');
        $operator = $this->createOperator();
        $token = $operator->createToken('test')->plainTextToken;

        $clientUser = User::create([
            'name'     => 'PT ABC Client 3',
            'email'    => 'company3@welltrash.test',
            'password' => Hash::make('password123'),
            'role'     => 'client',
        ]);

        $company = Company::create([
            'user_id'             => $clientUser->id,
            'company_name'        => 'PT Daur Ulang',
            'pic_name'            => 'Siti',
            'phone'               => '081234567899',
            'address'             => 'Jl. Industri No 5',
            'business_category'   => 'Manufacture',
            'subscription_plan'   => 'Enterprise',
            'subscription_status' => 'active',
        ]);

        // Companies list
        $companiesResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/operator/companies');

        $companiesResponse->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(1, 'companies');

        // Month & total trash bags/weight per mitra: completed pickups only.
        $lastMonth = Carbon::today()->subMonthNoOverflow()->startOfMonth();
        foreach ([
            [Carbon::today(), 'completed', 5, 10.5],
            [Carbon::today(), 'completed', 3, 4.25],
            [Carbon::today(), 'scheduled', 9, 99.0],
            [$lastMonth, 'completed', 7, 15.25],
        ] as [$date, $status, $bags, $kg]) {
            Pickup::create(['company_id' => $company->id, 'pickup_date' => $date, 'status' => $status, 'trash_bag_count' => $bags, 'organic_weight' => $kg]);
        }
        $this->withHeader('Authorization', 'Bearer ' . $token)->getJson('/api/operator/companies')
            ->assertJsonPath('companies.0.month_trash_bags', 8)
            ->assertJsonPath('companies.0.month_weight_kg', 14.75)
            ->assertJsonPath('companies.0.total_trash_bags', 15)
            ->assertJsonPath('companies.0.total_weight_kg', 30);

        // Store activity
        $fakeImage = UploadedFile::fake()->image('activity.jpg');
        $storeResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/activities', [
                'company_id'    => $company->id,
                'activity_date' => Carbon::today()->toDateString(),
                'note'          => 'Pemilahan sampah botol plastik',
                'media'         => $fakeImage,
            ]);

        $storeResponse->assertStatus(201)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('company_activities', [
            'company_id' => $company->id,
            'note'       => 'Pemilahan sampah botol plastik',
        ]);
    }

    public function test_operator_can_request_overtime_and_leave(): void
    {
        $operator = $this->createOperator();
        $token = $operator->createToken('test')->plainTextToken;

        // Overtime request
        $overtimeResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/attendance/overtime/request', [
                'date'   => Carbon::tomorrow()->toDateString(),
                'reason' => 'Pengangkutan tumpukan sampah ekstra',
            ]);

        $overtimeResponse->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('overtime_requests', [
            'user_id' => $operator->id,
            'reason'  => 'Pengangkutan tumpukan sampah ekstra',
            'status'  => 'pending',
        ]);

        // Leave request
        $leaveResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/operator/leave-request', [
                'date'   => Carbon::tomorrow()->addDay()->toDateString(),
                'type'   => 'izin',
                'reason' => 'Keperluan keluarga',
            ]);

        $leaveResponse->assertStatus(201)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('leave_requests', [
            'user_id' => $operator->id,
            'type'    => 'izin',
            'status'  => 'pending',
        ]);
    }

    public function test_completing_a_pickup_emails_the_partner_a_pdf_report_once(): void
    {
        Storage::fake('public');
        \Illuminate\Support\Facades\Mail::fake();
        $operator = $this->createOperator();
        $this->clockIn($operator);
        $token = $operator->createToken('test')->plainTextToken;
        $client = User::create(['name' => 'PT Mitra', 'email' => 'mitra@welltrash.test', 'password' => Hash::make('password123'), 'role' => 'company']);
        $company = Company::create(['user_id' => $client->id, 'company_name' => 'PT Mitra Jember', 'pic_name' => 'Budi', 'phone' => '0812', 'address' => 'Jl. A',
            'business_category' => 'F&B', 'subscription_plan' => 'Prime', 'subscription_status' => 'active']);
        $pickup = Pickup::create(['company_id' => $company->id, 'cleanup_id' => $operator->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'scheduled']);
        $submit = fn () => $this->withHeader('Authorization', 'Bearer ' . $token)->postJson("/api/operator/pickups/{$pickup->id}/submit", [
            'organic_weight' => 12.5, 'anorganic_weight' => 8, 'residue_weight' => 3.2,
            'evidence_pickup_path' => UploadedFile::fake()->image('bukti.jpg', 2400, 1800),
        ]);

        $submit()->assertOk();
        \Illuminate\Support\Facades\Mail::assertSent(\App\Mail\PickupReportMail::class, 1);
        \Illuminate\Support\Facades\Mail::assertSent(\App\Mail\PickupReportMail::class, fn ($m) => $m->hasTo('mitra@welltrash.test'));
        // Retried offline sync / double tap is refused, so no second report. (No mail count after it: the test app
        // re-runs earlier after-response callbacks on every request, which a real server's fresh process never does.)
        $submit()->assertStatus(422);

        // The attachment really builds: photo shrunk to <= 900px, PDF renders.
        $photo = \App\Mail\PickupReportMail::compressedPhoto($pickup->fresh()->evidence_pickup_path);
        $this->assertNotNull($photo);
        [$w, $h] = getimagesizefromstring(base64_decode(substr($photo, strlen('data:image/jpeg;base64,'))));
        $this->assertSame([900, 675], [$w, $h]);
        $mail = new \App\Mail\PickupReportMail($pickup->fresh());
        $this->assertStringStartsWith('%PDF', ($mail->attachments()[0])->attachWith(fn ($path) => null, fn ($data) => $data()));
    }
}
