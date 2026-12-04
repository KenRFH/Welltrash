<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Carbon\Carbon;

class Invoice extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_id',
        'invoice_number',
        'period_start',
        'period_end',
        'due_date',
        'amount',
        'status',
        'notes',
        'waste_categories',
        'pdf_path',
        'payment_proof_path',
        'wa_send_at',
        'wa_sent_at',
        'wa_status',
    ];

    protected $casts = [
        'period_start' => 'date',
        'period_end'   => 'date',
        'due_date'     => 'date',
        'amount'       => 'decimal:2',
        'waste_categories' => 'array',
        'wa_send_at'   => 'datetime',
        'wa_sent_at'   => 'datetime',
    ];

    /**
     * Scope: invoice yang jadwal WA-nya sudah tiba dan belum dikirim.
     */
    public function scopePendingWa($query)
    {
        return $query->where('wa_status', 'pending')
                     ->whereNotNull('wa_send_at')
                     ->where('wa_send_at', '<=', now());
    }

    public function company()
    {
        return $this->belongsTo(Company::class);
    }

    /** Sorted-waste categories on the Berita Acara Berat Sampah, in print order. */
    public const WASTE_CATEGORIES = [
        'organic' => 'Organic',
        'plastic' => 'Plastik',
        'paper'   => 'Paper',
        'glass'   => 'Glass',
        'metal'   => 'Metal',
        'residue' => 'General Waste / Residu',
        'liquid'  => 'Liquid/Cairan',
    ];

    /**
     * Next invoice number: continues the PR's plain running number (… 201, 202), ignoring older INV/YYYY/MM/NNN ones.
     */
    public static function generateInvoiceNumber(): string
    {
        $last = self::pluck('invoice_number')->filter(fn ($n) => ctype_digit((string) $n))->map(fn ($n) => (int) $n)->max();

        return (string) (($last ?? 0) + 1);
    }
}
