<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Company;
use App\Models\Pickup;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;

class LiveGpsTrackingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class);
    }

    public function test_cleanup_operator_can_update_gps_location(): void
    {
        $operator = User::factory()->create([
            'role' => 'CleanUP',
        ]);

        $response = $this->actingAs($operator)
            ->postJson(route('cleanup.location.update'), [
                'lat' => -8.1724,
                'lng' => 113.6995,
            ]);

        $response->assertOk()
            ->assertJson(['success' => true]);

        $operator->refresh();
        $this->assertEquals(-8.1724, round($operator->current_lat, 4));
        $this->assertEquals(113.6995, round($operator->current_lng, 4));
        $this->assertNotNull($operator->last_location_at);
    }

    public function test_operator_can_update_gps_via_mobile_api(): void
    {
        $operator = User::factory()->create(['role' => 'CleanUP']);
        $token = $operator->createToken('test-token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson(route('api.operator.location'), [
                'lat' => -8.1800,
                'lng' => 113.7200,
            ]);

        $response->assertOk()
            ->assertJson(['success' => true]);

        $operator->refresh();
        $this->assertEquals(-8.1800, round($operator->current_lat, 4));
        $this->assertEquals(113.7200, round($operator->current_lng, 4));
        $this->assertNotNull($operator->last_location_at);
    }

    public function test_location_reply_tells_the_app_whether_to_keep_tracking(): void
    {
        $operator = User::factory()->create(['role' => 'CleanUP']);
        $send = fn () => $this->actingAs($operator, 'sanctum')->postJson(route('api.operator.location'), ['lat' => -8.18, 'lng' => 113.72])->assertOk()->json('tracking');

        $this->assertFalse($send());
        $shift = \App\Models\Attendance::create(['user_id' => $operator->id, 'date' => Carbon::today()->toDateString(), 'clock_in_at' => now()]);
        $this->assertTrue($send());
        $shift->update(['clock_out_at' => now()]);
        $this->assertFalse($send());
    }

    public function test_crew_only_leaves_out_the_heavy_lists(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'director']))
            ->getJson(route('admin.cleanups.liveLocations', ['crew_only' => 1]))
            ->assertOk()->assertJsonStructure(['cleanups'])->assertJsonMissingPath('companies');
    }

    public function test_admin_can_retrieve_live_fleet_locations(): void
    {
        $admin = User::factory()->create(['role' => 'director']);

        $operator = User::factory()->create([
            'role'             => 'CleanUP',
            'current_lat'      => -8.1700,
            'current_lng'      => 113.7000,
            'last_location_at' => Carbon::now(),
        ]);

        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id'              => $companyUser->id,
            'company_name'         => 'PT Jember Sejahtera',
            'pic_name'             => 'Hendra',
            'address'              => 'Jl. Gajah Mada No. 10',
            'latitude'             => -8.1710,
            'longitude'            => 113.6980,
            'phone'                => '081234567890',
            'subscription_plan'    => 'Reguler',
            'subscription_status'  => 'active',
            'signed_mou_path'      => 'documents/mous/sample.pdf',
        ]);

        Pickup::create([
            'company_id'  => $company->id,
            'cleanup_id'  => $operator->id,
            'pickup_date' => Carbon::today()->toDateString(),
            'status'      => 'completed',
            'organic_weight' => 15.5,
        ]);

        $response = $this->actingAs($admin)
            ->getJson(route('admin.cleanups.liveLocations'));

        $response->assertOk()
            ->assertJsonStructure([
                'cleanups' => [
                    '*' => [
                        'id',
                        'name',
                        'current_lat',
                        'current_lng',
                        'is_online',
                        'active_task',
                    ],
                ],
                'companies' => [
                    '*' => [
                        'id',
                        'company_name',
                        'latitude',
                        'longitude',
                        'status',
                        'driver_name',
                        'detail_url',
                    ],
                ],
            ]);

        $this->assertTrue(
            collect($response->json('cleanups'))->contains('id', $operator->id)
        );
        $companyData = collect($response->json('companies'))->firstWhere('id', $company->id);
        $this->assertNotNull($companyData);
        $this->assertEquals('completed', $companyData['status']);
        $this->assertEquals($operator->name, $companyData['driver_name']);
    }

    public function test_company_can_track_assigned_operator_when_on_the_way(): void
    {
        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id'              => $companyUser->id,
            'company_name'         => 'PT Sumber Makmur',
            'pic_name'             => 'Bambang',
            'address'              => 'Jl. Mastrip No 5, Jember',
            'latitude'             => -8.1650,
            'longitude'            => 113.7120,
            'phone'                => '08123456789',
            'subscription_plan'    => 'Prime',
            'subscription_status'  => 'active',
            'signed_mou_path'      => 'documents/mous/sample.pdf',
        ]);

        $operator = User::factory()->create([
            'role'             => 'CleanUP',
            'current_lat'      => -8.1680,
            'current_lng'      => 113.7050,
            'last_location_at' => Carbon::now(),
        ]);

        // Pickup today with status on_the_way
        $pickup = Pickup::create([
            'company_id'  => $company->id,
            'cleanup_id'  => $operator->id,
            'pickup_date' => Carbon::today()->toDateString(),
            'status'      => 'on_the_way',
        ]);

        $response = $this->actingAs($companyUser)
            ->getJson(route('company.tracking.active'));

        $response->assertOk()
            ->assertJson([
                'tracking_active' => true,
                'pickup' => [
                    'id'     => $pickup->id,
                    'status' => 'on_the_way',
                ],
                'driver' => [
                    'name' => $operator->name,
                ],
                'destination' => [
                    'company_name' => 'PT Sumber Makmur',
                ],
            ]);
    }

    public function test_company_tracking_follows_the_freshest_phone_on_shift_in_the_vehicle(): void
    {
        $vehicle = \App\Models\Vehicle::create(['name' => 'Viar', 'license_plate' => 'P 1 AA', 'type' => 'Motor', 'status' => 'available']);
        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id' => $companyUser->id, 'company_name' => 'PT A', 'pic_name' => 'A', 'address' => 'Jl', 'phone' => '08', 'subscription_status' => 'active',
        ]);
        $crew = fn (float $lat, int $minutesAgo, bool $clockedOut) => tap(User::factory()->create([
            'role' => 'CleanUP', 'vehicle_id' => $vehicle->id, 'current_lat' => $lat, 'current_lng' => 113.7, 'last_location_at' => now()->subMinutes($minutesAgo),
        ]), fn (User $u) => \App\Models\Attendance::create([
            'user_id' => $u->id, 'date' => Carbon::today()->toDateString(), 'clock_in_at' => now()->subHours(3), 'clock_out_at' => $clockedOut ? now() : null, 'status' => 'present',
        ]));
        $pressedOtw = $crew(-8.1, 180, false);
        $crew(-8.2, 1, false);
        $crew(-8.3, 0, true); // went home: must not drag the truck along
        Pickup::create(['company_id' => $company->id, 'cleanup_id' => $pressedOtw->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'on_the_way']);

        $this->actingAs($companyUser)->getJson(route('company.tracking.active'))
            ->assertOk()
            ->assertJsonPath('driver.name', $pressedOtw->name)
            ->assertJsonPath('driver.lat', -8.2)
            ->assertJsonPath('driver.is_recent', true);
    }

    public function test_company_tracking_returns_false_when_no_active_pickup(): void
    {
        $companyUser = User::factory()->create(['role' => 'company']);
        Company::create([
            'user_id'              => $companyUser->id,
            'company_name'         => 'PT Sunyi Senyap',
            'pic_name'             => 'Dewi',
            'address'              => 'Jl. Jawa No 10, Jember',
            'phone'                => '08129876543',
            'subscription_plan'    => 'Reguler',
            'subscription_status'  => 'active',
            'signed_mou_path'      => 'documents/mous/sample2.pdf',
        ]);

        $response = $this->actingAs($companyUser)
            ->getJson(route('company.tracking.active'));

        $response->assertOk()
            ->assertJson(['tracking_active' => false]);
    }

    public function test_admin_can_see_cleanup_even_without_gps_coordinates(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $operatorWithoutGps = User::factory()->create([
            'role'             => 'CleanUP',
            'current_lat'      => null,
            'current_lng'      => null,
            'last_location_at' => null,
        ]);

        $response = $this->actingAs($admin)
            ->getJson(route('admin.cleanups.liveLocations'));

        $response->assertOk();
        $this->assertTrue(
            collect($response->json('cleanups'))->contains('id', $operatorWithoutGps->id)
        );
    }

    public function test_cleanup_update_status_records_gps_coordinates(): void
    {
        $operator = User::factory()->create(['role' => 'CleanUP']);
        $this->clockIn($operator);
        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id'              => $companyUser->id,
            'company_name'         => 'PT Sumber Makmur',
            'pic_name'             => 'Bambang',
            'address'              => 'Jl. Mastrip No 5, Jember',
            'phone'                => '08123456789',
            'subscription_plan'    => 'Prime',
            'subscription_status'  => 'active',
            'signed_mou_path'      => 'documents/mous/sample.pdf',
        ]);

        $pickup = Pickup::create([
            'company_id'  => $company->id,
            'pickup_date' => Carbon::today()->toDateString(),
            'status'      => 'scheduled',
        ]);

        $response = $this->actingAs($operator)
            ->put(route('cleanup.updateStatus', $pickup->id), [
                'status' => 'on_the_way',
                'lat'    => -8.1755,
                'lng'    => 113.7022,
            ]);

        $response->assertRedirect();
        $operator->refresh();
        $this->assertEquals(-8.1755, round($operator->current_lat, 4));
        $this->assertEquals(113.7022, round($operator->current_lng, 4));
    }

    public function test_operator_api_update_pickup_status_records_gps_coordinates(): void
    {
        $operator = User::factory()->create(['role' => 'CleanUP']);
        $this->clockIn($operator);
        $token = $operator->createToken('test-token')->plainTextToken;

        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id'              => $companyUser->id,
            'company_name'         => 'PT Makmur Jaya',
            'pic_name'             => 'Andi',
            'address'              => 'Jl. Riau No 2',
            'phone'                => '08123456781',
            'subscription_plan'    => 'Reguler',
            'subscription_status'  => 'active',
            'signed_mou_path'      => 'documents/mous/sample.pdf',
        ]);

        $pickup = Pickup::create([
            'company_id'  => $company->id,
            'pickup_date' => Carbon::today()->toDateString(),
            'status'      => 'scheduled',
        ]);

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->putJson(route('api.operator.pickups.status', $pickup->id), [
                'status' => 'on_the_way',
                'lat'    => -8.1810,
                'lng'    => 113.7150,
            ]);

        $response->assertOk()
            ->assertJson(['success' => true]);

        $operator->refresh();
        $this->assertEquals(-8.1810, round($operator->current_lat, 4));
        $this->assertEquals(113.7150, round($operator->current_lng, 4));
    }

    public function test_admin_can_access_monitoring_map_screen(): void
    {
        $admin = User::factory()->create(['role' => 'director']);

        $response = $this->actingAs($admin)
            ->get(route('admin.monitoring.map'));

        $response->assertOk();
    }
    public function test_admin_can_download_day_evidence_as_zip(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');
        \Illuminate\Support\Facades\Storage::disk('public')->put('evidence/a.jpg', 'img');
        $admin = User::factory()->create(['role' => 'director']);
        $company = Company::create([
            'user_id' => User::factory()->create(['role' => 'company'])->id,
            'company_name' => 'SPPG Arjasa', 'pic_name' => 'X', 'phone' => '08', 'address' => 'Jl', 'subscription_status' => 'active',
        ]);
        $date = Carbon::today()->toDateString();
        Pickup::create(['company_id' => $company->id, 'pickup_date' => $date, 'status' => 'completed', 'evidence_pickup_path' => 'evidence/a.jpg']);
        Pickup::create(['company_id' => $company->id, 'pickup_date' => $date, 'status' => 'completed', 'evidence_pickup_path' => 'evidence/missing.jpg']);

        $response = $this->actingAs($admin)->get(route('admin.monitoring.evidence', ['date' => $date]));

        $response->assertOk()->assertDownload("bukti-penjemputan-{$date}.zip");
        $zip = new \ZipArchive();
        $zip->open($response->baseResponse->getFile()->getPathname());
        $this->assertSame(1, $zip->numFiles);
        $this->assertStringStartsWith('sppg-arjasa-completed-', $zip->getNameIndex(0));

        // Nothing to download: back to the page instead of an empty ZIP.
        $this->actingAs($admin)->get(route('admin.monitoring.evidence', ['date' => '2020-01-01']))->assertRedirect();
    }

    public function test_admin_can_access_company_detail_screen(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id'             => $companyUser->id,
            'company_name'        => 'Test Company',
            'pic_name'            => 'Budi',
            'phone'               => '08123456789',
            'address'             => 'Jl. Test',
            'latitude'            => -8.17,
            'longitude'           => 113.70,
            'subscription_status' => 'active',
        ]);

        $response = $this->actingAs($admin)
            ->get(route('admin.companies.show', $company->id));

        $response->assertOk();
    }


    public function test_company_registration_persists_explicit_gps_coordinates(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');

        $user = User::factory()->create(['role' => 'company']);

        $response = $this->actingAs($user)->post(route('company.store'), [
            'company_name'      => 'PT Cafe Jember Indah',
            'pic_name'          => 'Bayu',
            'address'           => 'Jl. Jawa No. 12, Jember',
            'latitude'          => -8.1695,
            'longitude'         => 113.7140,
            'phone'             => '081234567899',
            'business_category' => 'Cafe',
            'subscription_plan' => 'Reguler',
            'pickup_schedule'   => ['Senin', 'Rabu'],
            'signed_mou'        => \Illuminate\Http\UploadedFile::fake()->create('mou.pdf', 100, 'application/pdf'),
        ]);

        $response->assertRedirect(route('company.dashboard'));

        $company = Company::where('user_id', $user->id)->first();
        $this->assertNotNull($company);
        $this->assertEquals(-8.1695, round($company->latitude, 4));
        $this->assertEquals(113.7140, round($company->longitude, 4));
    }

    public function test_admin_can_create_company_with_gps_coordinates(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');

        $admin = User::factory()->create(['role' => 'director']);

        $response = $this->actingAs($admin)->post(route('admin.accounts.store'), [
            'name'              => 'Mitra Baru Jember',
            'email'             => 'mitrabaru@jember.com',
            'password'          => 'password123',
            'role'              => 'company',
            'company_name'      => 'PT Mitra Baru Jember',
            'pic_name'          => 'Dodi',
            'address'           => 'Jl. Danau Toba No. 5, Jember',
            'latitude'          => -8.1788,
            'longitude'         => 113.7211,
            'phone'             => '08987654321',
            'business_category' => 'Restoran',
            'subscription_plan' => 'Prime',
            'pickup_schedule'   => ['Senin', 'Selasa', 'Rabu'],
            'signed_mou'        => \Illuminate\Http\UploadedFile::fake()->create('mou.pdf', 100, 'application/pdf'),
        ]);

        $response->assertSessionHas('success');

        $createdCompany = Company::where('company_name', 'PT Mitra Baru Jember')->first();
        $this->assertNotNull($createdCompany);
        $this->assertEquals(-8.1788, round($createdCompany->latitude, 4));
        $this->assertEquals(113.7211, round($createdCompany->longitude, 4));
    }

    private function makeCompany(array $attrs = []): Company
    {
        $companyUser = User::factory()->create(['role' => 'company']);

        return Company::create(array_merge([
            'user_id'             => $companyUser->id,
            'company_name'        => 'Klinik Jember Indah',
            'pic_name'            => 'dr. Maya',
            'phone'               => '08123456789',
            'address'             => 'Jl. PB Sudirman No. 10, Patrang, Jember',
            'latitude'            => null,
            'longitude'           => null,
            'subscription_status' => 'active',
        ], $attrs));
    }

    public function test_live_locations_does_not_geocode_or_persist_guessed_coordinates(): void
    {
        Http::fake();
        $admin = User::factory()->create(['role' => 'director']);
        $company = $this->makeCompany();

        $response = $this->actingAs($admin)->getJson(route('admin.cleanups.liveLocations'));
        $response->assertOk();

        Http::assertNothingSent();
        $company->refresh();
        $this->assertNull($company->latitude);
        $this->assertNull($company->longitude);

        $row = collect($response->json('companies'))->firstWhere('id', $company->id);
        $this->assertNull($row['latitude']);
        $this->assertNull($row['longitude']);
    }

    public function test_live_locations_follow_the_chosen_date(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $company = $this->makeCompany();
        $andik = User::factory()->create(['role' => 'CleanUP', 'name' => 'Andik']);
        $adit = User::factory()->create(['role' => 'CleanUP', 'name' => 'Adit']);
        $done = Pickup::create(['company_id' => $company->id, 'cleanup_id' => $andik->id, 'pickup_date' => '2026-12-03', 'status' => 'completed', 'organic_weight' => 2, 'anorganic_weight' => 1.5, 'evidence_pickup_path' => 'pickups/evidence/a.jpg']);
        $done->crew()->syncWithoutDetaching([$adit->id]);
        Pickup::create(['company_id' => $company->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'scheduled']);

        $res = $this->actingAs($admin)->getJson(route('admin.cleanups.liveLocations', ['date' => '2026-12-03']))->assertOk();
        $res->assertJsonPath('date', '2026-12-03')
            ->assertJsonCount(1, 'pickups')
            ->assertJsonPath('pickups.0.status', 'completed')
            ->assertJsonPath('pickups.0.crew', ['Adit', 'Andik'])
            ->assertJsonPath('pickups.0.evidence_url', asset('storage/pickups/evidence/a.jpg'))
            ->assertJsonPath('pickups.0.total_weight', 3.5);
        $this->assertSame('completed', collect($res->json('companies'))->firstWhere('id', $company->id)['status']);

        // No date: today, as before.
        $this->actingAs($admin)->getJson(route('admin.cleanups.liveLocations'))
            ->assertJsonPath('pickups.0.status', 'scheduled');
        $this->actingAs($admin)->getJson(route('admin.cleanups.liveLocations', ['date' => 'besok']))->assertStatus(422);
    }

    public function test_pickups_list_puts_otw_first_then_latest_handled_with_earliest_at_bottom(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $company = $this->makeCompany();
        $day = '2026-12-03';
        $at = fn (string $status, string $time) => tap(Pickup::create(['company_id' => $company->id, 'pickup_date' => $day, 'status' => $status]),
            fn ($p) => Pickup::whereKey($p->id)->update(['updated_at' => "$day $time"]))->id;
        $sched  = $at('scheduled', '06:00');
        $early  = $at('completed', '08:00');
        $failed = $at('failed', '09:30');
        $otw    = $at('on_the_way', '07:00');
        $late   = $at('completed', '11:00');

        $ids = collect($this->actingAs($admin)->getJson(route('admin.cleanups.liveLocations', ['date' => $day]))->json('pickups'))->pluck('id')->all();
        $this->assertSame([$otw, $late, $failed, $early, $sched], $ids);
    }

    public function test_companies_geocode_artisan_command(): void
    {
        Http::fake([
            'nominatim.openstreetmap.org/*' => Http::response([['lat' => '-8.2770', 'lon' => '113.5350']]),
        ]);
        $company = $this->makeCompany(['address' => 'Jl. Rambipuji Balung, Jember']);

        $this->artisan('companies:geocode')->assertExitCode(0);

        $company->refresh();
        $this->assertEquals(-8.2770, round($company->latitude, 4));
        $this->assertEquals(113.5350, round($company->longitude, 4));
        $this->assertEquals('geocoded', $company->coordinates_source);
    }

    public function test_geocode_command_leaves_company_null_when_address_not_found(): void
    {
        Http::fake(['nominatim.openstreetmap.org/*' => Http::response([])]);
        $company = $this->makeCompany(['address' => 'Alamat Tidak Dikenal']);

        $this->artisan('companies:geocode')->assertExitCode(0);

        $company->refresh();
        $this->assertNull($company->latitude);
        $this->assertNull($company->longitude);
    }

    public function test_geocode_force_never_overwrites_manual_coordinates(): void
    {
        Http::fake([
            'nominatim.openstreetmap.org/*' => Http::response([['lat' => '-8.0000', 'lon' => '113.0000']]),
        ]);
        $company = $this->makeCompany([
            'latitude'           => -8.1518,
            'longitude'          => 113.7161,
            'coordinates_source' => 'manual',
        ]);

        $this->artisan('companies:geocode', ['--force' => true])->assertExitCode(0);

        $company->refresh();
        $this->assertEquals(-8.1518, round($company->latitude, 4));
        $this->assertEquals(113.7161, round($company->longitude, 4));
        Http::assertNothingSent();
    }

    public function test_admin_can_update_company_coordinates_directly(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $companyUser = User::factory()->create(['role' => 'company']);
        $company = Company::create([
            'user_id'             => $companyUser->id,
            'company_name'        => 'Kafe Senja Jember',
            'pic_name'            => 'Budi',
            'phone'               => '08123456789',
            'address'             => 'Jl. Riau No. 12',
            'latitude'            => -8.17,
            'longitude'           => 113.70,
            'subscription_status' => 'active',
        ]);

        $response = $this->actingAs($admin)
            ->patchJson(route('admin.companies.updateCoordinates', $company->id), [
                'latitude'  => -8.1518,
                'longitude' => 113.7161,
            ]);

        $response->assertOk()
            ->assertJsonPath('success', true);

        $company->refresh();
        $this->assertEquals(-8.1518, round($company->latitude, 4));
        $this->assertEquals(113.7161, round($company->longitude, 4));
        $this->assertEquals('manual', $company->coordinates_source);
    }

}
