<?php

namespace App\Models;

use App\Models\Concerns\HasReviewer;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class LeaveRequest extends Model
{
    use HasFactory, HasReviewer;

    /** Jenis izin the crew picks in the app; sakit is its own type, not one of these. */
    public const IZIN_CATEGORIES = [
        'keluarga'  => 'Keperluan Keluarga',
        'duka'      => 'Duka / Keluarga Meninggal',
        'pribadi'   => 'Urusan Pribadi / Administrasi',
        'terlambat' => 'Terlambat / Pulang Awal',
        'lainnya'   => 'Lainnya',
    ];

    protected $appends = ['label'];

    protected $fillable = [
        'user_id',
        'date',
        'type',
        'category',
        'reason',
        'status',
        'admin_note',
        'proof_image',
    ];

    protected $casts = [
        'date' => 'date',
    ];

    /**
     * New request, or reopen this person's rejected one for the same date (one row per user+date is enforced
     * by a unique index). Reopening clears the previous decision so it is reviewed again.
     */
    public static function submit(int $userId, string $date, array $attributes): self
    {
        $leave = static::where('user_id', $userId)->whereDate('date', $date)->where('status', 'rejected')->first();
        $fields = $attributes + ['status' => 'pending', 'admin_note' => null, 'reviewed_by' => null, 'reviewed_at' => null];

        if ($leave) {
            $leave->update($fields);
            return $leave;
        }

        return static::create($fields + ['user_id' => $userId, 'date' => $date]);
    }

    /** "Sakit", "Izin Duka / Keluarga Meninggal", or plain "Izin" for requests made before categories existed. */
    public function getLabelAttribute(): string
    {
        if ($this->type === 'sakit') {
            return 'Sakit';
        }
        $category = self::IZIN_CATEGORIES[$this->category] ?? null;
        return $category ? "Izin {$category}" : 'Izin';
    }

    /** Validation for a new request: category is optional so APKs before v1.5.22 can still send izin. */
    public static function rules(): array
    {
        return [
            'date'        => 'required|date',
            'type'        => 'required|in:izin,sakit',
            'category'    => 'nullable|in:' . implode(',', array_keys(self::IZIN_CATEGORIES)),
            'reason'      => 'required|string|max:1000',
            'proof_image' => 'nullable|image|max:5120',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
