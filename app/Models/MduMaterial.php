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
        'stock_kg'     => 'float', // from withStock()
    ];

    public function movements(): HasMany
    {
        return $this->hasMany(MduMovement::class);
    }

    public function scopeWithStock($query)
    {
        return $query->withSum('movements as stock_kg', 'kg');
    }

    public function stock(): float
    {
        return round((float) $this->movements()->sum('kg'), 2);
    }
}
