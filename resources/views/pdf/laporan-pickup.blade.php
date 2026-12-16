@php
    $p = $pickup;
    $c = $p->company;
    $total = $p->organic_weight + $p->anorganic_weight + $p->residue_weight;
    $kg = fn ($v) => number_format((float) $v, 2, ',', '.') . ' kg';
    $logoPath = resource_path('js/assets/img/logowelltrash.png');
    $logoSrc = file_exists($logoPath) ? 'data:image/png;base64,' . base64_encode(file_get_contents($logoPath)) : null;
@endphp
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Laporan Penjemputan {{ $c->company_name }} · {{ $dateLabel }}</title>
    <style>
        * { margin: 0; padding: 0; }
        body { font-family: 'DejaVu Sans', sans-serif; font-size: 11px; color: #10271D; }
        .page { padding: 32px 40px; }
        .head { width: 100%; border-bottom: 3px solid #0C3325; padding-bottom: 14px; margin-bottom: 20px; }
        .head td { vertical-align: middle; }
        .brand { font-size: 16px; font-weight: bold; color: #0C3325; }
        .muted { color: #5F756A; }
        h1 { font-size: 15px; margin-bottom: 2px; }
        .grid { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
        .grid td { padding: 6px 0; border-bottom: 1px solid #e5e7eb; }
        .grid td.k { width: 34%; color: #5F756A; }
        .w { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
        .w th { text-align: left; font-size: 10px; color: #5F756A; padding: 6px 8px; background: #F4F6EF; }
        .w td { padding: 7px 8px; border-bottom: 1px solid #e5e7eb; }
        .w .n { text-align: right; }
        .w tr.t td { font-weight: bold; border-top: 2px solid #0C3325; border-bottom: 0; }
        .photo { text-align: center; margin-top: 4px; }
        .photo img { max-width: 100%; max-height: 360px; border: 1px solid #e5e7eb; }
        .foot { margin-top: 24px; font-size: 9px; color: #5F756A; border-top: 1px solid #e5e7eb; padding-top: 8px; }
    </style>
</head>
<body>
<div class="page">
    <table class="head"><tr>
        <td style="width:60px">@if($logoSrc)<img src="{{ $logoSrc }}" style="width:48px;height:48px">@endif</td>
        <td><div class="brand">WellTrash</div><div class="muted">Pengelolaan sampah bisnis · Jember</div></td>
        <td style="text-align:right"><h1>Laporan Penjemputan</h1><div class="muted">No. PU-{{ str_pad($p->id, 6, '0', STR_PAD_LEFT) }}</div></td>
    </tr></table>

    <table class="grid">
        <tr><td class="k">Mitra</td><td><strong>{{ $c->company_name }}</strong></td></tr>
        @if ($p->pickupPoint)
        <tr><td class="k">Titik penjemputan</td><td><strong>{{ $p->pickupPoint->name }}</strong></td></tr>
        <tr><td class="k">Alamat</td><td>{{ $p->pickupPoint->address ?: ($c->address ?: '—') }}</td></tr>
        @else
        <tr><td class="k">Alamat</td><td>{{ $c->address ?: '—' }}</td></tr>
        @endif
        <tr><td class="k">Tanggal penjemputan</td><td>{{ $dateLabel }}</td></tr>
        <tr><td class="k">Diselesaikan</td><td>{{ $p->updated_at?->timezone(config('app.timezone'))->format('d/m/Y H.i') }} WIB</td></tr>
        <tr><td class="k">Petugas CleanUP</td><td>{{ $p->cleanup?->name ?: '—' }}</td></tr>
        <tr><td class="k">Armada</td><td>{{ $p->vehicle ? $p->vehicle->name . ' (' . $p->vehicle->license_plate . ')' : '—' }}</td></tr>
        <tr><td class="k">Jumlah trashbag</td><td><strong>{{ $p->trash_bag_count ? $p->trash_bag_count . ' kantong' : 'Tidak ada' }}</strong></td></tr>
        @if($p->parent_pickup_id)
            <tr><td class="k">Jenis penjemputan</td><td>Backup / Lanjutan (dari No. PU-{{ str_pad($p->parent_pickup_id, 6, '0', STR_PAD_LEFT) }})</td></tr>
        @endif
        @if($p->has_remaining_trash)
            <tr><td class="k">Sisa sampah</td><td>Masih ada sisa di lokasi — dijadwalkan backup{{ $p->remaining_trash_note ? ' (' . $p->remaining_trash_note . ')' : '' }}</td></tr>
        @endif
    </table>

    <table class="w">
        <thead><tr><th>Kategori{{ ($previousPickups ?? collect())->isNotEmpty() ? ' (Penjemputan Ini)' : '' }}</th><th class="n">Berat</th></tr></thead>
        <tbody>
            <tr><td>Organik</td><td class="n">{{ $kg($p->organic_weight) }}</td></tr>
            <tr><td>Anorganik</td><td class="n">{{ $kg($p->anorganic_weight) }}</td></tr>
            <tr><td>Residu</td><td class="n">{{ $kg($p->residue_weight) }}</td></tr>
            <tr class="t"><td>Total{{ ($previousPickups ?? collect())->isNotEmpty() ? ' Penjemputan Ini' : '' }}</td><td class="n">{{ $total > 0 ? $kg($total) : 'Tidak ditimbang' }}</td></tr>
        </tbody>
    </table>

    @if(($previousPickups ?? collect())->isNotEmpty() && !empty($combinedTotals))
        <div class="muted" style="margin-bottom:6px; font-weight:bold; color:#0C3325;">Rincian Penjemputan Sebelumnya</div>
        <table class="w" style="margin-bottom:14px;">
            <thead>
                <tr>
                    <th>No. Laporan</th>
                    <th>Petugas</th>
                    <th class="n">Organik</th>
                    <th class="n">Anorganik</th>
                    <th class="n">Residu</th>
                    <th class="n">Trashbag</th>
                    <th class="n">Subtotal</th>
                </tr>
            </thead>
            <tbody>
                @foreach($previousPickups as $prev)
                    @php
                        $prevTotal = ($prev->organic_weight ?? 0) + ($prev->anorganic_weight ?? 0) + ($prev->residue_weight ?? 0);
                    @endphp
                    <tr>
                        <td>PU-{{ str_pad($prev->id, 6, '0', STR_PAD_LEFT) }}</td>
                        <td>{{ $prev->cleanup?->name ?: '—' }}</td>
                        <td class="n">{{ $kg($prev->organic_weight) }}</td>
                        <td class="n">{{ $kg($prev->anorganic_weight) }}</td>
                        <td class="n">{{ $kg($prev->residue_weight) }}</td>
                        <td class="n">{{ $prev->trash_bag_count ? $prev->trash_bag_count . ' ktg' : '—' }}</td>
                        <td class="n">{{ $prevTotal > 0 ? $kg($prevTotal) : '—' }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>

        <div class="muted" style="margin-bottom:6px; font-weight:bold; color:#0C3325;">Total Gabungan ({{ $combinedTotals['trip_count'] }} Penjemputan)</div>
        <table class="w">
            <thead><tr><th>Kategori Gabungan</th><th class="n">Total</th></tr></thead>
            <tbody>
                <tr><td>Total Organik</td><td class="n">{{ $kg($combinedTotals['organic']) }}</td></tr>
                <tr><td>Total Anorganik</td><td class="n">{{ $kg($combinedTotals['anorganic']) }}</td></tr>
                <tr><td>Total Residu</td><td class="n">{{ $kg($combinedTotals['residue']) }}</td></tr>
                <tr><td>Total Trashbag</td><td class="n">{{ $combinedTotals['trash_bags'] > 0 ? $combinedTotals['trash_bags'] . ' kantong' : 'Tidak ada' }}</td></tr>
                <tr class="t"><td>Grand Total Berat</td><td class="n">{{ $combinedTotals['total_kg'] > 0 ? $kg($combinedTotals['total_kg']) : 'Tidak ditimbang' }}</td></tr>
            </tbody>
        </table>
    @endif

    <div class="muted" style="margin-bottom:6px">Foto bukti penjemputan</div>
    <div class="photo">
        @if($photo)<img src="{{ $photo }}">@else<span class="muted">Foto tersedia di dasbor mitra.</span>@endif
    </div>

    <div class="foot">Dokumen ini dibuat otomatis oleh sistem WellTrash saat petugas menyelesaikan penjemputan. Rekap lengkap tersedia di dasbor mitra.</div>
</div>
</body>
</html>
