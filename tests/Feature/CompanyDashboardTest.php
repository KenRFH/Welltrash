<?php

namespace Tests\Feature;

use App\Models\Pickup;
use App\Models\User;
use Database\Seeders\CompanySeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CompanyDashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_company_can_render_dashboard_screen(): void
    {
        $this->seed([UserSeeder::class, CompanySeeder::class]);

        $user = User::where('email', 'company@welltrash.com')->first();
        $this->assertNotNull($user);

        $response = $this->actingAs($user)->get(route('company.dashboard'));

        $response->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Company/Dashboard')
                ->has('company')
                ->has('statistics')
                ->has('weekly_statistics')
                ->has('month_kg')
                ->has('upcoming')
                ->has('recent')
                ->has('monthly_trash_bags', 6)
                ->where('monthly_trash_bags.5.month', now()->format('Y-m'))
            );
    }

    public function test_dashboard_counts_trash_bags_per_month(): void
    {
        $this->seed([UserSeeder::class, CompanySeeder::class]);
        $user = User::where('email', 'company@welltrash.com')->first();
        $company = $user->company;
        $company->pickups()->delete();

        Pickup::create(['company_id' => $company->id, 'pickup_date' => now()->startOfMonth()->toDateString(), 'status' => 'completed', 'trash_bag_count' => 4]);
        Pickup::create(['company_id' => $company->id, 'pickup_date' => now()->startOfMonth()->addDay()->toDateString(), 'status' => 'completed', 'trash_bag_count' => 3]);
        Pickup::create(['company_id' => $company->id, 'pickup_date' => now()->startOfMonth()->subMonthNoOverflow()->toDateString(), 'status' => 'completed', 'trash_bag_count' => 5]);
        // not completed: ignored
        Pickup::create(['company_id' => $company->id, 'pickup_date' => now()->startOfMonth()->addDays(2)->toDateString(), 'status' => 'failed', 'trash_bag_count' => 9]);

        $this->actingAs($user)->get(route('company.dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('monthly_trash_bags.5.bags', 7)
                ->where('monthly_trash_bags.4.bags', 5)
                ->where('monthly_trash_bags.0.bags', 0)
            );
    }
}
