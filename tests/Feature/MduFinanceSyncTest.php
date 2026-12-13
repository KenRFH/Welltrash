<?php

namespace Tests\Feature;

use App\Models\MduBuyer;
use App\Models\MduMaterial;
use App\Models\MduMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MduFinanceSyncTest extends TestCase
{
    use RefreshDatabase;

    private User $mdu;
    private User $manager;
    private MduMaterial $kardus;
    private MduBuyer $buyer;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.finance.url' => 'https://finance.test', 'services.finance.api_key' => 'secret']);
        $mk = fn ($role) => User::create(['name' => $role, 'email' => "{$role}@welltrash.test", 'password' => Hash::make('x'), 'role' => $role]);
        $this->mdu = $mk('mdu_coordinator');
        $this->manager = $mk('manager');
        $this->kardus = MduMaterial::where('name', 'Kardus')->first();
        $this->buyer = MduBuyer::create(['name' => 'CV Alam']);
        MduMovement::record(['type' => 'sort', 'mdu_material_id' => $this->kardus->id, 'kg' => 200, 'date' => now()->toDateString()]);
    }

    private function sell(float $kg = 100): MduMovement
    {
        $this->actingAs($this->mdu)->post('/admin/mdu/movements', [
            'type' => 'sale', 'mdu_material_id' => $this->kardus->id, 'kg' => $kg, 'mdu_buyer_id' => $this->buyer->id, 'price_per_kg' => 1500,
        ])->assertSessionHasNoErrors();

        return MduMovement::where('type', 'sale')->latest('id')->first();
    }

    public function test_a_sale_is_pushed_to_finance_with_the_key(): void
    {
        Http::fake(['finance.test/*' => Http::response(['id' => 1], 201)]);

        $sale = $this->sell(100.5);

        Http::assertSent(fn (Request $r) => $r->method() === 'PUT'
            && $r->url() === 'https://finance.test/api/mdu-sales'
            && $r->header('X-API-KEY') === ['secret']
            && $r['ref'] === $sale->id && $r['kg'] == 100.5 && $r['price_per_kg'] === 1500
            && $r['material'] === 'Kardus' && $r['buyer'] === 'CV Alam');
        $this->assertNotNull($sale->fresh()->finance_synced_at);
        Http::assertSentCount(1); // the sort is never sent
    }

    public function test_closed_period_is_held_and_retried_by_the_command(): void
    {
        Http::fakeSequence('finance.test/*')
            ->push(['message' => 'Periode Finance 2026-12 sudah dikunci.', 'code' => 'period_closed'], 409)
            ->push(['id' => 1], 201);

        $sale = $this->sell();
        $this->assertNull($sale->fresh()->finance_synced_at);
        $this->assertSame('Periode Finance 2026-12 sudah dikunci.', $sale->fresh()->finance_error);

        $this->artisan('mdu:sync-finance')->expectsOutput('Terkirim 1, gagal 0.')->assertSuccessful();
        $this->assertNotNull($sale->fresh()->finance_synced_at);
        $this->assertNull($sale->fresh()->finance_error);
    }

    public function test_unreachable_finance_never_blocks_the_sale(): void
    {
        Http::fake(fn () => throw new \Illuminate\Http\Client\ConnectionException('timeout'));

        $sale = $this->sell();
        $this->assertSame(100.0, $this->kardus->stock()); // booked here regardless
        $this->assertSame('Finance tidak terjangkau, coba lagi nanti.', $sale->fresh()->finance_error);
    }

    public function test_deleting_a_sale_takes_it_out_of_finance_or_is_refused(): void
    {
        $deletes = Http::sequence()
            ->push(['message' => 'Periode Finance 2026-12 sudah dikunci.'], 409)
            ->push(['deleted' => true]);
        Http::fake(fn (Request $r) => $r->method() === 'DELETE' ? $deletes($r) : Http::response(['id' => 1], 201));
        $sale = $this->sell();

        $this->actingAs($this->manager)->delete("/admin/mdu/movements/{$sale->id}")
            ->assertSessionHas('error', 'Tidak bisa dihapus: Periode Finance 2026-12 sudah dikunci.');
        $this->assertNotNull($sale->fresh());

        $this->actingAs($this->manager)->delete("/admin/mdu/movements/{$sale->id}")->assertSessionHas('success');
        $this->assertNull($sale->fresh());
        Http::assertSent(fn (Request $r) => $r->method() === 'DELETE' && $r->url() === "https://finance.test/api/mdu-sales/{$sale->id}");
    }

    public function test_without_config_nothing_is_sent(): void
    {
        config(['services.finance.url' => '', 'services.finance.api_key' => '']);
        Http::fake();

        $sale = $this->sell();
        $this->actingAs($this->manager)->delete("/admin/mdu/movements/{$sale->id}")->assertSessionHas('success');
        $this->artisan('mdu:sync-finance')->assertSuccessful();
        Http::assertNothingSent();
    }
}
