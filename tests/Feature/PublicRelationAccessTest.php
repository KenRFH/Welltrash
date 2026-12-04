<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Pickup;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicRelationAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_pr_manages_mitra_invoices_and_reports_but_not_operations(): void
    {
        $pr = User::factory()->create(['role' => 'web_admin']);
        $company = Company::create([
            'user_id' => User::factory()->create(['role' => 'company'])->id,
            'company_name' => 'SPPG Arjasa', 'pic_name' => 'X', 'phone' => '08', 'address' => 'Jl', 'subscription_status' => 'active',
        ]);
        Pickup::create(['company_id' => $company->id, 'pickup_date' => '2026-11-10', 'status' => 'completed', 'organic_weight' => 5]);

        $this->assertSame(route('admin.companies.index'), $pr->homeUrl());

        foreach (['admin.companies.index', 'admin.invoices.index', 'admin.invoices.create', 'admin.monitoring.map', 'webadmin.dashboard'] as $name) {
            $this->actingAs($pr)->get(route($name))->assertOk();
        }
        $this->actingAs($pr)->get(route('admin.companies.show', $company))->assertOk();
        $this->actingAs($pr)->get(route('admin.companies.report', ['company' => $company, 'month' => '2026-11']))
            ->assertOk()->assertDownload('laporan-sampah-sppg-arjasa-2026-11.pdf');

        foreach (['admin.dashboard', 'admin.vehicles.index', 'admin.attendance.index', 'admin.accounts.index', 'admin.reports.monthly'] as $name) {
            $this->actingAs($pr)->get(route($name))->assertForbidden();
        }
        $this->actingAs($pr)->patch(route('admin.attendance.updateSalary', $pr), [])->assertForbidden();
    }

    public function test_coordinator_still_cannot_open_mitra_or_invoices(): void
    {
        $coordinator = User::factory()->create(['role' => 'coordinator']);
        $this->actingAs($coordinator)->get(route('admin.companies.index'))->assertForbidden();
        $this->actingAs($coordinator)->get(route('admin.invoices.index'))->assertForbidden();
        $this->actingAs($coordinator)->get(route('admin.monitoring.map'))->assertOk();
    }
}
