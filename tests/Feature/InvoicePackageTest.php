<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Invoice;
use App\Models\Pickup;
use App\Models\User;
use App\Support\Terbilang;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class InvoicePackageTest extends TestCase
{
    use RefreshDatabase;

    public function test_terbilang(): void
    {
        $this->assertSame('enam juta', Terbilang::make(6_000_000));
        $this->assertSame('tiga puluh satu', Terbilang::make(31));
        $this->assertSame('dua ribu dua puluh enam', Terbilang::make(2026));
        $this->assertSame('seratus sebelas ribu seratus sebelas', Terbilang::make(111_111));
        $this->assertSame('satu juta lima ratus ribu', Terbilang::make(1_500_000));
    }

    public function test_invoice_number_continues_pr_running_number(): void
    {
        $c = $this->company();
        $this->assertSame('1', Invoice::generateInvoiceNumber());
        Invoice::create(['company_id' => $c->id, 'invoice_number' => 'INV/2026/11/007', 'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 1, 'status' => 'unpaid']);
        Invoice::create(['company_id' => $c->id, 'invoice_number' => '201', 'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 1, 'status' => 'unpaid']);
        $this->assertSame('202', Invoice::generateInvoiceNumber());
    }

    public function test_pr_creates_full_invoice_package(): void
    {
        Storage::fake('public');
        $img = imagecreatetruecolor(800, 1200);
        ob_start(); imagejpeg($img); Storage::disk('public')->put('pickups/evidence/a.jpg', ob_get_clean());

        $pr = User::factory()->create(['role' => 'web_admin']);
        $c = $this->company();
        Pickup::create(['company_id' => $c->id, 'pickup_date' => '2026-11-01', 'status' => 'completed', 'organic_weight' => 300, 'residue_weight' => 155, 'evidence_pickup_path' => 'pickups/evidence/a.jpg']);
        Pickup::create(['company_id' => $c->id, 'pickup_date' => '2026-11-02', 'status' => 'completed', 'organic_weight' => 440]);

        $this->actingAs($pr)->post(route('admin.invoices.store'), [
            'company_id' => $c->id, 'invoice_number' => '202',
            'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 6000000,
            'legal_name' => 'PT. Wahana Citra Gemilang', 'representative_name' => 'Arie Daruansya', 'representative_title' => 'Operational Manager',
            'waste' => ['organic' => ['total' => 740, 'recycled' => 740], 'residue' => ['total' => 155, 'recycled' => ''], 'plastic' => ['total' => '', 'recycled' => '']],
        ])->assertRedirect(route('admin.invoices.index'))->assertSessionHasNoErrors();

        $invoice = Invoice::firstOrFail();
        $this->assertSame('202', $invoice->invoice_number);
        $this->assertEquals(['organic' => ['total' => 740, 'recycled' => 740], 'residue' => ['total' => 155, 'recycled' => 0]], $invoice->waste_categories);
        $this->assertSame('Arie Daruansya', $c->fresh()->representative_name);
        Storage::disk('public')->assertExists($invoice->pdf_path);
        $this->assertMatchesRegularExpression('#^invoices/202-[A-Za-z0-9]{20}\.pdf$#', $invoice->pdf_path);
        $this->assertStringStartsWith('%PDF', Storage::disk('public')->get($invoice->pdf_path));

        // Same number twice, or recycled above total, is refused.
        $this->actingAs($pr)->post(route('admin.invoices.store'), [
            'company_id' => $c->id, 'invoice_number' => '202', 'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 1,
        ])->assertSessionHasErrors('invoice_number');
        $this->actingAs($pr)->post(route('admin.invoices.store'), [
            'company_id' => $c->id, 'invoice_number' => '203', 'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 1,
            'waste' => ['plastic' => ['total' => 5, 'recycled' => 9]],
        ])->assertSessionHasErrors('waste.plastic.recycled');
        $this->assertSame(1, Invoice::count());
    }

    public function test_saved_invoice_carries_the_director_signature_and_a_preview_does_not(): void
    {
        Storage::fake('local');
        $c = $this->company();
        $data = ['company_id' => $c->id, 'invoice_number' => '202', 'period_start' => '2026-11-01', 'period_end' => '2026-11-30', 'due_date' => '2026-12-14', 'amount' => 1, 'status' => 'unpaid'];
        $signature = 'data:image/png;base64,' . base64_encode('ttd');
        $count = fn (Invoice $invoice) => substr_count(view('pdf.invoice-lengkap', [
            'invoice' => $invoice, 'company' => $c, 'pickups' => collect(), 'photos' => collect(), 'co' => config('company'),
        ])->render(), $signature);

        $saved = Invoice::create($data);
        $this->assertSame(0, $count($saved)); // no file installed: blank space, no error

        Storage::disk('local')->put('director-signature.png', 'ttd');
        $this->assertSame(4, $count($saved)); // invoice, BAPP, berita acara berat, logbook
        $this->assertSame(0, $count(new Invoice($data)));
    }

    public function test_pr_can_fetch_pickup_summary_and_preview_pdf_without_saving(): void
    {
        Storage::fake('public');
        $img = imagecreatetruecolor(640, 480);
        ob_start(); imagejpeg($img); Storage::disk('public')->put('pickups/evidence/sample.jpg', ob_get_clean());

        $pr = User::factory()->create(['role' => 'web_admin']);
        $coord = User::factory()->create(['role' => 'coordinator']);
        $c = $this->company();

        Pickup::create([
            'company_id' => $c->id,
            'pickup_date' => '2026-11-05',
            'status' => 'completed',
            'organic_weight' => 120.5,
            'anorganic_weight' => 45.0,
            'residue_weight' => 30.0,
            'trash_bag_count' => 8,
            'evidence_pickup_path' => 'pickups/evidence/sample.jpg',
        ]);
        Pickup::create([
            'company_id' => $c->id,
            'pickup_date' => '2026-11-06',
            'status' => 'scheduled',
            'organic_weight' => 99,
        ]);

        // Coordinator is blocked from invoice endpoints
        $this->actingAs($coord)->getJson(route('admin.invoices.pickupSummary', [
            'company_id' => $c->id, 'period_start' => '2026-11-01', 'period_end' => '2026-11-30',
        ]))->assertForbidden();

        // PR gets accurate aggregated pickup weights and photo count
        $this->actingAs($pr)->getJson(route('admin.invoices.pickupSummary', [
            'company_id' => $c->id, 'period_start' => '2026-11-01', 'period_end' => '2026-11-30',
        ]))
            ->assertOk()
            ->assertJsonPath('pickup_count', 1)
            ->assertJsonPath('photo_count', 1)
            ->assertJsonPath('totals.organic', 120.5)
            ->assertJsonPath('totals.anorganic', 45)
            ->assertJsonPath('totals.residue', 30)
            ->assertJsonPath('totals.total', 195.5);

        // Preview generates PDF stream without creating an Invoice record
        $res = $this->actingAs($pr)->post(route('admin.invoices.preview'), [
            'company_id' => $c->id,
            'invoice_number' => '204',
            'period_start' => '2026-11-01',
            'period_end' => '2026-11-30',
            'due_date' => '2026-12-14',
            'amount' => 5200000,
            'legal_name' => 'PT. Wahana Citra Gemilang',
        ]);

        $res->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $res->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF', $res->getContent());
        $this->assertSame(0, Invoice::count());
    }

    private function company(): Company
    {
        return Company::create([
            'user_id' => User::factory()->create(['role' => 'company'])->id,
            'company_name' => 'Lippo Plaza Jember', 'pic_name' => 'X', 'phone' => '08', 'address' => 'Jl. Gajah Mada No.175', 'subscription_plan' => 'Reguler', 'subscription_status' => 'active',
        ]);
    }
}
