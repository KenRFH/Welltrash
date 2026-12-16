<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\PickupPoint;
use Illuminate\Http\Request;

/** Admin manages a partner's pickup points; every change rebuilds the upcoming schedule one pickup per point. */
class PickupPointController extends Controller
{
    public function store(Request $request, Company $company)
    {
        $company->pickupPoints()->create($this->validated($request));
        $company->regenerateUpcomingPickups();

        return back()->with('success', 'Titik penjemputan ditambahkan dan jadwal mendatang disesuaikan.');
    }

    public function update(Request $request, Company $company, PickupPoint $point)
    {
        abort_unless($point->company_id === $company->id, 404);
        $point->update($this->validated($request) + ['is_active' => $request->boolean('is_active', true)]);
        $company->regenerateUpcomingPickups();

        return back()->with('success', 'Titik penjemputan diperbarui.');
    }

    public function destroy(Company $company, PickupPoint $point)
    {
        abort_unless($point->company_id === $company->id, 404);

        // Keep history labelled: a point with finished pickups is deactivated, never deleted.
        if ($point->pickups()->whereIn('status', ['completed', 'failed', 'on_the_way'])->exists()) {
            $point->update(['is_active' => false]);
            $message = 'Titik sudah punya riwayat, jadi dinonaktifkan (tidak dihapus).';
        } else {
            $point->pickups()->delete();
            $point->delete();
            $message = 'Titik penjemputan dihapus.';
        }
        $company->regenerateUpcomingPickups();

        return back()->with('success', $message);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name'      => 'required|string|max:100',
            'address'   => 'nullable|string|max:255',
            'latitude'  => 'nullable|numeric|between:-90,90',
            'longitude' => 'nullable|numeric|between:-180,180',
        ]);
    }
}
