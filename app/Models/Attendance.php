<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Attendance extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'date',
        'clock_in_at',
        'clock_in_photo',
        'clock_in_lat',
        'clock_in_lng',
        'clock_out_at',
        'clock_out_photo',
        'clock_out_lat',
        'clock_out_lng',
        'work_hours',
        'status',
        'overtime_clock_in_at',
        'overtime_clock_in_photo',
        'overtime_clock_in_lat',
        'overtime_clock_in_lng',
        'overtime_clock_out_at',
        'overtime_clock_out_photo',
        'overtime_clock_out_lat',
        'overtime_clock_out_lng',
        'overtime_hours',
        'overtime_approved',
    ];

    protected $casts = [
        'date'                  => 'date',
        'clock_in_at'           => 'datetime',
        'clock_out_at'          => 'datetime',
        'work_hours'            => 'decimal:2',
        'overtime_clock_in_at'  => 'datetime',
        'overtime_clock_out_at' => 'datetime',
        'overtime_hours'        => 'decimal:2',
        'overtime_approved'     => 'boolean',
    ];

    /** Max shift length that may run past midnight; an older unfinished row is a forgotten clock-out, not a shift. */
    public const OPEN_SHIFT_HOURS = 20;

    /**
     * The user's current shift row: today's, or an unfinished one (regular or overtime) started within
     * OPEN_SHIFT_HOURS. Night crews clock in ~16:00 and out after midnight, so "today" alone is not the shift.
     */
    public static function currentFor(int $userId): ?self
    {
        return static::where('user_id', $userId)
            ->where(fn ($q) => $q->whereDate('date', now()->toDateString())
                ->orWhere(fn ($q) => $q->where('clock_in_at', '>=', now()->subHours(self::OPEN_SHIFT_HOURS))
                    ->where(fn ($q) => $q->whereNull('clock_out_at')
                        ->orWhere(fn ($q) => $q->whereNotNull('overtime_clock_in_at')->whereNull('overtime_clock_out_at')))))
            ->latest('clock_in_at')
            ->first();
    }

    /**
     * Of $userIds, those working right now: clocked in within OPEN_SHIFT_HOURS and not yet clocked out
     * (or still in overtime). Picking a vehicle before the shift does not make someone crew.
     *
     * @return int[]
     */
    public static function onShiftUserIds(array $userIds): array
    {
        if (!$userIds) {
            return [];
        }
        return static::whereIn('user_id', $userIds)
            ->where('clock_in_at', '>=', now()->subHours(self::OPEN_SHIFT_HOURS))
            ->where(fn ($q) => $q->whereNull('clock_out_at')
                ->orWhere(fn ($q) => $q->whereNotNull('overtime_clock_in_at')->whereNull('overtime_clock_out_at')))
            ->distinct()
            ->pluck('user_id')
            ->all();
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
