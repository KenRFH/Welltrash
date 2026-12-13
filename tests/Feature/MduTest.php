<?php

namespace Tests\Feature;

use App\Models\MduBuyer;
use App\Models\MduMaterial;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MduTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::create(['name' => $role, 'email' => "{$role}@welltrash.test", 'password' => Hash::make('x'), 'role' => $role]);
    }

    private function api(User $u): static
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeader('Authorization', 'Bearer ' . $u->createToken('t')->plainTextToken);
    }

    public function test_hris_coordinator_of_mdu_maps_to_mdu_coordinator(): void
    {
        $this->assertSame('mdu_coordinator', User::roleFromHris('coordinator', 'MDU'));
        $this->assertSame('mdu_coordinator', User::roleFromHris('Coordinator', 'Manajemen', 'Koordinator Material Daur Ulang'));
        $this->assertSame('coordinator', User::roleFromHris('coordinator', 'Manajemen', 'Koordinator Lapangan'));
        $this->assertSame('manager', User::roleFromHris('manager', 'MDU')); // only coordinators are narrowed
    }

    public function test_mdu_coordinator_sees_only_mdu(): void
    {
        $mdu = $this->user('mdu_coordinator');

        $this->actingAs($mdu)->get('/admin/attendance')->assertForbidden();
        $this->api($mdu)->getJson('/api/admin/dashboard')->assertForbidden();
        $this->api($mdu)->getJson('/api/operator/pickups')->assertOk(); // app sign-in works (APP_ROLES)
        $this->api($mdu)->postJson('/api/operator/location')->assertForbidden(); // no field writes
        $this->api($mdu)->getJson('/api/mdu/summary')->assertOk()->assertJsonCount(8, 'materials');

        $this->api($this->user('coordinator'))->getJson('/api/mdu/summary')->assertForbidden();
        $this->api($this->user('manager'))->getJson('/api/mdu/summary')->assertOk();
    }

    public function test_sorting_and_selling_moves_stock_and_never_below_zero(): void
    {
        Storage::fake('public');
        $mdu = $this->user('mdu_coordinator');
        $kardus = MduMaterial::where('name', 'Kardus')->first();
        $buyer = MduBuyer::create(['name' => 'CV Alam']);

        $this->api($mdu)->postJson('/api/mdu/movements', ['type' => 'sort', 'mdu_material_id' => $kardus->id, 'kg' => 120.5])
            ->assertCreated()->assertJsonPath('stock_kg', 120.5);

        $sale = ['type' => 'sale', 'mdu_material_id' => $kardus->id, 'mdu_buyer_id' => $buyer->id, 'price_per_kg' => 1500];

        $this->api($mdu)->post('/api/mdu/movements', $sale + ['kg' => 200, 'photo' => UploadedFile::fake()->image('nota.jpg')], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('kg');
        $this->assertEmpty(Storage::disk('public')->allFiles('mdu')); // rejected sale keeps no photo

        $this->api($mdu)->postJson('/api/mdu/movements', $sale)->assertStatus(422)->assertJsonValidationErrors('kg'); // kg required
        $this->api($mdu)->postJson('/api/mdu/movements', ['type' => 'sale', 'mdu_material_id' => $kardus->id, 'kg' => 10])
            ->assertStatus(422)->assertJsonValidationErrors(['mdu_buyer_id', 'price_per_kg']);

        $this->api($mdu)->post('/api/mdu/movements', $sale + ['kg' => 100, 'photo' => UploadedFile::fake()->image('nota.jpg')], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('stock_kg', 20.5);
        $this->assertCount(1, Storage::disk('public')->allFiles('mdu'));

        $this->api($mdu)->getJson('/api/mdu/summary')
            ->assertJsonPath('month.sorted_kg', 120.5)
            ->assertJsonPath('month.sold_kg', 100)
            ->assertJsonPath('month.revenue', 150000);

        $this->api($mdu)->getJson('/api/mdu/movements?type=sale')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.buyer.name', 'CV Alam');
    }

    public function test_only_manager_and_up_can_adjust_stock(): void
    {
        $besi = MduMaterial::where('name', 'Besi')->first();
        $adjust = ['type' => 'adjust', 'mdu_material_id' => $besi->id, 'kg' => 15, 'note' => 'Stok awal'];

        $this->api($this->user('mdu_coordinator'))->postJson('/api/mdu/movements', $adjust)->assertForbidden();
        $this->api($this->user('manager'))->postJson('/api/mdu/movements', $adjust)->assertCreated()->assertJsonPath('stock_kg', 15);
        $this->api($this->user('director'))->postJson('/api/mdu/movements', ['kg' => -20] + $adjust)->assertStatus(422);
    }
}
