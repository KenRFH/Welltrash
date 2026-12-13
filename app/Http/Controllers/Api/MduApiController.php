<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MduBuyer;
use App\Models\MduMaterial;
use App\Models\MduMovement;
use App\Models\Pickup;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Div. MDU screens of the mobile app: warehouse stock, sorting and sales. */
class MduApiController extends Controller
{
    /** Stock per material, buyers, and this month's totals. */
    public function summary(): JsonResponse
    {
        $from = now()->startOfMonth()->toDateString();
        $month = MduMovement::where('date', '>=', $from);

        return response()->json([
            'success'   => true,
            'materials' => MduMaterial::where('is_active', true)->withSum('movements as stock_kg', 'kg')->orderBy('name')->get()
                ->map(fn ($m) => ['id' => $m->id, 'name' => $m->name, 'price_per_kg' => $m->price_per_kg, 'stock_kg' => round((float) $m->stock_kg, 2)]),
            'buyers'    => MduBuyer::where('is_active', true)->orderBy('name')->get(['id', 'name', 'phone']),
            'month'     => [
                'anorganic_in_kg' => round((float) Pickup::where('status', 'completed')->whereDate('pickup_date', '>=', $from)->sum('anorganic_weight'), 2),
                'sorted_kg'       => round((float) (clone $month)->where('type', 'sort')->sum('kg'), 2),
                'sold_kg'         => round(-(float) (clone $month)->where('type', 'sale')->sum('kg'), 2),
                'revenue'         => (int) round(-(float) (clone $month)->where('type', 'sale')->sum(DB::raw('kg * price_per_kg'))),
            ],
        ]);
    }

    public function movements(Request $request): JsonResponse
    {
        $request->validate(['type' => ['nullable', Rule::in(MduMovement::TYPES)]]);

        return response()->json(['success' => true] + MduMovement::with(['material:id,name', 'buyer:id,name', 'user:id,name'])
            ->when($request->type, fn ($q, $t) => $q->where('type', $t))
            ->latest('date')->latest('id')
            ->paginate(30)->toArray());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type'            => ['required', Rule::in(MduMovement::TYPES)],
            'mdu_material_id' => ['required', Rule::exists('mdu_materials', 'id')->where('is_active', true)],
            // adjust is signed (koreksi naik/turun); sort and sale are entered as positive weights
            'kg'              => ['required', 'numeric', 'between:-100000,100000', $request->type === 'adjust' ? 'not_in:0' : 'gt:0'],
            'mdu_buyer_id'    => ['required_if:type,sale', 'nullable', Rule::exists('mdu_buyers', 'id')->where('is_active', true)],
            'price_per_kg'    => ['required_if:type,sale', 'nullable', 'integer', 'min:1', 'max:10000000'],
            'date'            => ['nullable', 'date', 'before_or_equal:today'],
            'note'            => ['required_if:type,adjust', 'nullable', 'string', 'max:500'],
            'photo'           => ['nullable', 'image', 'max:5120'],
        ]);

        abort_if($data['type'] === 'adjust' && ! $request->user()->hasRole(User::COMMERCIAL_ROLES), 403, 'Koreksi stok hanya oleh Manager ke atas.');

        $isSale = $data['type'] === 'sale';
        $movement = MduMovement::record([
            'type'            => $data['type'],
            'mdu_material_id' => $data['mdu_material_id'],
            'kg'              => $isSale ? -$data['kg'] : $data['kg'],
            'mdu_buyer_id'    => $isSale ? $data['mdu_buyer_id'] : null,
            'price_per_kg'    => $isSale ? $data['price_per_kg'] : null,
            'date'            => $data['date'] ?? now()->toDateString(),
            'note'            => $data['note'] ?? null,
            'user_id'         => $request->user()->id,
        ]);
        // Stored only once the stock check passed, so a rejected sale leaves no orphan file.
        if ($request->hasFile('photo')) {
            $movement->update(['photo_path' => $request->file('photo')->store('mdu', 'public')]);
        }

        return response()->json([
            'success'  => true,
            'message'  => $isSale ? 'Penjualan tercatat.' : ($data['type'] === 'sort' ? 'Hasil pilah tercatat.' : 'Koreksi stok tercatat.'),
            'movement' => $movement->load(['material:id,name', 'buyer:id,name']),
            'stock_kg' => $movement->material->stock(),
        ], 201);
    }
}
