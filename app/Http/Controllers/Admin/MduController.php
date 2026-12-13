<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\MduBuyer;
use App\Models\MduMaterial;
use App\Models\MduMovement;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Div. MDU web panel: stock, stock book, and the material / buyer master lists. */
class MduController extends Controller
{
    public function index(Request $request): Response
    {
        [$month, $filters] = $this->filters($request);

        return Inertia::render('Admin/Mdu/Index', [
            'materials' => MduMaterial::withStock()->orderBy('name')->get()
                ->filter(fn ($m) => $m->is_active || $m->stock_kg != 0)->values(),
            'buyers'    => MduBuyer::where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'totals'    => MduMovement::monthTotals($month),
            'movements' => $this->ledger($filters, $month)->paginate(50)->withQueryString(),
            'filters'   => $filters,
            'canAdjust' => $request->user()->hasRole(User::COMMERCIAL_ROLES),
            'financeEnabled' => MduMovement::financeConfigured(),
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        [$month, $filters] = $this->filters($request);
        $types = ['sort' => 'Pilah', 'sale' => 'Jual', 'adjust' => 'Koreksi'];

        return response()->streamDownload(function () use ($filters, $month, $types) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Tanggal', 'Jenis', 'Material', 'Kg', 'Harga/kg', 'Total (Rp)', 'Pembeli', 'Catatan', 'Dicatat oleh']);
            foreach ($this->ledger($filters, $month)->cursor() as $m) {
                fputcsv($out, [
                    $m->date->toDateString(), $types[$m->type], $m->material?->name, $m->kg, $m->price_per_kg,
                    $m->type === 'sale' ? (int) round(-$m->kg * $m->price_per_kg) : null,
                    $m->buyer?->name, $m->note, $m->user?->name,
                ]);
            }
            fclose($out);
        }, "mdu-{$filters['month']}.csv", ['Content-Type' => 'text/csv']);
    }

    public function store(Request $request): RedirectResponse
    {
        return back()->with('success', MduMovement::fromRequest($request)->savedMessage());
    }

    public function destroy(MduMovement $movement): RedirectResponse
    {
        try {
            $movement->remove();
        } catch (\Illuminate\Validation\ValidationException $e) {
            return back()->with('error', collect($e->errors())->flatten()->first()); // shown by the page toast
        }

        return back()->with('success', 'Catatan dihapus.');
    }

    public function master(): Response
    {
        return Inertia::render('Admin/Mdu/Master', [
            'materials' => MduMaterial::withStock()->orderBy('name')->get(),
            'buyers'    => MduBuyer::orderBy('name')->get(),
        ]);
    }

    public function saveMaterial(Request $request, ?MduMaterial $material = null): RedirectResponse
    {
        $data = $request->validate([
            'name'         => ['required', 'string', 'max:100', Rule::unique('mdu_materials')->ignore($material)],
            'price_per_kg' => ['required', 'integer', 'min:0', 'max:10000000'],
            'is_active'    => ['boolean'],
        ]);
        $material ? $material->update($data) : MduMaterial::create($data);

        return back()->with('success', 'Material disimpan.');
    }

    public function saveBuyer(Request $request, ?MduBuyer $buyer = null): RedirectResponse
    {
        $data = $request->validate([
            'name'      => ['required', 'string', 'max:150', Rule::unique('mdu_buyers')->ignore($buyer)],
            'phone'     => ['nullable', 'string', 'max:30'],
            'is_active' => ['boolean'],
        ]);
        $buyer ? $buyer->update($data) : MduBuyer::create($data);

        return back()->with('success', 'Pembeli disimpan.');
    }

    private function filters(Request $request): array
    {
        $request->validate([
            'month'    => ['nullable', 'date_format:Y-m'],
            'type'     => ['nullable', Rule::in(MduMovement::TYPES)],
            'material' => ['nullable', 'integer'],
        ]);
        $filters = [
            'month'    => $request->month ?: now()->format('Y-m'),
            'type'     => $request->type ?: '',
            'material' => $request->material ? (int) $request->material : '',
        ];

        return [Carbon::createFromFormat('!Y-m', $filters['month']), $filters];
    }

    private function ledger(array $filters, Carbon $month)
    {
        return MduMovement::with(['material:id,name', 'buyer:id,name', 'user:id,name'])
            ->whereBetween('date', [$month->copy()->startOfMonth()->toDateString(), $month->copy()->endOfMonth()->toDateString()])
            ->when($filters['type'], fn ($q, $t) => $q->where('type', $t))
            ->when($filters['material'], fn ($q, $id) => $q->where('mdu_material_id', $id))
            ->latest('date')->latest('id');
    }
}
