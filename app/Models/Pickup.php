<?php

namespace App\Models;

use App\Services\FcmService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class Pickup extends Model
{
    protected $fillable = [
        'company_id',
        'pickup_point_id',
        'parent_pickup_id',
        'cleanup_id',
        'vehicle_id',
        'pickup_date',
        'status',
        'cancellation_reason',
        'has_remaining_trash',
        'remaining_trash_note',
        'organic_weight',
        'anorganic_weight',
        'residue_weight',
        'trash_bag_count',
        'evidence_pickup_path',
    ];

    protected $casts = [
        'trash_bag_count'     => 'integer',
        'has_remaining_trash' => 'boolean',
        'report_emailed_at'   => 'datetime',
        'organic_weight'      => 'float',
        'anorganic_weight'    => 'float',
        'residue_weight'      => 'float',
    ];

    /**
     * Every completion path (operator app, offline sync, web portal) ends here: on the switch to "completed",
     * email the partner's account the PDF report. Sent after the response so the operator never waits on SMTP;
     * a failed send is logged and never undoes the completion.
     */
    protected static function booted(): void
    {
        // The uploader is always crew, whichever path set them (app, web, admin manual entry).
        static::saved(function (Pickup $pickup) {
            if ($pickup->cleanup_id && ($pickup->wasRecentlyCreated || $pickup->wasChanged('cleanup_id'))) {
                $pickup->crew()->syncWithoutDetaching([$pickup->cleanup_id]);
            }
        });

        static::updated(function (Pickup $pickup) {
            if (! $pickup->wasChanged('status') || $pickup->status !== 'completed') {
                return;
            }
            $id = $pickup->id;
            dispatch(fn () => Pickup::find($id)?->sendReport())->afterResponse();
        });
    }

    /**
     * Email the PDF report to the partner's account and record the outcome on the pickup (admin sees it and can
     * resend). Returns the error message, or null when sent.
     */
    public function sendReport(): ?string
    {
        $this->loadMissing('company.user');
        $email = $this->company?->user?->email;
        $error = null;
        if (! $email) {
            $error = 'Akun mitra tidak memiliki email.';
        } else {
            try {
                \Illuminate\Support\Facades\Mail::to($email)->send(new \App\Mail\PickupReportMail($this));
            } catch (\Throwable $e) {
                $error = mb_substr($e->getMessage(), 0, 500);
                \Illuminate\Support\Facades\Log::warning("Email laporan pickup #{$this->id} ke {$email} gagal: {$error}");
            }
        }
        // Query update: no model events, so this never re-triggers the completion email.
        static::whereKey($this->id)->update($error
            ? ['report_email_error' => $error]
            : ['report_emailed_at' => now(), 'report_email_error' => null]);

        return $error;
    }

    /**
     * Why $user may not work on this pickup now (null = allowed); same rules for the app API and the web portal.
     * Finished jobs are final, a job taken by another crew stays theirs, and work needs a clock-in that day.
     */
    public function refusalFor(User $user): ?string
    {
        if (in_array($this->status, ['completed', 'failed'], true)) {
            return 'Penjemputan ini sudah ' . ($this->status === 'completed' ? 'diselesaikan' : 'dibatalkan') . ' dan tidak dapat diubah lagi.';
        }
        // Crew on the same vehicle share the job: anyone of them may continue what a teammate started.
        if ($this->cleanup_id && $this->cleanup_id !== $user->id && ! ($this->vehicle_id && $this->vehicle_id === $user->vehicle_id)) {
            return 'Penjemputan ini sedang dikerjakan oleh ' . ($this->cleanup?->name ?? 'kru lain') . '.';
        }
        $clockedIn = Attendance::where('user_id', $user->id)
            ->whereDate('date', Carbon::parse($this->pickup_date)->toDateString())
            ->whereNotNull('clock_in_at')->exists();

        return $clockedIn ? null : 'Lakukan presensi masuk terlebih dahulu sebelum menjalankan tugas penjemputan.';
    }

    /**
     * Mark this pickup completed and, when remaining trash is reported, idempotently spawn a same-day backup pickup.
     */
    public function completeWithPayload(array $attributes, bool $hasRemainingTrash = false, ?string $remainingNote = null): ?self
    {
        $cleanNote = $remainingNote !== null && trim($remainingNote) !== '' ? trim($remainingNote) : null;

        $backup = DB::transaction(function () use ($attributes, $hasRemainingTrash, $cleanNote) {
            $this->update($attributes + [
                'status'               => 'completed',
                'has_remaining_trash'  => $hasRemainingTrash,
                'remaining_trash_note' => $cleanNote ?? $this->remaining_trash_note,
            ]);

            if (! $hasRemainingTrash) {
                return null;
            }

            return $this->createBackupRecord($cleanNote);
        });

        if ($backup && $backup->wasRecentlyCreated) {
            $this->notifyBackupCreated($backup);
        }

        return $backup;
    }

    /**
     * Spawn a same-day backup pickup for remaining trash (idempotent if an open backup already exists).
     */
    public function createBackup(?string $note = null, ?int $cleanupId = null): self
    {
        $cleanNote = $note !== null && trim($note) !== '' ? trim($note) : null;

        $backup = DB::transaction(fn () => $this->createBackupRecord($cleanNote, $cleanupId));

        if ($backup->wasRecentlyCreated) {
            $this->notifyBackupCreated($backup);
        }

        return $backup;
    }

    private function createBackupRecord(?string $cleanNote = null, ?int $cleanupId = null): self
    {
        $existing = $this->backupPickups()
            ->whereIn('status', ['scheduled', 'on_the_way'])
            ->first();

        if ($existing) {
            return $existing;
        }

        if (! $this->has_remaining_trash || ($cleanNote !== null && $cleanNote !== $this->remaining_trash_note)) {
            $this->update([
                'has_remaining_trash'  => true,
                'remaining_trash_note' => $cleanNote ?? $this->remaining_trash_note,
            ]);
        }

        return self::create([
            'company_id'           => $this->company_id,
            'pickup_point_id'      => $this->pickup_point_id,
            'parent_pickup_id'     => $this->id,
            'cleanup_id'           => $cleanupId,
            'pickup_date'          => Carbon::parse($this->pickup_date)->toDateString(),
            'status'               => 'scheduled',
            'remaining_trash_note' => $cleanNote ?? $this->remaining_trash_note,
        ]);
    }

    private function notifyBackupCreated(self $backup): void
    {
        $this->loadMissing('company');
        $companyName = $this->company?->company_name ?? 'Mitra';
        $title = "Backup Pickup: {$companyName}";
        $body = $backup->remaining_trash_note
            ? "Masih ada sisa sampah: {$backup->remaining_trash_note}"
            : 'Masih ada sisa sampah di lokasi. Tugas backup telah dibuat.';
        $data = [
            'type'             => 'pickup_backup',
            'pickup_id'        => (string) $backup->id,
            'parent_pickup_id' => (string) $this->id,
        ];

        $recipientIds = User::where(fn ($q) => $q->where('is_active', true)->orWhereNull('is_active'))
            ->where(function ($q) use ($backup) {
                $q->whereIn('role', User::OPS_ROLES);
                if ($backup->cleanup_id) {
                    $q->orWhere('id', $backup->cleanup_id);
                } else {
                    $q->orWhereIn('role', ['CleanUP', 'staff']);
                }
            })
            ->when(! $backup->cleanup_id && $this->cleanup_id, fn ($q) => $q->whereKeyNot($this->cleanup_id))
            ->pluck('id')
            ->all();

        app(FcmService::class)->toUsers($recipientIds, $title, $body, $data);
    }

    /**
     * Ancestor completed pickups in this backup chain, ordered chronologically (oldest first).
     */
    public function previousCompletedPickups(): Collection
    {
        $ancestors = collect();
        $seen = [$this->id => true];
        $cursor = $this->parentPickup()->with(['cleanup:id,name', 'vehicle:id,name,license_plate'])->first();

        while ($cursor && ! isset($seen[$cursor->id])) {
            $seen[$cursor->id] = true;
            if ($cursor->status === 'completed') {
                $ancestors->prepend($cursor);
            }
            $cursor = $cursor->parentPickup()->with(['cleanup:id,name', 'vehicle:id,name,license_plate'])->first();
        }

        return $ancestors;
    }

    /**
     * Combined totals across completed previous pickups in the chain plus this pickup.
     */
    public function combinedTotalsWithPrevious(?Collection $previous = null): array
    {
        $chain = ($previous ?? $this->previousCompletedPickups())->push($this);
        $org = round((float) $chain->sum('organic_weight'), 2);
        $anorg = round((float) $chain->sum('anorganic_weight'), 2);
        $res = round((float) $chain->sum('residue_weight'), 2);

        return [
            'organic'    => $org,
            'anorganic'  => $anorg,
            'residue'    => $res,
            'total_kg'   => round($org + $anorg + $res, 2),
            'trash_bags' => (int) $chain->sum('trash_bag_count'),
            'trip_count' => $chain->count(),
        ];
    }

    public function parentPickup()
    {
        return $this->belongsTo(self::class, 'parent_pickup_id');
    }

    public function backupPickups()
    {
        return $this->hasMany(self::class, 'parent_pickup_id');
    }

    public function company()
    {
        return $this->belongsTo(Company::class);
    }

    public function pickupPoint()
    {
        return $this->belongsTo(PickupPoint::class);
    }

    /**
     * Where the crew goes: the pickup point when it has one (its coordinates only when both are set), else the partner.
     * Needs company and pickupPoint loaded.
     */
    public function destination(): array
    {
        $c = $this->company;
        $pt = $this->pickupPoint;
        $ptHasCoords = $pt && $pt->latitude !== null && $pt->longitude !== null;

        return [
            'name'    => trim(($c?->company_name ?? '') . ($pt ? ' — ' . $pt->name : '')),
            'address' => $pt?->address ?: $c?->address,
            'lat'     => $ptHasCoords ? $pt->latitude : $c?->latitude,
            'lng'     => $ptHasCoords ? $pt->longitude : $c?->longitude,
        ];
    }

    public function cleanup()
    {
        return $this->belongsTo(User::class, 'cleanup_id');
    }

    /** Everyone on the vehicle when the pickup was handled; cleanup_id is only the one who uploaded. */
    public function crew()
    {
        return $this->belongsToMany(User::class, 'pickup_crew');
    }

    /**
     * Add everyone on shift in the pickup's vehicle to its crew. Called on OTW, failed and completion and
     * only ever adds, so a crew seen at OTW stays even if the upload syncs after they clocked out.
     */
    public function recordCrew(): void
    {
        if ($this->vehicle_id) {
            // Only those on shift: someone who picked the vehicle before clocking in is not on this trip.
            $inVehicle = User::where('vehicle_id', $this->vehicle_id)->pluck('id')->all();
            $this->crew()->syncWithoutDetaching(Attendance::onShiftUserIds($inVehicle));
        }
    }

    public function vehicle()
    {
        return $this->belongsTo(Vehicle::class);
    }

    
}
