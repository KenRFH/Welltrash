<?php

namespace Tests\Feature;

use App\Mail\PickupReportMail;
use App\Models\Company;
use App\Models\LeaveRequest;
use App\Models\Pickup;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PickupRulesTest extends TestCase
{
    use RefreshDatabase;

    private function crew(string $name): User
    {
        return User::create(['name' => $name, 'email' => strtolower($name) . '@welltrash.test', 'password' => Hash::make('x'), 'role' => 'CleanUP']);
    }

    private function pickup(array $attrs = []): Pickup
    {
        $owner = User::create(['name' => 'Mitra', 'email' => uniqid() . '@welltrash.test', 'password' => Hash::make('x'), 'role' => 'company']);
        $co = Company::create(['user_id' => $owner->id, 'company_name' => 'PT A', 'pic_name' => 'x', 'address' => 'x', 'phone' => '1', 'business_category' => 'resto', 'subscription_plan' => 'basic', 'subscription_status' => 'active']);
        return Pickup::create($attrs + ['company_id' => $co->id, 'pickup_date' => Carbon::today(), 'status' => 'scheduled']);
    }

    private function api(User $u)
    {
        $this->app['auth']->forgetGuards();
        return $this->withToken($u->createToken('t')->plainTextToken);
    }

    public function test_crew_must_clock_in_before_working(): void
    {
        $budi = $this->crew('Budi');
        $p = $this->pickup();

        $this->api($budi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'on_the_way'])
            ->assertStatus(422)->assertJsonPath('message', fn ($m) => str_contains($m, 'presensi masuk'));
        $this->actingAs($budi)->put(route('cleanup.updateStatus', $p), ['status' => 'on_the_way'])->assertSessionHas('error');
        $this->assertSame('scheduled', $p->fresh()->status);

        $this->clockIn($budi);
        $this->api($budi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'on_the_way'])->assertOk();
        $this->assertSame($budi->id, $p->fresh()->cleanup_id);
    }

    public function test_job_taken_by_another_crew_cannot_be_taken_over(): void
    {
        [$budi, $andi] = [$this->crew('Budi'), $this->crew('Andi')];
        $this->clockIn($budi);
        $this->clockIn($andi);
        $p = $this->pickup(['status' => 'on_the_way', 'cleanup_id' => $budi->id]);

        $this->api($andi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'failed', 'cancellation_reason' => 'x'])
            ->assertStatus(422)->assertJsonPath('message', 'Penjemputan ini sedang dikerjakan oleh Budi.');
        $this->api($andi)->postJson("/api/operator/pickups/{$p->id}/submit", ['organic_weight' => 3])->assertStatus(422);
        $this->assertSame([$budi->id, 'on_the_way'], [$p->fresh()->cleanup_id, $p->fresh()->status]);
    }

    public function test_crew_can_cancel_on_the_way_and_job_returns_to_queue(): void
    {
        [$budi, $andi] = [$this->crew('Budi'), $this->crew('Andi')];
        $this->clockIn($budi);
        $this->clockIn($andi);
        $p = $this->pickup();

        $this->api($budi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'scheduled'])
            ->assertStatus(422)->assertJsonPath('message', fn ($m) => str_contains($m, 'sedang menuju lokasi'));

        $this->api($budi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'on_the_way'])->assertOk();
        $this->api($andi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'scheduled'])
            ->assertStatus(422)->assertJsonPath('message', 'Penjemputan ini sedang dikerjakan oleh Budi.');

        $this->api($budi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'scheduled'])->assertOk();
        $p->refresh();
        $this->assertSame(['scheduled', null, null], [$p->status, $p->cleanup_id, $p->vehicle_id]);
        $this->assertCount(0, $p->crew);

        $this->api($andi)->putJson("/api/operator/pickups/{$p->id}/status", ['status' => 'on_the_way'])->assertOk();
        $this->assertSame($andi->id, $p->fresh()->cleanup_id);
    }

    public function test_finished_jobs_are_final_and_completion_needs_the_submit_form(): void
    {
        Storage::fake('public');
        $budi = $this->crew('Budi');
        $this->clockIn($budi);
        $open = $this->pickup();

        // "completed" as a bare status (no weights/photo) is no longer accepted.
        $this->api($budi)->putJson("/api/operator/pickups/{$open->id}/status", ['status' => 'completed'])->assertStatus(422);
        $this->assertSame('scheduled', $open->fresh()->status);

        $this->api($budi)->post("/api/operator/pickups/{$open->id}/submit", [
            'organic_weight' => 5, 'evidence_pickup_path' => UploadedFile::fake()->image('bukti.jpg'),
        ], ['Accept' => 'application/json'])->assertOk();
        $this->assertSame('completed', $open->fresh()->status);

        foreach ([$open, $this->pickup(['status' => 'failed', 'cleanup_id' => $budi->id])] as $done) {
            $this->api($budi)->putJson("/api/operator/pickups/{$done->id}/status", ['status' => 'on_the_way'])
                ->assertStatus(422)->assertJsonPath('message', fn ($m) => str_contains($m, 'tidak dapat diubah lagi'));
        }
        $this->assertEquals(5, $open->fresh()->organic_weight, 'a completed job keeps its weights');
    }

    public function test_rejected_leave_can_be_resubmitted_but_pending_or_approved_cannot(): void
    {
        $budi = $this->crew('Budi');
        $date = Carbon::tomorrow()->toDateString();
        $admin = User::create(['name' => 'Dir', 'email' => 'dir@welltrash.test', 'password' => Hash::make('x'), 'role' => 'director']);
        LeaveRequest::create(['user_id' => $budi->id, 'date' => $date, 'type' => 'sakit', 'reason' => 'Demam', 'status' => 'pending'])
            ->review($admin, ['status' => 'rejected', 'admin_note' => 'Lampirkan surat dokter']);

        $this->api($budi)->postJson('/api/operator/leave-request', ['date' => $date, 'type' => 'sakit', 'reason' => 'Demam, ada surat dokter'])->assertCreated();
        $this->api($budi)->postJson('/api/operator/leave-request', ['date' => $date, 'type' => 'izin', 'reason' => 'lagi'])->assertStatus(422);

        // Same row reopened (unique user+date), back in the queue with the old decision cleared.
        $leave = LeaveRequest::sole();
        $this->assertSame(['pending', 'Demam, ada surat dokter', null, null, null], [$leave->status, $leave->reason, $leave->admin_note, $leave->reviewed_by, $leave->reviewed_at]);

        $this->actingAs($budi)->post(route('cleanup.leave.store'), ['date' => Carbon::today()->addDays(2)->toDateString(), 'type' => 'izin', 'reason' => 'x']);
        $this->assertSame(2, LeaveRequest::count());
    }

    public function test_submitting_pickup_with_remaining_trash_creates_backup_for_second_crew(): void
    {
        Storage::fake('public');
        [$budi, $andi] = [$this->crew('Budi'), $this->crew('Andi')];
        $this->clockIn($budi);
        $this->clockIn($andi);
        $p = $this->pickup();

        $res = $this->api($budi)->post("/api/operator/pickups/{$p->id}/submit", [
            'organic_weight'       => 12,
            'has_remaining_trash'  => true,
            'remaining_trash_note' => 'Sisa 5 trashbag residu',
            'evidence_pickup_path' => UploadedFile::fake()->image('bukti1.jpg'),
        ], ['Accept' => 'application/json']);

        $res->assertOk()->assertJsonPath('backup_pickup.parent_pickup_id', $p->id);
        $p->refresh();
        $this->assertTrue($p->has_remaining_trash);
        $this->assertSame('Sisa 5 trashbag residu', $p->remaining_trash_note);

        $backup = Pickup::where('parent_pickup_id', $p->id)->sole();
        $this->assertSame('scheduled', $backup->status);
        $this->assertNull($backup->cleanup_id);
        $this->assertSame('Sisa 5 trashbag residu', $backup->remaining_trash_note);
        $this->assertSame(Carbon::parse($p->pickup_date)->toDateString(), Carbon::parse($backup->pickup_date)->toDateString());

        // Idempotent: calling createBackup again while an open backup exists reuses the same row.
        $this->assertSame($backup->id, $p->createBackup('duplikat')->id);
        $this->assertSame(1, Pickup::where('parent_pickup_id', $p->id)->count());

        // Crew Andi was notified, Budi (submitter) was not.
        $this->assertSame(1, $andi->notifications()->count());
        $this->assertSame(0, $budi->notifications()->count());

        // Second crew picks up and completes the backup task.
        $this->api($andi)->putJson("/api/operator/pickups/{$backup->id}/status", ['status' => 'on_the_way'])->assertOk();
        $this->api($andi)->post("/api/operator/pickups/{$backup->id}/submit", [
            'residue_weight'       => 8,
            'trash_bag_count'      => 5,
            'evidence_pickup_path' => UploadedFile::fake()->image('bukti2.jpg'),
        ], ['Accept' => 'application/json'])->assertOk();

        $backup->refresh();
        $this->assertSame('completed', $backup->status);
        $this->assertSame($andi->id, $backup->cleanup_id);
        $this->assertEquals(8, $backup->residue_weight);
    }

    public function test_admin_can_create_backup_and_schedule_change_preserves_backup(): void
    {
        Storage::fake('public');
        $budi = $this->crew('Budi');
        $andi = $this->crew('Andi');
        $admin = User::create(['name' => 'Mgr', 'email' => 'mgr@welltrash.test', 'password' => Hash::make('x'), 'role' => 'manager']);
        $this->clockIn($budi);

        $p = $this->pickup(['status' => 'completed', 'cleanup_id' => $budi->id, 'organic_weight' => 10]);

        // Admin cannot create backup for a non-completed pickup.
        $scheduled = Pickup::create(['company_id' => $p->company_id, 'pickup_date' => Carbon::tomorrow(), 'status' => 'scheduled']);
        $this->actingAs($admin)->post(route('admin.pickups.backup', $scheduled))->assertSessionHas('error');

        // Admin creates backup on completed pickup with assigned operator.
        $this->actingAs($admin)->post(route('admin.pickups.backup', $p), [
            'cleanup_id'           => $andi->id,
            'remaining_trash_note' => 'Truk penuh, ambil sisa',
        ])->assertSessionHas('success');

        $backup = Pickup::where('parent_pickup_id', $p->id)->sole();
        $this->assertSame($andi->id, $backup->cleanup_id);
        $this->assertSame('scheduled', $backup->status);

        // Duplicate open backup is rejected cleanly.
        $this->actingAs($admin)->post(route('admin.pickups.backup', $p))->assertSessionHas('error');

        // Partner updating schedule keeps the active backup task intact.
        $owner = $p->company->user;
        $p->company->update(['subscription_plan' => 'Reguler', 'pickup_schedule' => ['Senin', 'Rabu']]);
        $this->actingAs($owner)->post(route('company.schedule.update'), ['pickup_schedule' => ['Selasa', 'Kamis']])->assertSessionHas('success');
        $this->assertNotNull($backup->fresh());
    }

    public function test_same_crew_can_complete_backup_and_new_report_includes_combined_total_with_previous(): void
    {
        Storage::fake('public');
        Mail::fake();

        $budi = $this->crew('Budi');
        $this->clockIn($budi);
        $first = $this->pickup();

        // First trip leaves remaining trash.
        $this->api($budi)->post("/api/operator/pickups/{$first->id}/submit", [
            'organic_weight'       => 12,
            'trash_bag_count'      => 3,
            'has_remaining_trash'  => true,
            'remaining_trash_note' => 'Sisa 5 trashbag residu',
            'evidence_pickup_path' => UploadedFile::fake()->image('trip1.jpg'),
        ], ['Accept' => 'application/json'])->assertOk();

        $backup = Pickup::where('parent_pickup_id', $first->id)->sole();

        // Same crew (Budi) can pick up and complete the backup task too.
        $this->api($budi)->putJson("/api/operator/pickups/{$backup->id}/status", ['status' => 'on_the_way'])->assertOk();
        $this->api($budi)->post("/api/operator/pickups/{$backup->id}/submit", [
            'residue_weight'       => 8,
            'trash_bag_count'      => 5,
            'evidence_pickup_path' => UploadedFile::fake()->image('trip2.jpg'),
        ], ['Accept' => 'application/json'])->assertOk();

        $backup->refresh();
        $mail = new PickupReportMail($backup);
        $this->assertSame(2, $mail->combinedTotals['trip_count']);
        $this->assertEquals(12.0, $mail->combinedTotals['organic']);
        $this->assertEquals(8.0, $mail->combinedTotals['residue']);
        $this->assertEquals(20.0, $mail->combinedTotals['total_kg']);
        $this->assertSame(8, $mail->combinedTotals['trash_bags']);

        $mail->assertSeeInHtml('20,00 kg');
        $mail->assertSeeInHtml('8 trashbag');

        $pdfHtml = view('pdf.laporan-pickup', [
            'pickup'          => $backup->load(['company', 'cleanup', 'vehicle']),
            'dateLabel'       => Carbon::parse($backup->pickup_date)->locale('id')->translatedFormat('d F Y'),
            'photo'           => null,
            'previousPickups' => $mail->previousPickups,
            'combinedTotals'  => $mail->combinedTotals,
        ])->render();

        $this->assertStringContainsString('Rincian Penjemputan Sebelumnya', $pdfHtml);
        $this->assertStringContainsString('Total Gabungan (2 Penjemputan)', $pdfHtml);
        $this->assertStringContainsString('20,00 kg', $pdfHtml);
        $this->assertStringContainsString('8 kantong', $pdfHtml);
    }
}
