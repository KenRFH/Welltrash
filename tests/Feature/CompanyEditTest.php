<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CompanyEditTest extends TestCase
{
    use RefreshDatabase;

    private const ALL_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class);
        Storage::fake('public');
    }

    private function company(): Company
    {
        return Company::create([
            'user_id' => User::factory()->create(['role' => 'company', 'email' => 'lama@mitra.test'])->id,
            'company_name' => 'Lama', 'pic_name' => 'PIC', 'phone' => '0812', 'address' => 'tes',
            'subscription_plan' => 'Premium+', 'subscription_status' => 'active',
            'pickup_schedule' => self::ALL_DAYS, 'signed_mou_path' => 'documents/mous/lama.pdf',
        ]);
    }

    private function payload(array $override = []): array
    {
        return $override + [
            'company_name' => 'Baru', 'legal_name' => 'PT Baru', 'representative_name' => 'Rina', 'representative_title' => 'Direktur',
            'pic_name' => 'Budi', 'phone' => '0899', 'email' => 'baru@mitra.test', 'business_category' => 'Hotel',
            'address' => 'Jl. Baru 1', 'latitude' => -8.17, 'longitude' => 113.7,
            'subscription_plan' => 'Premium+', 'pickup_schedule' => self::ALL_DAYS,
        ];
    }

    public function test_director_edits_every_detail_and_files_are_replaced(): void
    {
        $company = $this->company();
        Storage::disk('public')->put('documents/mous/lama.pdf', 'x');

        $this->actingAs(User::factory()->create(['role' => 'director']))
            ->post(route('admin.companies.update', $company), $this->payload([
                'signed_mou' => UploadedFile::fake()->create('mou.pdf', 10, 'application/pdf'),
                'logo' => UploadedFile::fake()->image('logo.png'),
            ]))->assertSessionHasNoErrors();

        $company->refresh();
        foreach (collect($this->payload())->except('email') as $key => $value) {
            $this->assertEquals($value, $company->$key, $key);
        }
        $this->assertSame('manual', $company->coordinates_source);
        $this->assertSame('baru@mitra.test', $company->user->email);
        Storage::disk('public')->assertExists([$company->signed_mou_path, $company->logo_path]);
        Storage::disk('public')->assertMissing('documents/mous/lama.pdf');
    }

    public function test_pickups_are_rebuilt_only_when_the_days_change(): void
    {
        $company = $this->company();
        $company->regenerateUpcomingPickups();
        $ids = $company->pickups()->pluck('id')->all();
        $this->actingAs(User::factory()->create(['role' => 'manager']));

        $this->post(route('admin.companies.update', $company), $this->payload())->assertSessionHasNoErrors();
        $this->assertSame($ids, $company->pickups()->pluck('id')->all());
        $this->assertSame('documents/mous/lama.pdf', $company->fresh()->signed_mou_path);

        $this->post(route('admin.companies.update', $company), $this->payload(['pickup_schedule' => ['Senin']]))->assertSessionHasNoErrors();
        $this->assertNotEmpty($company->pickups()->get());
        $this->assertTrue($company->pickups()->get()->every(fn ($p) => Carbon::parse($p->pickup_date)->isMonday()));
    }

    public function test_login_email_needs_account_role_and_coordinator_is_blocked(): void
    {
        $company = $this->company();

        $this->actingAs(User::factory()->create(['role' => 'web_admin']))
            ->post(route('admin.companies.update', $company), $this->payload())->assertSessionHasNoErrors();
        $this->assertSame('Baru', $company->fresh()->company_name);
        $this->assertSame('lama@mitra.test', $company->user->fresh()->email);

        $this->actingAs(User::factory()->create(['role' => 'coordinator']))
            ->post(route('admin.companies.update', $company), $this->payload())->assertForbidden();
    }

    public function test_rejects_taken_email_too_many_days_and_half_a_coordinate(): void
    {
        $company = $this->company();
        User::factory()->create(['email' => 'dipakai@mitra.test']);

        $this->actingAs(User::factory()->create(['role' => 'superadmin']))
            ->post(route('admin.companies.update', $company), $this->payload([
                'email' => 'dipakai@mitra.test', 'subscription_plan' => 'Reguler', 'longitude' => null,
            ]))->assertSessionHasErrors(['email', 'pickup_schedule', 'longitude']);
        $this->assertSame('Lama', $company->fresh()->company_name);
    }
}
