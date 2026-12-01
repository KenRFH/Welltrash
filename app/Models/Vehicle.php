<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Vehicle extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'license_plate',
        'type',
        'capacity',
        'quota',
        'status',
        'notes',
    ];

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function drivers()
    {
        return $this->hasMany(User::class, 'vehicle_id');
    }

    /**
     * Active vehicles for the crew's picker, with how many seats of the quota are taken.
     * is_occupied means full for $userId (they are not already in it).
     */
    public static function selectionList(?int $userId)
    {
        return static::where('status', 'active')
            ->with(['drivers' => fn ($q) => $q->select('id', 'name', 'vehicle_id')])
            ->select('id', 'name', 'license_plate', 'type', 'capacity', 'quota')
            ->orderBy('name', 'asc')
            ->get()
            ->map(function ($v) use ($userId) {
                $mine = $v->drivers->contains('id', $userId);
                $isFull = !$mine && $v->drivers->count() >= $v->quota;
                return [
                    'id'            => $v->id,
                    'name'          => $v->name,
                    'license_plate' => $v->license_plate,
                    'type'          => $v->type,
                    'capacity'      => $v->capacity,
                    'quota'         => $v->quota,
                    'crew_count'    => $v->drivers->count(),
                    'crew'          => $v->drivers->pluck('name')->values(),
                    'is_occupied'   => $isFull,
                    'occupied_by'   => $isFull ? $v->drivers->pluck('name')->join(', ') : null,
                ];
            });
    }

    /**
     * Seat $user in this vehicle if the quota allows. Returns an error message, or null on success.
     * Row lock so two crew grabbing the last seat at once can't both get it.
     */
    public function assignTo(User $user): ?string
    {
        return DB::transaction(function () use ($user) {
            $vehicle = static::whereKey($this->id)->lockForUpdate()->first();
            if (!$vehicle || $vehicle->status !== 'active') {
                return 'Armada yang dipilih sedang dalam perbaikan atau tidak aktif.';
            }

            $others = User::where('vehicle_id', $vehicle->id)->where('id', '!=', $user->id)->pluck('name');
            if ($others->count() >= $vehicle->quota) {
                return "Armada {$vehicle->license_plate} sudah penuh ({$others->count()}/{$vehicle->quota}): {$others->join(', ')}.";
            }

            $user->update(['vehicle_id' => $vehicle->id]);
            return null;
        });
    }

    public function pickups()
    {
        return $this->hasMany(Pickup::class, 'vehicle_id');
    }
}
