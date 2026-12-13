<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MduBuyer;
use App\Models\MduMaterial;
use App\Models\MduMovement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Div. MDU screens of the mobile app: warehouse stock, sorting and sales. */
class MduApiController extends Controller
{
    /** Stock per material, buyers, and this month's totals. */
    public function summary(): JsonResponse
    {
        return response()->json([
            'success'   => true,
            'materials' => MduMaterial::where('is_active', true)->withStock()->orderBy('name')->get(['id', 'name', 'price_per_kg']),
            'buyers'    => MduBuyer::where('is_active', true)->orderBy('name')->get(['id', 'name', 'phone']),
            'month'     => MduMovement::monthTotals(now()),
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
        $movement = MduMovement::fromRequest($request);

        return response()->json([
            'success'  => true,
            'message'  => $movement->savedMessage(),
            'movement' => $movement->load(['material:id,name', 'buyer:id,name']),
            'stock_kg' => $movement->material->stock(),
        ], 201);
    }
}
