<?php

namespace Tests\Feature;

use App\Mail\PickupReportMail;
use App\Models\Company;
use App\Models\Pickup;
use App\Models\PickupPoint;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PickupPointTest extends TestCase
{
    use RefreshDatabase;

    private const ALL_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class);
    }

    private function company(array $attrs = []): Company
    {
        return Company::create($attrs + [
            'user_id'             => User::factory()->create(['role' => 'company'])->id,
            'company_name'        => 'TEMPUREJO',
            'pic_name'            => 'PIC',
            'phone'               => '0812',
            'address'             => 'Kantor pusat',
            'latitude'            => -8.1,
            'longitude'           => 113.7,
            'subscription_plan'   => 'Premium+',
            'subscription_status' => 'active',
            'pickup_schedule'     => self::ALL_DAYS,
        ]);
    }

    public function test_generator_creates_one_pickup_per_active_point_per_day(): void
    {
        $c = $this->company();
        $a = $c->pickupPoints()->create(['name' => 'Titik A']);
        $b = $c->pickupPoints()->create(['name' => 'Titik B']);
        $c->pickupPoints()->create(['name' => 'Titik Mati', 'is_active' => false]);
        $plain = $this->company(['company_name' => 'Tanpa titik']);

        Artisan::call('pickups:generate', ['--days' => 2]);
        Artisan::call('pickups:generate', ['--days' => 2]); // idempotent

        $today = Carbon::today()->toDateString();
        $this->assertSame(6, $c->pickups()->count()); // 3 days x 2 active points
        $this->assertEqualsCanonicalizing([$a->id, $b->id],
            $c->pickups()->whereDate('pickup_date', $today)->pluck('pickup_point_id')->all());
        $this->assertSame(3, $plain->pickups()->count());
        $this->assertSame(0, $plain->pickups()->whereNotNull('pickup_point_id')->count());
    }

    public function test_adding_a_point_replaces_upcoming_pointless_pickups_and_keeps_history(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $c = $this->company();
        $done = Pickup::create(['company_id' => $c->id, 'pickup_date' => Carbon::yesterday()->toDateString(), 'status' => 'completed', 'organic_weight' => 10]);
        Artisan::call('pickups:generate', ['--days' => 3]);
        $this->assertSame(4, $c->pickups()->whereNull('pickup_point_id')->where('status', 'scheduled')->count());

        $this->actingAs($admin)
            ->post(route('admin.companies.points.store', $c), ['name' => 'Dapur', 'address' => 'Jl. A', 'latitude' => -8.2, 'longitude' => 113.8])
            ->assertRedirect();
        $this->actingAs($admin)
            ->post(route('admin.companies.points.store', $c), ['name' => 'Gudang'])
            ->assertRedirect();

        $upcoming = $c->pickups()->whereDate('pickup_date', '>=', Carbon::today()->toDateString());
        $this->assertSame(0, (clone $upcoming)->whereNull('pickup_point_id')->count());
        $this->assertSame(31 * 2, (clone $upcoming)->count()); // default generator horizon: today + 30 days
        $this->assertNotNull($done->fresh()); // history untouched
    }

    public function test_point_with_history_is_deactivated_instead_of_deleted(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $c = $this->company();
        $pt = $c->pickupPoints()->create(['name' => 'Dapur']);
        Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt->id, 'pickup_date' => Carbon::yesterday()->toDateString(), 'status' => 'completed']);
        $empty = $c->pickupPoints()->create(['name' => 'Kosong']);

        $this->actingAs($admin)->delete(route('admin.companies.points.destroy', [$c, $pt]))->assertRedirect();
        $this->actingAs($admin)->delete(route('admin.companies.points.destroy', [$c, $empty]))->assertRedirect();

        $this->assertFalse($pt->fresh()->is_active);
        $this->assertNull($empty->fresh());
        $this->assertSame(0, $c->pickups()->where('status', 'scheduled')->where('pickup_point_id', $pt->id)->count());
    }

    public function test_points_cannot_be_managed_through_another_company(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $pt = $this->company()->pickupPoints()->create(['name' => 'Dapur']);
        $other = $this->company(['company_name' => 'Lain']);

        $this->actingAs($admin)->delete(route('admin.companies.points.destroy', [$other, $pt]))->assertNotFound();
        $this->assertNotNull($pt->fresh());
    }

    public function test_backup_pickup_keeps_the_point(): void
    {
        $c = $this->company();
        $pt = $c->pickupPoints()->create(['name' => 'Dapur']);
        $p = Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'completed']);

        $this->assertSame($pt->id, $p->createBackup('sisa')->pickup_point_id);
    }

    public function test_destination_prefers_the_point_and_falls_back_to_the_company(): void
    {
        $c = $this->company();
        $withCoords = $c->pickupPoints()->create(['name' => 'Dapur', 'address' => 'Jl. Dapur', 'latitude' => -8.3, 'longitude' => 113.9]);
        $noCoords = $c->pickupPoints()->create(['name' => 'Gudang']);
        $mk = fn ($pt) => Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt?->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'scheduled'])->load('company', 'pickupPoint');

        $this->assertSame(['name' => 'TEMPUREJO — Dapur', 'address' => 'Jl. Dapur', 'lat' => -8.3, 'lng' => 113.9], $mk($withCoords)->destination());
        $this->assertSame(['name' => 'TEMPUREJO — Gudang', 'address' => 'Kantor pusat', 'lat' => -8.1, 'lng' => 113.7], $mk($noCoords)->destination());
        $this->assertSame('TEMPUREJO', $mk(null)->destination()['name']);
    }

    public function test_operator_api_returns_the_pickup_point(): void
    {
        $c = $this->company();
        $pt = $c->pickupPoints()->create(['name' => 'Dapur', 'latitude' => -8.3, 'longitude' => 113.9]);
        Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'scheduled']);
        $operator = User::factory()->create(['role' => 'CleanUP']);

        $this->withHeader('Authorization', 'Bearer ' . $operator->createToken('t')->plainTextToken)
            ->getJson(route('api.operator.pickups'))
            ->assertOk()
            ->assertJsonFragment(['name' => 'Dapur', 'latitude' => -8.3, 'longitude' => 113.9]);
    }

    public function test_report_mail_names_the_point(): void
    {
        $c = $this->company();
        $pt = $c->pickupPoints()->create(['name' => 'Dapur']);
        $p = Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt->id, 'pickup_date' => Carbon::today()->toDateString(), 'status' => 'completed', 'organic_weight' => 5]);

        $mail = new PickupReportMail($p);
        $this->assertStringEndsWith('TEMPUREJO — Dapur', $mail->envelope()->subject);
        $mail->assertSeeInHtml('Dapur');
    }

    public function test_invoice_summary_lists_the_point_per_pickup(): void
    {
        $admin = User::factory()->create(['role' => 'director']);
        $c = $this->company();
        $pt = $c->pickupPoints()->create(['name' => 'Dapur']);
        Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt->id, 'pickup_date' => '2026-11-03', 'status' => 'completed', 'organic_weight' => 7]);
        Pickup::create(['company_id' => $c->id, 'pickup_date' => '2026-11-04', 'status' => 'completed', 'organic_weight' => 3]);

        $this->actingAs($admin)
            ->getJson(route('admin.invoices.pickupSummary', ['company_id' => $c->id, 'period_start' => '2026-11-01', 'period_end' => '2026-11-30']))
            ->assertOk()
            ->assertJsonPath('totals.total', 10)
            ->assertJsonPath('pickups.0.point', 'Dapur')
            ->assertJsonPath('pickups.1.point', null);
    }

    public function test_mitra_dashboard_and_profile_show_points(): void
    {
        $c = $this->company();
        $pt = $c->pickupPoints()->create(['name' => 'Dapur']);
        $c->pickupPoints()->create(['name' => 'Lama', 'is_active' => false]);
        Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $pt->id, 'pickup_date' => Carbon::today()->startOfMonth()->toDateString(), 'status' => 'completed', 'organic_weight' => 4, 'residue_weight' => 1, 'trash_bag_count' => 2]);

        $this->actingAs($c->user)->get(route('company.dashboard'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('points_summary', 1)
                ->where('points_summary.0.name', 'Dapur')
                ->where('points_summary.0.trips', 1)
                ->where('points_summary.0.kg', 5)
                ->where('points_summary.0.bags', 2));

        $this->actingAs($c->user)->get(route('company.mitra'))
            ->assertInertia(fn (Assert $page) => $page->has('pickup_points', 1)->where('pickup_points.0.name', 'Dapur'));
    }

    public function test_invoice_package_and_monthly_report_render_with_points(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');
        $img = imagecreatetruecolor(640, 480);
        ob_start(); imagejpeg($img); \Illuminate\Support\Facades\Storage::disk('public')->put('pickups/evidence/p.jpg', ob_get_clean());

        $pr = User::factory()->create(['role' => 'web_admin']);
        $c = $this->company();
        $a = $c->pickupPoints()->create(['name' => 'Dapur']);
        $b = $c->pickupPoints()->create(['name' => 'Gudang']);
        Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $a->id, 'pickup_date' => '2026-11-01', 'status' => 'completed', 'organic_weight' => 30, 'trash_bag_count' => 2, 'evidence_pickup_path' => 'pickups/evidence/p.jpg']);
        Pickup::create(['company_id' => $c->id, 'pickup_point_id' => $b->id, 'pickup_date' => '2026-11-01', 'status' => 'completed', 'organic_weight' => 20]);

        $this->actingAs($pr)->post(route('admin.invoices.store'), [
            'company_id' => $c->id, 'invoice_number' => '900',
            'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 1000000,
            'legal_name' => 'PT Uji', 'representative_name' => 'Uji', 'representative_title' => 'Manager',
        ])->assertSessionHasNoErrors();

        $pdf = \Illuminate\Support\Facades\Storage::disk('public')->get(\App\Models\Invoice::firstOrFail()->pdf_path);
        $this->assertStringStartsWith('%PDF', $pdf);
        $this->assertStringStartsWith('%PDF', $c->wasteReportPdf('2026-11')->output());
    }
}
