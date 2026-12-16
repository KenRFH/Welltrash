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
        'logo_path',
        'legal_name',
        'representative_name',
        'representative_title',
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

    /**
     * Waste pickup report PDF (same layout the mitra downloads), optionally limited to one month (Y-m).
     */
    public function wasteReportPdf(?string $month = null)
    {
        $pickups = $this->pickups()
            ->with(['cleanup', 'pickupPoint:id,name'])
            ->where(fn ($q) => $q->whereDate('pickup_date', '<', Carbon::today()->toDateString())
                ->orWhereIn('status', ['completed', 'failed']))
            ->when($month, fn ($q) => $q->whereBetween('pickup_date', [
                Carbon::parse("{$month}-01")->toDateString(),
                Carbon::parse("{$month}-01")->endOfMonth()->toDateString(),
            ]))
            ->orderBy('pickup_date', 'desc')
            ->get();

        \Illuminate\Support\Facades\File::ensureDirectoryExists(storage_path('fonts')); // dompdf font cache (needed on hosting)

        return \Barryvdh\DomPDF\Facade\Pdf::loadView('pdf.laporan-sampah', [
            'company' => $this,
            'pickups' => $pickups,
            'period'  => $month ? Carbon::parse("{$month}-01")->isoFormat('MMMM YYYY') : null,
        ])
            ->setPaper('A4', 'portrait')
            ->setOption('defaultFont', 'DejaVu Sans')
            ->setOption('enable_html5_parser', true)
            ->setOption('enable_remote', false);
    }

    public function pickups()
    {
        return $this->hasMany(Pickup::class);
    }

    /**
     * Drop upcoming not-started regular pickups and rebuild them from the schedule and active pickup points
     * (backup trips are kept). Used after a schedule or pickup-point change.
     */
    public function regenerateUpcomingPickups(): void
    {
        $this->pickups()
            ->whereDate('pickup_date', '>=', Carbon::today()->toDateString())
            ->where('status', 'scheduled')
            ->whereNull('parent_pickup_id')
            ->delete();

        \Illuminate\Support\Facades\Artisan::call('pickups:generate', ['--company' => $this->id]);
    }

    public function pickupPoints()
    {
        return $this->hasMany(PickupPoint::class)->orderBy('id');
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
