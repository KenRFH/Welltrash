<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;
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

    /**
     * Book a movement. Stock can never go below zero: the material row is locked so two sales
     * of the last kilos cannot both pass the check.
     */
    public static function record(array $data): self
    {
        return DB::transaction(function () use ($data) {
            $material = MduMaterial::lockForUpdate()->findOrFail($data['mdu_material_id']);
            $stock = $material->stock();

            if ($stock + $data['kg'] < 0) {
                throw ValidationException::withMessages([
                    'kg' => "Stok {$material->name} tinggal " . rtrim(rtrim(number_format($stock, 2, ',', '.'), '0'), ',') . ' kg.',
                ]);
            }

            return static::create($data);
        });
    }
}
