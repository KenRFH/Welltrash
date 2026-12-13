<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** One line of the MDU stock book. kg is signed: sort +, sale −, adjust ±; stock = SUM(kg). */
class MduMovement extends Model
{
    public const TYPES = ['sort', 'sale', 'adjust'];

    protected $fillable = ['date', 'type', 'mdu_material_id', 'kg', 'price_per_kg', 'mdu_buyer_id', 'photo_path', 'note', 'user_id'];

    protected $casts = [
        'date'         => 'date:Y-m-d',
        'kg'           => 'float',
        'price_per_kg' => 'integer',
        'finance_synced_at' => 'datetime',
    ];

    protected $appends = ['photo_url'];

    public function material(): BelongsTo
    {
        return $this->belongsTo(MduMaterial::class, 'mdu_material_id');
    }

    public function buyer(): BelongsTo
    {
        return $this->belongsTo(MduBuyer::class, 'mdu_buyer_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function getPhotoUrlAttribute(): ?string
    {
        return $this->photo_path ? asset('storage/' . $this->photo_path) : null;
    }

    /** Totals for the month containing $month: warehouse intake vs sorted, sold and earned. */
    public static function monthTotals(Carbon $month): array
    {
        $range = [$month->copy()->startOfMonth()->toDateString(), $month->copy()->endOfMonth()->toDateString()];
        $q = fn (string $type) => static::where('type', $type)->whereBetween('date', $range);
        $anorganic = (float) Pickup::where('status', 'completed')->whereBetween(DB::raw('DATE(pickup_date)'), $range)->sum('anorganic_weight');
        $sold = -(float) $q('sale')->sum('kg');

        return [
            'anorganic_in_kg' => round($anorganic, 2),
            'sorted_kg'       => round((float) $q('sort')->sum('kg'), 2),
            'sold_kg'         => round($sold, 2),
            'revenue'         => (int) round(-(float) $q('sale')->sum(DB::raw('kg * price_per_kg'))),
            // share of the month's anorganic pickups that left the warehouse as a sale
            'recovery_pct'    => $anorganic > 0 ? round($sold / $anorganic * 100, 1) : null,
        ];
    }

    /** Validate and book a sort / sale / adjust from the app or the web panel. */
    public static function fromRequest(Request $request): self
    {
        $data = $request->validate([
            'type'            => ['required', Rule::in(self::TYPES)],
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
        $movement = static::record([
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
        if ($isSale) {
            $id = $movement->id;
            dispatch(fn () => static::find($id)?->pushToFinance())->afterResponse(); // the user never waits on Finance
        }

        return $movement;
    }

    public function savedMessage(): string
    {
        return ['sort' => 'Hasil pilah tercatat.', 'sale' => 'Penjualan tercatat.', 'adjust' => 'Koreksi stok tercatat.'][$this->type];
    }

    /**
     * Book a movement. Stock can never go below zero: the material row is locked so two sales
     * of the last kilos cannot both pass the check.
     */
    public static function record(array $data): self
    {
        return DB::transaction(function () use ($data) {
            static::guardStock($data['mdu_material_id'], $data['kg']);

            return static::create($data);
        });
    }

    /**
     * Remove a wrong entry; refused when the stock it added has already been sold, or when a sale
     * cannot be taken out of Finance (period closed / unreachable) so both books stay equal.
     */
    public function remove(): void
    {
        if ($this->type === 'sale' && static::financeConfigured()) {
            // Always asked, even when never confirmed: a push whose reply was lost may still be there.
            $res = $this->financeCall(fn ($http) => $http->delete(config('services.finance.url') . "/api/mdu-sales/{$this->id}"));
            if (! $res?->successful()) {
                throw ValidationException::withMessages(['movement' => 'Tidak bisa dihapus: ' . $this->financeErrorFrom($res)]);
            }
        }

        DB::transaction(function () {
            static::guardStock($this->mdu_material_id, -$this->kg);
            $this->delete();
        });
        if ($this->photo_path) {
            Storage::disk('public')->delete($this->photo_path);
        }
    }

    public static function financeConfigured(): bool
    {
        return config('services.finance.url') !== '' && (string) config('services.finance.api_key') !== '';
    }

    /** Send this sale to Finance as revenue. Returns null when booked there, else the reason (also stored). */
    public function pushToFinance(): ?string
    {
        if ($this->type !== 'sale' || ! static::financeConfigured()) {
            return null;
        }
        $this->loadMissing(['material', 'buyer']);

        $res = $this->financeCall(fn ($http) => $http->put(config('services.finance.url') . '/api/mdu-sales', [
            'ref'          => $this->id,
            'date'         => $this->date->toDateString(),
            'material'     => $this->material->name,
            'buyer'        => $this->buyer?->name,
            'kg'           => -$this->kg,
            'price_per_kg' => $this->price_per_kg,
            'note'         => $this->note,
            'photo_url'    => $this->photo_url,
        ]));
        $error = $res?->successful() ? null : $this->financeErrorFrom($res);

        $this->forceFill(['finance_synced_at' => $error ? null : now(), 'finance_error' => $error])->saveQuietly();
        if ($error) {
            Log::warning("MDU sale #{$this->id} → Finance: {$error}");
        }

        return $error;
    }

    /** null when Finance could not be reached at all. */
    private function financeCall(callable $send): ?\Illuminate\Http\Client\Response
    {
        try {
            return $send(Http::withHeaders(['X-API-KEY' => (string) config('services.finance.api_key')])->acceptJson()->timeout(10));
        } catch (\Throwable $e) {
            Log::warning("MDU → Finance tidak terjangkau: {$e->getMessage()}");
            return null;
        }
    }

    private function financeErrorFrom(?\Illuminate\Http\Client\Response $res): string
    {
        return match (true) {
            $res === null              => 'Finance tidak terjangkau, coba lagi nanti.',
            $res->status() === 409     => (string) ($res->json('message') ?: 'Periode Finance sudah dikunci.'),
            $res->status() === 401     => 'API key Finance tidak cocok.',
            default                    => "Finance menolak (HTTP {$res->status()}).",
        };
    }

    private static function guardStock(int $materialId, float $delta): void
    {
        $material = MduMaterial::lockForUpdate()->findOrFail($materialId);
        $stock = $material->stock();

        if ($stock + $delta < 0) {
            throw ValidationException::withMessages([
                'kg' => "Stok {$material->name} tinggal " . rtrim(rtrim(number_format($stock, 2, ',', '.'), '0'), ',') . ' kg.',
            ]);
        }
    }
}
