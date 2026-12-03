<?php

namespace Tests\Feature;

use App\Http\Middleware\RequireAttendanceArea;
use App\Models\Attendance;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AttendanceAreaTest extends TestCase
{
    use RefreshDatabase;

    private const LAT = -8.165437826780188;
    private const LNG = 113.72784791097219;

    protected function setUp(): void
    {
        parent::setUp();
        Http::fake();
        config(['services.attendance' => ['lat' => self::LAT, 'lng' => self::LNG, 'radius_m' => 50]]);
    }

    public function test_distance_math(): void
    {
        $this->assertEqualsWithDelta(0, RequireAttendanceArea::meters(self::LAT, self::LNG, self::LAT, self::LNG), 0.01);
        // 0.0004° of latitude is ~44.5 m
        $this->assertEqualsWithDelta(44.5, RequireAttendanceArea::meters(self::LAT + 0.0004, self::LNG, self::LAT, self::LNG), 0.5);
    }

    public function test_app_clock_in_requires_radius_and_clock_out_works_anywhere(): void
    {
        $crew = User::factory()->create(['role' => 'CleanUP']);
        $api = fn () => $this->withToken($crew->createToken('t')->plainTextToken);
        $near = ['lat' => self::LAT + 0.0002, 'lng' => self::LNG]; // ~22 m
        $far = ['lat' => self::LAT + 0.0006, 'lng' => self::LNG];  // ~67 m

        $api()->postJson('/api/operator/attendance/clock-in', $far)
            ->assertStatus(422)->assertJsonPath('outside_area', true)->assertJsonPath('distance_m', 67);
        $api()->postJson('/api/operator/attendance/clock-in')
            ->assertStatus(422)->assertJsonPath('message', 'Lokasi GPS tidak terbaca. Aktifkan GPS lalu coba absen lagi.');
        $this->assertSame(0, Attendance::count());

        $api()->postJson('/api/operator/attendance/clock-in', $near)->assertOk();
        $api()->postJson('/api/operator/attendance/clock-out', $far)->assertOk();
        $this->assertNotNull(Attendance::first()->clock_out_at);
    }

    public function test_management_including_coordinator_clocks_in_from_anywhere(): void
    {
        $far = ['lat' => self::LAT + 1, 'lng' => self::LNG]; // ~111 km away
        foreach (['coordinator', 'manager', 'director', 'web_admin'] as $role) {
            $u = User::factory()->create(['role' => $role]);
            $this->app['auth']->forgetGuards(); // each request authenticates its own token
            $this->withToken($u->createToken('t')->plainTextToken)->postJson('/api/operator/attendance/clock-in', $far)->assertOk();
        }
        $this->assertSame(4, Attendance::count());
    }

    public function test_offline_clock_in_is_checked_against_where_it_was_tapped(): void
    {
        $crew = User::factory()->create(['role' => 'CleanUP']);
        $this->withToken($crew->createToken('t')->plainTextToken)
            ->postJson('/api/operator/attendance/clock-in', [
                'lat' => self::LAT + 0.0006, 'lng' => self::LNG,
                'offline_recorded_at' => Carbon::now()->subHour()->toIso8601String(),
            ])->assertStatus(422);
        $this->assertSame(0, Attendance::count());
    }

    public function test_web_portal_follows_the_same_radius(): void
    {
        $crew = User::factory()->create(['role' => 'CleanUP']);
        $far = ['lat' => self::LAT + 0.0006, 'lng' => self::LNG];
        $this->actingAs($crew)->post(route('cleanup.attendance.clockIn'), $far)
            ->assertSessionHas('error');
        $this->assertSame(0, Attendance::count());
        $this->actingAs($crew)->post(route('cleanup.attendance.clockIn'), ['lat' => self::LAT, 'lng' => self::LNG])
            ->assertSessionMissing('error');
        $this->assertSame(1, Attendance::count());
        $this->actingAs($crew)->post(route('cleanup.attendance.clockOut'), $far)
            ->assertSessionMissing('error');
        $this->assertNotNull(Attendance::first()->clock_out_at);
    }
}
