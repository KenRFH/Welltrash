<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Pickup;
use App\Models\Vehicle;
use App\Models\VehiclePriority;
use App\Services\FcmService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Plan Prioritas Mitra: the Koordinator picks, per vehicle and date, which mitra the crew picks up first. */
class VehiclePriorityController extends Controller
{
    public function index(Request $request)
    {
        return Inertia::render('Admin/Priorities/Index', $this->plan($request));
    }

    /** Same plan for the admin screens of the mobile app. */
    public function apiIndex(Request $request): JsonResponse
    {
        return response()->json($this->plan($request));
    }

    public function update(Request $request, FcmService $fcm)
    {
        $vehicle = $this->save($request, $fcm);
        return back()->with('success', "Prioritas {$vehicle->license_plate} disimpan (" . count($request->company_ids) . ' mitra).');
    }

    public function apiUpdate(Request $request, FcmService $fcm): JsonResponse
    {
        $vehicle = $this->save($request, $fcm);
        return response()->json(['success' => true, 'message' => "Prioritas {$vehicle->license_plate} disimpan."]);
    }

    private function plan(Request $request): array
    {
        $date = $request->date('date')?->toDateString() ?? Carbon::today()->toDateString();

        return [
            'date'       => $date,
            'vehicles'   => Vehicle::active()->orderBy('name')->get(['id', 'name', 'license_plate']),
            // {vehicle_id: [company_id, ...]}; an object even when empty so clients can read it as a map.
            'priorities' => (object) VehiclePriority::whereDate('date', $date)->get(['vehicle_id', 'company_id'])
                ->groupBy('vehicle_id')
                ->map(fn ($rows) => $rows->pluck('company_id')->values())
                ->all(),
            'companies'  => Company::where('subscription_status', 'active')->orderBy('company_name')->get(['id', 'company_name', 'address']),
            // Mitra with a pickup that day are listed first: only those show up in the crew's list.
            'scheduledCompanyIds' => Pickup::whereDate('pickup_date', $date)->distinct()->pluck('company_id'),
        ];
    }

    private function save(Request $request, FcmService $fcm): Vehicle
    {
        $data = $request->validate([
            'date'          => 'required|date',
            'vehicle_id'    => 'required|exists:vehicles,id',
            'company_ids'   => 'present|array',
            'company_ids.*' => 'integer|exists:companies,id',
        ]);
        $date = Carbon::parse($data['date'])->toDateString();
        $vehicle = Vehicle::findOrFail($data['vehicle_id']);

        VehiclePriority::setFor($vehicle->id, $date, $data['company_ids'], $request->user()->id);

        // Today's crew of this vehicle reloads their list right away (the app refreshes on this push).
        if (Carbon::parse($date)->isToday()) {
            $crewIds = $vehicle->drivers()->pluck('id')->all();
            \Illuminate\Support\defer(fn () => $fcm->toUsers(
                $crewIds,
                'Prioritas mitra diperbarui',
                count($data['company_ids']) . " mitra prioritas untuk {$vehicle->license_plate} hari ini.",
                ['type' => 'pickups'],
            ));
        }

        return $vehicle;
    }
}
