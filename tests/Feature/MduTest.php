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

    public function test_mdu_coordinator_cannot_open_any_other_admin_page(): void
    {
        $mdu = $this->user('mdu_coordinator');
        $this->actingAs($mdu)->get('/dashboard')->assertRedirect(route('admin.mdu.index'));

        foreach (\Route::getRoutes() as $r) {
            $name = (string) $r->getName();
            if (! in_array('GET', $r->methods()) || ! str_starts_with($name, 'admin.') || str_contains($r->uri(), '{') || ! in_array('auth', $r->gatherMiddleware())) {
                continue;
            }
            $status = $this->actingAs($mdu)->get('/' . $r->uri())->getStatusCode();
            str_starts_with($name, 'admin.mdu.')
                ? $this->assertSame(200, $status, $name)
                : $this->assertSame(403, $status, $name);
        }
    }

    public function test_web_panel_books_lists_exports_and_deletes(): void
    {
        $mdu = $this->user('mdu_coordinator');
        $manager = $this->user('manager');
        $pet = MduMaterial::where('name', 'PET Bening')->first();

        $this->actingAs($mdu)->post('/admin/mdu/buyers', ['name' => 'CV Dluwang', 'phone' => '0812'])->assertSessionHasNoErrors();
        $this->actingAs($mdu)->post("/admin/mdu/materials/{$pet->id}", ['name' => 'PET Bening', 'price_per_kg' => 4000, 'is_active' => true])->assertSessionHasNoErrors();
        $this->assertSame(4000, $pet->fresh()->price_per_kg);
        $buyer = MduBuyer::firstWhere('name', 'CV Dluwang');

        $this->actingAs($mdu)->post('/admin/mdu/movements', ['type' => 'sort', 'mdu_material_id' => $pet->id, 'kg' => 50])->assertSessionHas('success');
        $this->actingAs($mdu)->post('/admin/mdu/movements', ['type' => 'sale', 'mdu_material_id' => $pet->id, 'kg' => 30, 'mdu_buyer_id' => $buyer->id, 'price_per_kg' => 4000])->assertSessionHasNoErrors();

        $this->actingAs($mdu)->get('/admin/mdu')->assertOk()->assertInertia(fn ($p) => $p
            ->component('Admin/Mdu/Index')
            ->where('totals.revenue', 120000)
            ->where('movements.total', 2)
            ->where('canAdjust', false));
        $this->actingAs($mdu)->get('/admin/mdu?type=sale')->assertInertia(fn ($p) => $p->where('movements.total', 1));

        $csv = $this->actingAs($mdu)->get('/admin/mdu/export')->assertOk()->streamedContent();
        $this->assertStringContainsString('CV Dluwang', $csv);
        $this->assertStringContainsString('120000', $csv);

        // The sort's 50 kg were partly sold: deleting it would leave negative stock.
        [$sale, $sort] = [\App\Models\MduMovement::where('type', 'sale')->first(), \App\Models\MduMovement::where('type', 'sort')->first()];
        $this->actingAs($mdu)->delete("/admin/mdu/movements/{$sale->id}")->assertForbidden();
        $this->actingAs($manager)->delete("/admin/mdu/movements/{$sort->id}")->assertSessionHas('error', 'Stok PET Bening tinggal 20 kg.');
        $this->actingAs($manager)->delete("/admin/mdu/movements/{$sale->id}")->assertSessionHas('success');
        $this->assertSame(50.0, $pet->stock());
    }
}
