<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MduMaterial extends Model
{
    protected $fillable = ['name', 'price_per_kg', 'is_active'];

    protected $casts = [
        'price_per_kg' => 'integer',
        'is_active'    => 'boolean',
    ];

    public function movements(): HasMany
    {
        return $this->hasMany(MduMovement::class);
    }

    public function stock(): float
    {
        return round((float) $this->movements()->sum('kg'), 2);
    }
}
