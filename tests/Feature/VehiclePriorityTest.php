<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Pickup;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehiclePriority;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class VehiclePriorityTest extends TestCase
{
    use RefreshDatabase;

    private function company(string $name): Company
    {
        $owner = User::create(['name' => $name, 'email' => uniqid() . '@welltrash.test', 'password' => Hash::make('x'), 'role' => 'company']);
        $co = Company::create(['user_id' => $owner->id, 'company_name' => $name, 'pic_name' => 'x', 'address' => 'x', 'phone' => '1', 'business_category' => 'resto', 'subscription_plan' => 'basic', 'subscription_status' => 'active']);
        Pickup::create(['company_id' => $co->id, 'pickup_date' => Carbon::today(), 'status' => 'scheduled']);
        return $co;
    }

    private function crewIn(Vehicle $v, string $name): User
    {
        return User::create(['name' => $name, 'email' => strtolower($name) . '@welltrash.test', 'password' => Hash::make('x'), 'role' => 'CleanUP', 'vehicle_id' => $v->id]);
    }

    /** {company_name: is_priority} as the operator app receives it. */
    private function prioritiesSeenBy(User $u, ?string $date = null): array
    {
        $this->app['auth']->forgetGuards();
        $res = $this->withToken($u->createToken('t')->plainTextToken)
            ->getJson('/api/operator/pickups' . ($date ? "?date={$date}" : ''))->assertOk();
        return collect($res->json('pickups'))->mapWithKeys(fn ($p) => [$p['company']['company_name'] => $p['is_priority']])->sortKeys()->all();
    }

    public function test_priority_is_per_vehicle_and_per_date(): void
    {
        $a = Vehicle::create(['name' => 'Truk A', 'license_plate' => 'P 1 A', 'type' => 'Truk Boks', 'status' => 'active']);
        $b = Vehicle::create(['name' => 'Truk B', 'license_plate' => 'P 2 B', 'type' => 'Truk Boks', 'status' => 'active']);
        [$x, $y, $z] = [$this->company('X'), $this->company('Y'), $this->company('Z')];
        $crewA = $this->crewIn($a, 'Ana');
        $crewB = $this->crewIn($b, 'Budi');
        $noVehicle = User::create(['name' => 'Cici', 'email' => 'cici@welltrash.test', 'password' => Hash::make('x'), 'role' => 'CleanUP']);

        $koordinator = User::create(['name' => 'Anton', 'email' => 'anton@welltrash.test', 'password' => Hash::make('x'), 'role' => 'coordinator']);
        $today = Carbon::today()->toDateString();
        $this->actingAs($koordinator)->put(route('admin.priorities.update'), ['date' => $today, 'vehicle_id' => $a->id, 'company_ids' => [$x->id, $y->id, $z->id]])->assertRedirect();
        $this->actingAs($koordinator)->put(route('admin.priorities.update'), ['date' => $today, 'vehicle_id' => $b->id, 'company_ids' => [$y->id]])->assertRedirect();
        // A plan for tomorrow must not leak into today.
        $this->actingAs($koordinator)->put(route('admin.priorities.update'), ['date' => Carbon::tomorrow()->toDateString(), 'vehicle_id' => $b->id, 'company_ids' => [$x->id]])->assertRedirect();

        $this->assertSame(['X' => true, 'Y' => true, 'Z' => true], $this->prioritiesSeenBy($crewA));
        $this->assertSame(['X' => false, 'Y' => true, 'Z' => false], $this->prioritiesSeenBy($crewB));
        $this->assertSame(['X' => false, 'Y' => false, 'Z' => false], $this->prioritiesSeenBy($noVehicle));
        $this->assertFalse(\Illuminate\Support\Facades\Schema::hasColumn('companies', 'is_priority'), 'priority is never a global mitra flag');

        // Editing replaces the list; empty clears it.
        $this->actingAs($koordinator)->put(route('admin.priorities.update'), ['date' => $today, 'vehicle_id' => $a->id, 'company_ids' => [$z->id]])->assertRedirect();
        $this->assertSame([$z->id], VehiclePriority::companyIdsFor($a->id, $today));
        $this->actingAs($koordinator)->put(route('admin.priorities.update'), ['date' => $today, 'vehicle_id' => $a->id, 'company_ids' => []])->assertRedirect();
        $this->assertSame([], VehiclePriority::companyIdsFor($a->id, $today));
        $this->assertSame([$y->id], VehiclePriority::companyIdsFor($b->id, $today), 'other vehicles are untouched');

        // The app's admin screens: same plan over the API.
        $this->app['auth']->forgetGuards();
        $api = $this->withToken($koordinator->createToken('t')->plainTextToken);
        $api->putJson('/api/admin/priorities', ['date' => $today, 'vehicle_id' => $a->id, 'company_ids' => [$x->id, $z->id]])->assertOk();
        $api->getJson("/api/admin/priorities?date={$today}")->assertOk()
            ->assertJsonPath("priorities.{$a->id}", [$x->id, $z->id])
            ->assertJsonPath("priorities.{$b->id}", [$y->id])
            ->assertJsonCount(2, 'vehicles');
        $this->assertStringContainsString('"priorities":{}', $api->getJson('/api/admin/priorities?date=2030-01-01')->getContent(), 'empty plan is a map, not a list');

        // Crew cannot open the planner.
        $this->actingAs($crewA)->get(route('admin.priorities.index'))->assertForbidden();
        $this->actingAs($koordinator)->get(route('admin.priorities.index'))->assertOk();
    }
}
