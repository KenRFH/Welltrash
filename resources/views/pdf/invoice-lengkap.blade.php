@php
    use App\Models\Invoice;
    use App\Support\Terbilang;
    use Carbon\Carbon;
    use Illuminate\Support\Facades\Storage;

    $logoPath = resource_path('js/assets/img/logowelltrash.png');
    $logoSrc = file_exists($logoPath) ? 'data:image/png;base64,' . base64_encode(file_get_contents($logoPath)) : null;

    // Director's signature: private file, never in git (this repo is public). A preview (unsaved invoice) stays unsigned.
    $signature = $invoice->exists && Storage::disk('local')->exists('director-signature.png')
        ? 'data:image/png;base64,' . base64_encode(Storage::disk('local')->get('director-signature.png'))
        : null;

    $ps = Carbon::parse($invoice->period_start)->locale('id');
    $pe = Carbon::parse($invoice->period_end)->locale('id');
    $issued = Carbon::parse($invoice->created_at ?? now())->locale('id');
    $periodText = $ps->isSameMonth($pe)
        ? $ps->day . ' s.d ' . $pe->isoFormat('D MMMM YYYY')
        : $ps->isoFormat('D MMMM YYYY') . ' s.d ' . $pe->isoFormat('D MMMM YYYY');

    $customer = $company->legal_name ?: $company->company_name;
    $plan = strtoupper($company->subscription_plan ?? '');
    $amount = (int) round($invoice->amount);
    $rp = fn ($n) => number_format($n, 0, ',', '.');
    $kg = fn ($n) => number_format($n, floor($n) == $n ? 0 : 1, ',', '.');
    $netto = fn ($p) => ($p->organic_weight ?? 0) + ($p->anorganic_weight ?? 0) + ($p->residue_weight ?? 0);

    // Berita acara berat: PR's monthly sorted breakdown, else the three categories the crew weighs.
    $wasteRows = $invoice->waste_categories
        ? collect(Invoice::WASTE_CATEGORIES)->map(fn ($label, $key) => [
            'label' => $label,
            'total' => $invoice->waste_categories[$key]['total'] ?? 0,
            'recycled' => $invoice->waste_categories[$key]['recycled'] ?? 0,
        ])->values()
        : collect([
            ['label' => 'Organik', 'total' => $pickups->sum('organic_weight'), 'recycled' => null],
            ['label' => 'Anorganik', 'total' => $pickups->sum('anorganic_weight'), 'recycled' => null],
            ['label' => 'Residu', 'total' => $pickups->sum('residue_weight'), 'recycled' => null],
        ]);
    $wasteTotal = $wasteRows->sum('total');
    $recycledTotal = $wasteRows->sum('recycled');
@endphp
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Invoice {{ $invoice->invoice_number }} - {{ $company->company_name }}</title>
<style>
    @page { margin: 14mm 14mm 22mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'DejaVu Sans', sans-serif; font-size: 9.5px; color: #1f2937; margin: 0; }
    .page-break { page-break-after: always; }
    .stripe { height: 5px; background: #e11d2e; margin-bottom: 10px; }
    .kop { width: 100%; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 14px; }
    .kop td { vertical-align: middle; }
    .kop .logo { width: 52px; }
    .kop .name { font-size: 13px; font-weight: bold; color: #111827; padding-left: 8px; }
    .kop .addr { font-size: 8.5px; color: #374151; line-height: 1.45; }
    .kop .addr td { padding: 0 2px; }
    .footer { position: fixed; bottom: -15mm; left: 0; right: 0; height: 9mm; border-top: 4px solid #e11d2e; font-size: 8px; color: #374151; text-align: center; padding-top: 4px; }
    h1.title { font-size: 30px; margin: 0; letter-spacing: 1px; color: #111827; }
    .inv-no { color: #1e3a8a; font-size: 16px; font-weight: bold; }
    .muted { color: #6b7280; }
    .bold { font-weight: bold; }
    .red { color: #dc2626; }
    .right { text-align: right; }
    .center { text-align: center; }
    table.grid { width: 100%; border-collapse: collapse; }
    table.grid th { background: #e5e7eb; font-size: 9px; padding: 6px 6px; text-align: left; }
    table.grid td { padding: 6px; border-bottom: 1px solid #f1f5f9; }
    table.items td { height: 18px; }
    table.items td + td { border-left: 1px solid #e5e7eb; }
    .box { border: 1px solid #9ca3af; }
    .doc-title { text-align: center; font-size: 15px; font-weight: bold; margin: 18px 0 16px; }
    .doc-sub { text-align: center; font-size: 11px; margin-top: -10px; margin-bottom: 14px; }
    .para { font-size: 10.5px; line-height: 1.7; text-align: justify; }
    .kv td { padding: 2px 4px; font-size: 10.5px; vertical-align: top; }
    .sign { width: 100%; margin-top: 26px; }
    .sign td { text-align: center; vertical-align: top; font-size: 10px; }
    .sign .space { height: 62px; }
    .sign .who { font-weight: bold; text-decoration: underline; }
    table.blue th { background: #1e3a5f; color: #fff; text-align: center; padding: 5px; font-size: 9.5px; }
    table.blue td { border: 1px solid #cbd5e1; padding: 4px 6px; font-size: 10px; }
    table.blue tr.sunday td { background: #fef3c7; font-weight: bold; }
    table.log td { padding: 1px 6px; font-size: 9px; }
    table.log th { padding: 3px; }
    table.blue tr.total td { font-weight: bold; border-top: 2px solid #1e3a5f; }
    .photos { width: 100%; border-collapse: collapse; }
    .photos td { width: 25%; height: 52mm; text-align: center; vertical-align: middle; padding: 3px; }
    .photos .cap { font-size: 7.5px; color: #6b7280; margin-top: 2px; }
</style>
</head>
<body>

<div class="footer">
    {{ $co['web'] }} &nbsp;·&nbsp; IG {{ $co['instagram'] }} &nbsp;·&nbsp; YouTube {{ $co['youtube'] }} &nbsp;·&nbsp; WA {{ $co['whatsapp'] }}
</div>

{{-- ═════════ 1. INVOICE ═════════ --}}
<div class="stripe"></div>
@include('pdf.partials.kop')
<table style="width:100%">
    <tr>
        <td style="width:52%; vertical-align:top">
            <div class="inv-no">NO. {{ $invoice->invoice_number }}</div>
            <h1 class="title">INVOICE</h1>
            <div class="bold" style="font-size:12px; margin-top:14px">JASA PENGELOLAAN SAMPAH</div>
        </td>
        <td style="vertical-align:top; font-size:10px">
            <div class="muted">Tagihan Kepada</div>
            <div style="margin-top:6px; line-height:1.45">
                <span class="bold">Kepada Yth,</span><br>
                <span class="bold">{{ $customer }}</span><br>
                @if($company->legal_name && $company->legal_name !== $company->company_name)
                    <i class="bold">({{ $company->company_name }})</i><br>
                @endif
                <span class="bold">di {{ $co['city'] }}</span>
            </div>
            <table style="margin-top:6px; font-size:9.5px"><tr><td style="vertical-align:top">Lokasi&nbsp;:</td><td>{{ $company->address }}</td></tr></table>
        </td>
    </tr>
</table>
<div class="right bold" style="font-size:10.5px; margin:6px 0 2px">
    <span class="red">{{ $plan }} &nbsp;PERIODE :</span> {{ str_replace('S.D', 's.d', strtoupper($periodText)) }}
</div>
<table class="grid items box">
    <tr><th style="width:7%">No</th><th>Deskripsi</th><th style="width:7%" class="center">Qty</th><th style="width:8%">Unit</th><th style="width:19%" class="right">Harga</th><th style="width:19%" class="right">Total</th></tr>
    <tr class="bold">
        <td>01</td><td>JASA PENGANGKUTAN SAMPAH {{ $plan }}</td><td class="center">1</td><td>LOT</td>
        <td class="right">Rp. {{ $rp($amount) }}</td><td class="right">Rp. {{ $rp($amount) }}</td>
    </tr>
    <tr><td></td><td class="muted">{{ $pickups->count() }} pengangkutan selesai pada periode ini</td><td></td><td></td><td></td><td></td></tr>
    @for($i = 0; $i < 8; $i++)<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>@endfor
    <tr>
        <td colspan="4" style="border-top:1px solid #9ca3af"><span class="bold">Jumlah total</span> &nbsp; <i class="bold" style="color:#1d4ed8; font-size:11px">{{ ucwords(Terbilang::make($amount)) }} Rupiah</i></td>
        <td colspan="2" class="right bold" style="border-top:1px solid #9ca3af; font-size:11px">Rp. {{ $rp($amount) }}</td>
    </tr>
</table>
@if($invoice->notes)
    <div style="margin-top:8px; font-size:9.5px"><span class="bold">Catatan:</span> {{ $invoice->notes }}</div>
@endif
<table style="width:100%; margin-top:12px">
    <tr>
        <td style="width:60%; vertical-align:top; font-size:10px">
            <div class="bold" style="margin-bottom:6px">Metode Pembayaran</div>
            @foreach($co['banks'] as $b)
                <table style="margin-bottom:6px; font-size:10px">
                    <tr><td style="width:62px">Atas Nama</td><td class="bold">: {{ $b['holder'] }}</td></tr>
                    <tr><td>Nama Bank</td><td><span class="bold">: {{ $b['bank'] }}</span> &nbsp; No Rek <span class="bold" style="font-size:11px">: {{ $b['account'] }}</span></td></tr>
                </table>
            @endforeach
            <div class="bold" style="margin:10px 0 4px">Informasi Kontak</div>
            <table style="font-size:9.5px">
                <tr><td style="width:62px">Mail</td><td>: {{ $co['email'] }}</td></tr>
                <tr><td>Web</td><td>: {{ $co['web'] }}</td></tr>
                <tr><td style="vertical-align:top">Telp</td><td>: {{ $co['phone'] }}<br>&nbsp; {{ $co['phone_2'] }}</td></tr>
            </table>
        </td>
        <td style="vertical-align:top; font-size:10px">
            <table style="width:100%; font-size:10.5px">
                <tr><td class="right">SUB TOTAL</td><td>Rp.</td><td class="right">{{ $rp($amount) }}</td></tr>
                <tr class="bold"><td class="right">TOTAL</td><td>Rp.</td><td class="right">{{ $rp($amount) }}</td></tr>
            </table>
            <div class="center" style="margin-top:20px">
                {{ $co['city'] }}, {{ $issued->isoFormat('D MMMM YYYY') }}<br>{{ $co['name'] }}
                <div style="height:62px">@if($signature)<img src="{{ $signature }}" style="height:62px">@endif</div>
                <span class="bold">{{ $co['director'] }}</span><br>{{ $co['director_title'] }}
            </div>
        </td>
    </tr>
</table>
<div class="page-break"></div>

{{-- ═════════ 2. BAPP ═════════ --}}
<div class="stripe"></div>
@include('pdf.partials.kop')
<div class="doc-title">BERITA ACARA PENYELESAIAN PEKERJAAN</div>
<p class="para">
    Pada hari ini, <b>{{ strtoupper($pe->isoFormat('dddd')) }}</b>, tanggal <b>{{ strtoupper(Terbilang::make($pe->day)) }}</b>
    bulan <b>{{ strtoupper($pe->isoFormat('MMMM')) }}</b> tahun <b>{{ strtoupper(Terbilang::make($pe->year)) }}</b>
    ({{ $pe->format('d-m-Y') }}), kami yang bertanda tangan di bawah ini:
</p>
<div class="bold" style="font-size:10.5px; margin:10px 0 4px 14px">1. PIHAK PERTAMA (Pemilik Pekerjaan)</div>
<table class="kv" style="margin-left:14px">
    <tr><td style="width:120px">Nama Perusahaan</td><td class="bold">: {{ $customer }}</td></tr>
    <tr><td>Alamat</td><td>: {{ $company->address }}</td></tr>
    <tr><td>Representatif</td><td>: {{ $company->representative_name ?: '……………………………' }}@if($company->representative_title) ({{ $company->representative_title }})@endif</td></tr>
</table>
<div class="bold" style="font-size:10.5px; margin:12px 0 4px 14px">2. PIHAK KEDUA (Vendor/Pelaksana Kerja)</div>
<table class="kv" style="margin-left:14px">
    <tr><td style="width:120px">Nama Lengkap</td><td class="bold">: {{ $co['director'] }}</td></tr>
    <tr><td>Alamat</td><td>: {{ $co['address'] }}</td></tr>
</table>
<p class="para" style="margin-top:14px">
    Dengan ini menyatakan dan menyepakati secara bersama bahwa <b>PIHAK KEDUA</b> telah menyelesaikan dengan baik seluruh
    kewajiban pekerjaan <b>Pengangkutan Sampah</b> di area operasional <b>PIHAK PERTAMA</b> selama periode
    {{ $ps->isSameMonth($pe) ? 'bulan ' . $pe->isoFormat('MMMM YYYY') . ' ' : '' }}({{ $periodText }}).
</p>
<p class="para">
    <b>PIHAK PERTAMA</b> menyatakan menerima hasil penyelesaian pekerjaan tersebut dengan kondisi baik tanpa catatan keluhan.
    Berita Acara Penyelesaian Pekerjaan (BAPP) ini diterbitkan secara sadar, bertanggung jawab atas kebenarannya, dan dapat
    dipergunakan oleh para pihak sebagaimana mestinya sebagai bukti pemenuhan kewajiban kontrak operasional.
</p>
<table class="sign">
    <tr>
        <td style="width:50%"><b>PIHAK KEDUA</b><br><b>{{ $co['name'] }}</b></td>
        <td><b>PIHAK PERTAMA</b><br><b>{{ strtoupper($customer) }}</b></td>
    </tr>
    <tr><td class="space">@if($signature)<img src="{{ $signature }}" style="height:62px">@endif</td><td class="space"></td></tr>
    <tr>
        <td><span class="who">{{ $co['director'] }}</span><br>Vendor/Pelaksana Kerja</td>
        <td><span class="who">{{ $company->representative_name ?: '……………………………' }}</span><br>{{ $company->representative_title }}</td>
    </tr>
</table>
<div class="page-break"></div>

{{-- ═════════ 3. BERITA ACARA BERAT SAMPAH ═════════ --}}
<div class="stripe"></div>
@include('pdf.partials.kop')
<div class="doc-title" style="margin-bottom:4px; font-size:12px; color:#1e3a5f">BERITA ACARA BERAT SAMPAH</div>
<div class="doc-sub">Pelaksanaan Pemilahan &amp; Penimbangan Sampah Organik &amp; Anorganik</div>
<table class="kv">
    <tr><td style="width:100px">Hari / Tanggal</td><td>: {{ $pe->isoFormat('dddd, D MMMM YYYY') }}</td></tr>
    <tr><td>Periode Laporan</td><td>: {{ $periodText }}</td></tr>
    <tr><td>Nama Mitra</td><td>: {{ $customer }}</td></tr>
    <tr><td>Nama Vendor</td><td>: {{ $co['name'] }}</td></tr>
    <tr><td>Alamat Vendor</td><td>: {{ $co['address'] }}</td></tr>
</table>
<table class="grid blue" style="margin-top:12px">
    <tr><th style="width:7%">No</th><th>Kategori Jenis Sampah (Waste Category)</th><th style="width:21%">Waste Recycled &amp; Not Recycled (Kg)</th><th style="width:16%">Waste Recycled (Kg)</th><th style="width:16%">Waste Not Recycled (Kg)</th></tr>
    @foreach($wasteRows as $i => $w)
        <tr>
            <td class="center">{{ $i + 1 }}</td>
            <td>{{ $w['label'] }}</td>
            <td class="right">{{ $kg($w['total']) }}</td>
            <td class="right">{{ $w['recycled'] === null ? '-' : $kg($w['recycled']) }}</td>
            <td class="right">{{ $w['recycled'] === null ? '-' : $kg(max(0, $w['total'] - $w['recycled'])) }}</td>
        </tr>
    @endforeach
    <tr class="total">
        <td colspan="2" class="center">TOTAL AKUMULASI BERAT (KG)</td>
        <td class="right">{{ $kg($wasteTotal) }}</td>
        <td class="right">{{ $invoice->waste_categories ? $kg($recycledTotal) : '-' }}</td>
        <td class="right">{{ $invoice->waste_categories ? $kg($wasteTotal - $recycledTotal) : '-' }}</td>
    </tr>
</table>
<p class="para" style="margin-top:14px">Demikian berita acara ini kami buat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>
<table class="sign"><tr><td style="width:50%"></td><td>
    {{ $co['city'] }}, {{ $pe->isoFormat('D MMMM YYYY') }}<br>Dibuat oleh,<br>{{ $co['name'] }}
    <div style="height:62px">@if($signature)<img src="{{ $signature }}" style="height:62px">@endif</div>
    <span class="who">{{ $co['director'] }}</span><br>{{ $co['director_title'] }}
</td></tr></table>
<div class="page-break"></div>

{{-- ═════════ 4. LOGBOOK PENIMBANGAN ═════════ --}}
<div class="stripe"></div>
@include('pdf.partials.kop')
<div class="doc-title" style="margin:4px 0 2px"><i>LOGBOOK PENIMBANGAN</i></div>
<div class="doc-sub bold" style="margin:0 0 6px"><i>JASA PENGANGKUTAN SAMPAH</i></div>
<table class="kv bold">
    <tr><td style="width:120px"><i>PERIODE LAYANAN</i></td><td><i>: {{ $ps->format('d/m/Y') }} s.d {{ $pe->format('d/m/Y') }}</i></td></tr>
    <tr><td><i>VENDOR</i></td><td><i>: {{ $co['name'] }}</i></td></tr>
</table>
<table class="grid blue log" style="margin-top:8px">
    <tr><th style="width:7%">No</th><th>Tanggal</th><th>Jam</th><th>No. Truck</th><th>Nama Customer</th><th style="width:14%">Netto (Kg)</th></tr>
    @forelse($pickups as $i => $p)
        @php $d = Carbon::parse($p->pickup_date); @endphp
        <tr class="{{ $d->isSunday() ? 'sunday' : '' }}">
            <td class="center">{{ $i + 1 }}</td>
            <td class="center">{{ $d->format('d/m/Y') }}</td>
            <td class="center">{{ $p->updated_at?->format('H.i') ?? '-' }}</td>
            <td class="center">{{ ($p->vehicle ?? $p->cleanup?->vehicle)?->license_plate ?? '-' }}</td>
            <td class="center">{{ strtoupper($company->company_name) }}{{ $p->pickupPoint ? ' — ' . strtoupper($p->pickupPoint->name) : '' }}</td>
            <td class="right">{{ $kg($netto($p)) }}</td>
        </tr>
    @empty
        <tr><td colspan="6" class="center muted">Belum ada pengangkutan selesai pada periode ini.</td></tr>
    @endforelse
    <tr class="total"><td colspan="5" class="center">TOTAL PENIMBANGAN</td><td class="right">{{ $kg($pickups->sum($netto)) }}</td></tr>
</table>
@php $byPoint = $pickups->filter(fn ($p) => $p->pickupPoint)->groupBy(fn ($p) => $p->pickupPoint->name); @endphp
@if($byPoint->isNotEmpty())
<table class="grid blue log" style="margin-top:8px">
    <tr><th>Titik Penjemputan</th><th style="width:14%">Ritase</th><th style="width:14%">Trashbag</th><th style="width:14%">Netto (Kg)</th></tr>
    @foreach($byPoint as $name => $rows)
        <tr>
            <td>{{ strtoupper($name) }}</td>
            <td class="center">{{ $rows->count() }}</td>
            <td class="center">{{ (int) $rows->sum('trash_bag_count') }}</td>
            <td class="right">{{ $kg($rows->sum($netto)) }}</td>
        </tr>
    @endforeach
</table>
@endif
<table class="sign" style="margin-top:8px"><tr><td style="width:50%"></td><td>
    {{ $co['city'] }}, {{ $pe->isoFormat('D MMMM YYYY') }}<br>{{ $co['name'] }}
    <div style="height:44px">@if($signature)<img src="{{ $signature }}" style="height:44px">@endif</div>
    <span class="who">{{ $co['director'] }}</span><br>{{ $co['director_title'] }}
</td></tr></table>

{{-- ═════════ 5. DOKUMENTASI ═════════ --}}
@foreach($photos->chunk(16) as $page)
    <div class="page-break"></div>
    <div class="stripe"></div>
    @include('pdf.partials.kop')
    <div class="bold" style="font-size:11px; margin-bottom:6px">DOKUMENTASI PENGANGKUTAN · {{ strtoupper($company->company_name) }}</div>
    <table class="photos">
        @foreach($page->chunk(4) as $row)
            <tr>
                @foreach($row as $ph)
                    <td>
                        <img src="{{ $ph['src'] }}" style="{{ $ph['portrait'] ? 'height:47mm' : 'width:42mm' }}">
                        <div class="cap">{{ Carbon::parse($ph['date'])->locale('id')->isoFormat('D MMM YYYY') }}{{ !empty($ph['point']) ? ' · ' . $ph['point'] : '' }}</div>
                    </td>
                @endforeach
                @for($i = $row->count(); $i < 4; $i++)<td></td>@endfor
            </tr>
        @endforeach
    </table>
@endforeach

</body>
</html>
