<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Clock-in only counts within the configured radius of the attendance point
 * (config services.attendance), in the app API and the web CleanUP portal alike.
 * Clock-out is allowed from anywhere; offline clock-in is checked against its tapped position.
 * Management (incl. the CleanUP coordinator) has no radius: they work away from the attendance point.
 */
class RequireAttendanceArea
{
    public function handle(Request $request, Closure $next): Response
    {
        $cfg = config('services.attendance');
        $radius = (float) $cfg['radius_m'];
        if ($radius <= 0 || in_array($request->user()?->role, User::MANAGEMENT_ROLES, true)) {
            return $next($request);
        }

        $lat = $request->input('lat');
        $lng = $request->input('lng');
        $distance = is_numeric($lat) && is_numeric($lng)
            ? self::meters((float) $lat, (float) $lng, (float) $cfg['lat'], (float) $cfg['lng'])
            : null;
        if ($distance !== null && $distance <= $radius) {
            return $next($request);
        }

        $message = $distance === null
            ? 'Lokasi GPS tidak terbaca. Aktifkan GPS lalu coba absen lagi.'
            : sprintf('Anda berada %s m dari titik absen. Absen hanya bisa dilakukan dalam radius %s m.',
                number_format($distance, 0, ',', '.'), number_format($radius, 0, ',', '.'));

        return $request->expectsJson()
            ? response()->json(['success' => false, 'outside_area' => true, 'distance_m' => $distance === null ? null : round($distance), 'message' => $message], 422)
            : back()->with('error', $message);
    }

    /** Great-circle (haversine) distance in metres. */
    public static function meters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = 6371000;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 2 * $r * asin(min(1, sqrt($a)));
    }
}
