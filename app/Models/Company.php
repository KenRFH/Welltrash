<?php

namespace App\Models;

use App\Models\Concerns\HasReviewer;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use App\Models\User;

class Company extends Model
{
    use HasReviewer;
    /** @use HasFactory<\Database\Factories\CompanyFactory> */
    use HasFactory;

    /** Attach completed pickup weight (kg) and trash bag totals (this month and all-time) for mitra lists. */
    public function scopeWithPickupTotals(Builder $query): Builder
    {
        $all = fn ($q) => $q->where('status', 'completed');
        $month = fn ($q) => $q->where('status', 'completed')
            ->whereDate('pickup_date', '>=', Carbon::today()->startOfMonth()->toDateString());
        $kgExpr = DB::raw('COALESCE(organic_weight, 0) + COALESCE(anorganic_weight, 0) + COALESCE(residue_weight, 0)');

        return $query
            ->withSum(['pickups as month_trash_bags' => $month], 'trash_bag_count')
            ->withSum(['pickups as month_weight_kg' => $month], $kgExpr)
            ->withSum(['pickups as total_trash_bags' => $all], 'trash_bag_count')
            ->withSum(['pickups as total_weight_kg' => $all], $kgExpr);
    }

    /** Cast aggregate sums to clean numeric types (withSum returns null or strings when empty/numeric). */
    public static function normalizePickupTotals(Collection $companies): Collection
    {
        return $companies->each(function (self $c) {
            $c->month_trash_bags = (int) ($c->month_trash_bags ?? 0);
            $c->month_weight_kg  = round((float) ($c->month_weight_kg ?? 0), 2);
            $c->total_trash_bags = (int) ($c->total_trash_bags ?? 0);
            $c->total_weight_kg  = round((float) ($c->total_weight_kg ?? 0), 2);
        });
    }

    protected $fillable = [
        'user_id',
        'pic_name',
        'company_name',
        'address',
        'latitude',
        'longitude',
        'coordinates_source',
        'phone',
        'business_category',
        'subscription_plan',
        'subscription_status',
        'subscription_end_date',
        'payment_evidence_path',
        'signed_mou_path',
        'pickup_schedule',
        'rejection_reason',
        'refund_evidence_path',
    ];

    protected $casts = [
        'pickup_schedule' => 'array',
        'subscription_end_date' => 'datetime',
        'latitude' => 'float',
        'longitude' => 'float',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function pickups()
    {
        return $this->hasMany(Pickup::class);
    }

    public function activities()
    {
        return $this->hasMany(CompanyActivity::class)->orderBy('activity_date', 'desc')->orderBy('created_at', 'desc');
    }

    public function invoices()
    {
        return $this->hasMany(Invoice::class)->orderBy('created_at', 'desc');
    }
}
