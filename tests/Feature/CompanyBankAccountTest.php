<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\CompanySeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CompanyBankAccountTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_the_official_mandiri_account_is_configured(): void
    {
        $this->assertSame([
            ['holder' => 'PT Sarana Utama Welltrash', 'bank' => 'Bank Mandiri', 'account' => '1430035985470'],
        ], config('company.banks'));
    }

    public function test_mitra_invoice_page_shows_the_official_account(): void
    {
        $this->seed([UserSeeder::class, CompanySeeder::class]);
        $user = User::where('email', 'company@welltrash.com')->firstOrFail();

        $this->actingAs($user)->get(route('company.invoices.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('banks', 1)
                ->where('banks.0.account', '1430035985470'));
    }
}
