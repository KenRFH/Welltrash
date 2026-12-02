@php $total = $pickup->organic_weight + $pickup->anorganic_weight + $pickup->residue_weight; @endphp
<div style="font-family: Arial, sans-serif; font-size: 14px; color: #10271D; line-height: 1.6; max-width: 560px;">
    <p>Yth. {{ $pickup->company->pic_name ?: $pickup->company->company_name }},</p>
    <p>Penjemputan sampah{{ $pickup->parent_pickup_id ? ' (Backup / Lanjutan)' : '' }} untuk <strong>{{ $pickup->company->company_name }}</strong> pada <strong>{{ $dateLabel }}</strong> telah diselesaikan oleh petugas CleanUP WellTrash.</p>
    <p>
        Total: <strong>{{ $total > 0 ? number_format($total, 2, ',', '.') . ' kg' : 'tidak ditimbang' }}</strong>
        @if($pickup->trash_bag_count) · {{ $pickup->trash_bag_count }} trashbag @endif
    </p>
    @if($pickup->has_remaining_trash)
        <p style="color:#92400E; background:#FEF3C7; padding:8px 12px; border-radius:6px;">
            <strong>Catatan:</strong> Masih ada sisa sampah di lokasi dan telah dijadwalkan penjemputan backup{{ $pickup->remaining_trash_note ? ': ' . $pickup->remaining_trash_note : '.' }}
        </p>
    @endif
    <p>Rincian berat per kategori dan foto bukti terlampir dalam PDF.</p>
    <p style="color:#5F756A; font-size:12px;">Email ini dikirim otomatis. Untuk pertanyaan, balas email ini atau hubungi tim WellTrash.</p>
    <p>Salam,<br>WellTrash Jember</p>
</div>
