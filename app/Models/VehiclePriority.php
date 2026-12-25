<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/** One mitra prioritas of one vehicle on one operational date (set by the Koordinator). */
class VehiclePriority extends Model
{
    protected $fillable = ['vehicle_id', 'company_id', 'date', 'set_by'];

    protected $casts = ['date' => 'date'];

    public function vehicle()
    {
        return $this->belongsTo(Vehicle::class);
    }

    /** @return int[] company ids prioritised for this vehicle on this date */
    public static function companyIdsFor(?int $vehicleId, string $date): array
    {
        if (!$vehicleId) {
            return [];
        }
        return static::where('vehicle_id', $vehicleId)->whereDate('date', $date)->pluck('company_id')->all();
    }

    /** Replace the vehicle's priority list for the date with exactly $companyIds (empty clears it). */
    public static function setFor(int $vehicleId, string $date, array $companyIds, ?int $userId): void
    {
        DB::transaction(function () use ($vehicleId, $date, $companyIds, $userId) {
            static::where('vehicle_id', $vehicleId)->whereDate('date', $date)->delete();
            foreach (array_unique($companyIds) as $companyId) {
                static::create(['vehicle_id' => $vehicleId, 'company_id' => $companyId, 'date' => $date, 'set_by' => $userId]);
            }
        });
    }
}
