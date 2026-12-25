<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use App\Models\Invoice;
use App\Models\Company;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;

class InvoiceController extends Controller
{
    // ─── ADMIN ───────────────────────────────────────────────────────────────

    /**
     * GET /admin/invoices — daftar semua invoice
     */
    public function index(Request $request)
    {
        $query = Invoice::with('company')
            ->orderBy('created_at', 'desc');

        if ($request->filled('company_id')) {
            $query->where('company_id', $request->company_id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('wa_status')) {
            $query->where('wa_status', $request->wa_status);
        }

        $invoices = $query->paginate(5)->withQueryString();

        $companies = Company::select('id', 'company_name')
            ->where('subscription_status', 'active')
            ->orderBy('company_name')
            ->get();

        return Inertia::render('Admin/Invoices/Index', [
            'invoices'  => $invoices,
            'companies' => $companies,
            'filters'   => $request->only(['company_id', 'status', 'wa_status']),
        ]);
    }

    /**
     * GET /admin/invoices/create — form buat invoice baru
     */
    public function create(Request $request)
    {
        $companies = Company::select('id', 'company_name', 'legal_name', 'pic_name', 'representative_name', 'representative_title', 'phone', 'address', 'subscription_plan')
            ->where('subscription_status', 'active')
            ->orderBy('company_name')
            ->get();

        $selectedCompanyId = $request->query('company_id');

        return Inertia::render('Admin/Invoices/Create', [
            'companies'         => $companies,
            'selectedCompanyId' => $selectedCompanyId ? (int) $selectedCompanyId : null,
            'nextNumber'        => Invoice::generateInvoiceNumber(),
            'wasteCategories'   => Invoice::WASTE_CATEGORIES,
        ]);
    }

    /**
     * GET /admin/invoices/pickup-summary — ringkasan penjemputan & bukti foto untuk step verifikasi & preview.
     */
    public function pickupSummary(Request $request)
    {
        $request->validate([
            'company_id'   => 'required|exists:companies,id',
            'period_start' => 'required|date',
            'period_end'   => 'required|date|after_or_equal:period_start',
        ]);

        $company = $this->loadCompanyWithPickups(
            (int) $request->company_id,
            $request->period_start,
            $request->period_end
        );

        $pickups = $company->pickups->sortBy(['pickup_date', 'updated_at'])->values();
        $organic = round((float) $pickups->sum('organic_weight'), 1);
        $anorganic = round((float) $pickups->sum('anorganic_weight'), 1);
        $residue = round((float) $pickups->sum('residue_weight'), 1);
        $trashBags = (int) $pickups->sum('trash_bag_count');

        return response()->json([
            'pickup_count' => $pickups->count(),
            'photo_count'  => $pickups->filter(fn ($p) => (bool) $p->evidence_pickup_path)->count(),
            'totals'       => [
                'organic'    => $organic,
                'anorganic'  => $anorganic,
                'residue'    => $residue,
                'total'      => round($organic + $anorganic + $residue, 1),
                'trash_bags' => $trashBags,
            ],
            'pickups' => $pickups->map(fn ($p) => [
                'id'               => $p->id,
                'pickup_date'      => Carbon::parse($p->pickup_date)->format('d/m/Y'),
                'is_sunday'        => Carbon::parse($p->pickup_date)->isSunday(),
                'time'             => $p->updated_at?->format('H.i') ?? '-',
                'plate'            => ($p->vehicle ?? $p->cleanup?->vehicle)?->license_plate ?? '-',
                'point'            => $p->pickupPoint?->name,
                'organic_weight'   => round((float) ($p->organic_weight ?? 0), 1),
                'anorganic_weight' => round((float) ($p->anorganic_weight ?? 0), 1),
                'residue_weight'   => round((float) ($p->residue_weight ?? 0), 1),
                'netto'            => round((float) (($p->organic_weight ?? 0) + ($p->anorganic_weight ?? 0) + ($p->residue_weight ?? 0)), 1),
                'trash_bag_count'  => (int) ($p->trash_bag_count ?? 0),
                'has_photo'        => (bool) $p->evidence_pickup_path,
                'photo_url'        => $p->evidence_pickup_path ? '/storage/' . ltrim($p->evidence_pickup_path, '/') : null,
            ])->values(),
        ]);
    }

    /**
     * POST /admin/invoices/preview — stream PDF pratinjau sebelum invoice disimpan.
     */
    public function preview(Request $request)
    {
        $this->validateInvoicePayload($request, checkUniqueNumber: false);
        [$waste, $wasteErrors] = $this->parseWasteInput($request);
        if ($wasteErrors !== []) {
            return response()->json(['errors' => $wasteErrors, 'message' => collect($wasteErrors)->first()], 422);
        }

        $company = $this->loadCompanyWithPickups(
            (int) $request->company_id,
            $request->period_start,
            $request->period_end
        );

        // Terapkan perubahan sementara pada instance memory (tanpa menyimpan ke database).
        $previewCompany = clone $company;
        $previewCompany->setRelation('pickups', $company->pickups);
        foreach (['legal_name', 'representative_name', 'representative_title'] as $field) {
            if ($request->filled($field)) {
                $previewCompany->{$field} = $request->input($field);
            }
        }

        $previewInvoice = new Invoice([
            'company_id'       => $company->id,
            'invoice_number'   => $request->invoice_number,
            'period_start'     => $request->period_start,
            'period_end'       => $request->period_end,
            'due_date'         => $request->due_date,
            'amount'           => $request->amount,
            'status'           => 'unpaid',
            'notes'            => $request->notes,
            'waste_categories' => $waste ?: null,
        ]);
        $previewInvoice->created_at = now();

        $pdf = $this->generatePdf($previewInvoice, $previewCompany);

        return response($pdf->output(), 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'inline; filename="preview-invoice-' . preg_replace('/\D+/', '', (string) $request->invoice_number) . '.pdf"',
        ]);
    }

    /**
     * POST /admin/invoices — simpan invoice + generate PDF
     */
    public function store(Request $request)
    {
        $this->validateInvoicePayload($request, checkUniqueNumber: true);
        [$waste, $wasteErrors] = $this->parseWasteInput($request);
        if ($wasteErrors !== []) {
            return back()->withErrors($wasteErrors)->withInput();
        }

        $company = $this->loadCompanyWithPickups(
            (int) $request->company_id,
            $request->period_start,
            $request->period_end
        );

        $company->update($request->only('legal_name', 'representative_name', 'representative_title'));
        $invoiceNumber = $request->invoice_number;

        $invoice = Invoice::create([
            'company_id'     => $company->id,
            'invoice_number' => $invoiceNumber,
            'period_start'   => $request->period_start,
            'period_end'     => $request->period_end,
            'due_date'       => $request->due_date,
            'amount'         => $request->amount,
            'status'         => 'unpaid',
            'notes'          => $request->notes,
            'waste_categories' => $waste ?: null,
            'wa_send_at'     => $request->wa_send_at ?: null,
            'wa_status'      => $request->wa_send_at ? 'pending' : 'skipped',
        ]);

        try {
            // Generate PDF & simpan — gunakan nama file aman (ganti / dengan -)
            $safeFilename = str_replace('/', '-', $invoiceNumber);
            $pdf = $this->generatePdf($invoice, $company);
            // Served without login (the WhatsApp link): the random part keeps the signed PDF from being found by guessing numbers.
            $storagePath = 'invoices/' . $safeFilename . '-' . \Illuminate\Support\Str::random(20) . '.pdf';
            
            // Pastikan direktori invoices ada di storage
            if (!Storage::disk('public')->exists('invoices')) {
                Storage::disk('public')->makeDirectory('invoices');
            }

            Storage::disk('public')->put($storagePath, $pdf->output());
            $invoice->update(['pdf_path' => $storagePath]);
        } catch (\Exception $e) {
            Log::error('Gagal membuat PDF Invoice: ' . $e->getMessage(), [
                'exception' => $e,
                'invoice_id' => $invoice->id
            ]);

            // Hapus record invoice yang gagal agar data tetap bersih
            $invoice->delete();

            return back()->withErrors([
                'general' => 'Gagal membuat file PDF Invoice. Detail error: ' . $e->getMessage() . '. Silakan periksa log sistem dan pastikan folder storage memiliki izin tulis (writeable).'
            ])->withInput();
        }

        return redirect()->route('admin.invoices.index')
            ->with('success', "Invoice {$invoiceNumber} berhasil dibuat.");
    }

    /**
     * GET /admin/invoices/{invoice} — preview/download PDF (admin)
     */
    public function show(Invoice $invoice)
    {
        try {
            $invoice->load('company');
            $company = $this->loadCompanyWithPickups(
                $invoice->company_id,
                $invoice->period_start->toDateString(),
                $invoice->period_end->toDateString()
            );

            $pdf = $this->generatePdf($invoice, $company);
            // Sanitize: ganti / dengan - agar valid sebagai nama file
            $safeFilename = str_replace('/', '-', $invoice->invoice_number);
            return $pdf->stream("invoice-{$safeFilename}.pdf");
        } catch (\Exception $e) {
            Log::error('Gagal menampilkan PDF Invoice: ' . $e->getMessage());
            return response()->json([
                'error' => 'Gagal menampilkan file PDF. Detail error: ' . $e->getMessage() . '. Pastikan folder storage memiliki izin tulis (writeable).'
            ], 500);
        }
    }

    /**
     * POST /admin/invoices/{invoice}/resend-wa — kirim ulang WA
     */
    public function resendWa(Invoice $invoice)
    {
        $invoice->load('company');
        $company = $invoice->company;

        $raw   = preg_replace('/\D/', '', $company->phone ?? '');
        $phone = ltrim($raw, '0');
        if (!str_starts_with($phone, '62')) {
            $phone = '62' . $phone;
        }

        Carbon::setLocale('id');
        $periodStart = Carbon::parse($invoice->period_start)->translatedFormat('d F Y');
        $periodEnd   = Carbon::parse($invoice->period_end)->translatedFormat('d F Y');
        $dueDate     = Carbon::parse($invoice->due_date)->translatedFormat('d F Y');
        $amount      = 'Rp ' . number_format($invoice->amount, 0, ',', '.');
        $pdfUrl      = $invoice->pdf_path ? url('storage/' . $invoice->pdf_path) : null;

        $message = "Halo *{$company->pic_name}*,\n\n"
            . "Berikut kami sampaikan *Invoice Tagihan Welltrash* untuk *{$company->company_name}*.\n\n"
            . "━━━━━━━━━━━━━━━━━━━\n"
            . "📋 *No. Invoice* : {$invoice->invoice_number}\n"
            . "📅 *Periode*      : {$periodStart} – {$periodEnd}\n"
            . "💰 *Total Tagihan*: {$amount}\n"
            . "⏰ *Jatuh Tempo*  : {$dueDate}\n"
            . ($invoice->notes ? "📝 *Catatan*      : {$invoice->notes}\n" : '')
            . "━━━━━━━━━━━━━━━━━━━\n"
            . ($pdfUrl ? "\n🔗 *Download Invoice PDF*:\n{$pdfUrl}\n" : '')
            . "\nMohon segera melakukan pembayaran sebelum tanggal jatuh tempo.\n"
            . "Terima kasih atas kepercayaan Anda 🌿\n"
            . "*Tim Welltrash*";

        try {
            $response = Http::timeout(5)
                ->connectTimeout(3)
                ->withHeaders(['Authorization' => config('services.fonnte.token')])
                ->asForm()
                ->post(config('services.fonnte.url'), [
                    'target'  => $phone,
                    'message' => $message,
                ]);

            $body = $response->json();

            if ($response->successful() && ($body['status'] ?? false) === true) {
                $invoice->update(['wa_status' => 'sent', 'wa_sent_at' => now()]);
                return back()->with('success', "WhatsApp invoice {$invoice->invoice_number} berhasil dikirim ke {$company->pic_name}.");
            }

            $reason = $body['reason'] ?? $body['message'] ?? 'Unknown error';
            $invoice->update(['wa_status' => 'failed']);
            Log::error("[InvoiceWA] Resend gagal: {$invoice->invoice_number} → {$reason}");
            return back()->with('error', "Gagal kirim WA: {$reason}");

        } catch (\Exception $e) {
            $invoice->update(['wa_status' => 'failed']);
            Log::error("[InvoiceWA] Resend exception: {$e->getMessage()}");
            return back()->with('error', 'Gagal kirim WA: ' . $e->getMessage());
        }
    }

    /**
     * PATCH /admin/invoices/{invoice}/mark-paid — tandai lunas
     */
    public function markPaid(Invoice $invoice)
    {
        $invoice->update(['status' => 'paid']);
        return back()->with('success', "Invoice {$invoice->invoice_number} ditandai sebagai LUNAS.");
    }

    /**
     * DELETE /admin/invoices/{invoice} — hapus invoice
     */
    public function destroy(Invoice $invoice)
    {
        if ($invoice->pdf_path) {
            Storage::disk('public')->delete($invoice->pdf_path);
        }
        $invoiceNumber = $invoice->invoice_number;
        $invoice->delete();
        return back()->with('success', "Invoice {$invoiceNumber} berhasil dihapus.");
    }

    /**
     * GET /admin/invoices/{invoice}/whatsapp — redirect ke wa.me dengan pesan pre-filled
     */
    public function sendWhatsApp(Invoice $invoice)
    {
        $invoice->load('company');
        $company = $invoice->company;

        // Normalise phone: strip leading 0, prefix 62
        $raw   = preg_replace('/\D/', '', $company->phone ?? '');
        $phone = ltrim($raw, '0');
        if (!str_starts_with($phone, '62')) {
            $phone = '62' . $phone;
        }

        $periodStart = Carbon::parse($invoice->period_start)->translatedFormat('d F Y');
        $periodEnd   = Carbon::parse($invoice->period_end)->translatedFormat('d F Y');
        $dueDate     = Carbon::parse($invoice->due_date)->translatedFormat('d F Y');
        $amount      = 'Rp ' . number_format($invoice->amount, 0, ',', '.');

        $message = "Halo {$company->pic_name} 👋,\n\n"
            . "Berikut kami sampaikan *Invoice Tagihan Welltrash* untuk *{$company->company_name}*.\n\n"
            . "📋 *No. Invoice* : {$invoice->invoice_number}\n"
            . "📅 *Periode*      : {$periodStart} – {$periodEnd}\n"
            . "💰 *Total Tagihan*: {$amount}\n"
            . "⏰ *Jatuh Tempo*  : {$dueDate}\n"
            . ($invoice->notes ? "\n📝 *Catatan*: {$invoice->notes}\n" : '');

        // Sertakan link PDF jika file tersimpan
        if ($invoice->pdf_path) {
            $pdfUrl = url('storage/' . $invoice->pdf_path);
            $message .= "\n🔗 *Download Invoice PDF*:\n{$pdfUrl}";
        }

        $message .= "\n\nUntuk pertanyaan, hubungi kami kembali.\n"
            . "Terima kasih atas kepercayaan Anda 🙏\n"
            . "*Welltrash*";

        $url = 'https://wa.me/' . $phone . '?text=' . rawurlencode($message);

        return redirect($url);
    }

    // ─── COMPANY (MITRA) ─────────────────────────────────────────────────────

    /**
     * GET /company/invoices — daftar invoice milik mitra sendiri
     */
    public function companyInvoices()
    {
        $user    = Auth::user();
        $company = $user->company;

        if (!$company) {
            return redirect()->route('company.register');
        }

        $invoices = $company->invoices()->paginate(5);
 
        return Inertia::render('Company/Invoices', [
            'company'       => $company,
            'invoices'      => $invoices,
            'banks'         => config('company.banks'),
        ]);
    }

    /**
     * GET /company/invoices/{invoice}/download — download PDF oleh mitra
     */
    public function downloadInvoice(Invoice $invoice)
    {
        $user = Auth::user();

        // Pastikan invoice milik company yang login
        if ($invoice->company_id != $user->company?->id) {
            abort(403);
        }

        $invoice->load('company');
        $company = $this->loadCompanyWithPickups(
            $invoice->company_id,
            $invoice->period_start->toDateString(),
            $invoice->period_end->toDateString()
        );

        $pdf = $this->generatePdf($invoice, $company);
        // Sanitize: ganti / dengan - agar valid sebagai nama file download
        $safeFilename = str_replace('/', '-', $invoice->invoice_number);
        return $pdf->download("invoice-{$safeFilename}.pdf");
    }

    /**
     * POST /company/invoices/{invoice}/upload-proof — upload bukti pembayaran oleh mitra
     */
    public function uploadPaymentProof(Request $request, Invoice $invoice)
    {
        $user = Auth::user();
        Log::info('Upload payment proof controller method called', [
            'invoice_id' => $invoice->id,
            'user_id' => $user?->id,
            'company_id' => $user?->company?->id,
            'invoice_company_id' => $invoice->company_id,
            'has_file' => $request->hasFile('payment_proof'),
            'file_valid' => $request->hasFile('payment_proof') ? $request->file('payment_proof')->isValid() : false,
            'file_error' => $request->hasFile('payment_proof') ? $request->file('payment_proof')->getError() : null,
        ]);

        // Pastikan invoice milik company yang login
        if ($invoice->company_id != $user->company?->id) {
            abort(403);
        }

        // Pastikan invoice masih unpaid
        if ($invoice->status !== 'unpaid') {
            return back()->with('error', 'Invoice ini sudah lunas.');
        }

        if ($request->hasFile('payment_proof')) {
            $file = $request->file('payment_proof');
            if (!$file->isValid()) {
                return back()->withErrors([
                    'payment_proof' => 'Gagal mengunggah file. Pastikan ukuran file tidak melebihi 2MB.'
                ]);
            }
        }

        $request->validate([
            'payment_proof' => 'required|file|mimes:jpeg,png,jpg,pdf,webp,heic|max:2048',
        ], [
            'payment_proof.required' => 'Bukti pembayaran wajib diunggah.',
            'payment_proof.file' => 'Bukti pembayaran harus berupa file.',
            'payment_proof.mimes' => 'Format file harus jpeg, png, jpg, pdf, webp, atau heic.',
            'payment_proof.max' => 'Ukuran file maksimal adalah 2MB.',
        ]);

        // Hapus bukti pembayaran lama jika ada
        if ($invoice->payment_proof_path) {
            Storage::disk('public')->delete($invoice->payment_proof_path);
        }

        // Simpan file bukti transfer baru
        $path = $request->file('payment_proof')->store('invoices/proofs', 'public');

        $invoice->update([
            'payment_proof_path' => $path,
        ]);

        return back()->with('success', 'Bukti pembayaran berhasil diunggah. Menunggu verifikasi admin.');
    }

    // ─── HELPER ──────────────────────────────────────────────────────────────

    private function validateInvoicePayload(Request $request, bool $checkUniqueNumber): void
    {
        $numberRules = ['required', 'regex:/^\d+$/'];
        if ($checkUniqueNumber) {
            $numberRules[] = 'unique:invoices,invoice_number';
        }

        $request->validate([
            'company_id'           => 'required|exists:companies,id',
            'period_start'         => 'required|date',
            'period_end'           => 'required|date|after_or_equal:period_start',
            'due_date'             => 'required|date',
            'amount'               => 'required|numeric|min:0',
            'notes'                => 'nullable|string|max:1000',
            'wa_send_at'           => 'nullable|date',
            'invoice_number'       => $numberRules,
            'legal_name'           => 'nullable|string|max:255',
            'representative_name'  => 'nullable|string|max:255',
            'representative_title' => 'nullable|string|max:255',
            'waste'                => 'nullable|array',
            'waste.*.total'        => 'nullable|numeric|min:0',
            'waste.*.recycled'     => 'nullable|numeric|min:0',
        ], [
            'invoice_number.unique' => 'Nomor invoice ini sudah dipakai.',
            'invoice_number.regex'  => 'Nomor invoice berupa angka saja.',
        ]);
    }

    /**
     * Parse optional sorted-waste breakdown for Berita Acara Berat Sampah; returns [$waste, $errors].
     */
    private function parseWasteInput(Request $request): array
    {
        $waste = [];
        $errors = [];
        foreach (Invoice::WASTE_CATEGORIES as $key => $label) {
            $row = $request->input("waste.{$key}", []);
            if (($row['total'] ?? '') === '' || $row['total'] === null) {
                continue;
            }
            $total = (float) $row['total'];
            $recycled = (float) ($row['recycled'] ?? 0);
            if ($recycled > $total) {
                $errors["waste.{$key}.recycled"] = "{$label}: berat didaur ulang melebihi total.";
                continue;
            }
            $waste[$key] = ['total' => $total, 'recycled' => $recycled];
        }

        return [$waste, $errors];
    }

    private function loadCompanyWithPickups(int $companyId, string $periodStart, string $periodEnd): Company
    {
        $start = Carbon::parse($periodStart)->toDateString();
        $end = Carbon::parse($periodEnd)->toDateString();

        return Company::with(['pickups' => function ($q) use ($start, $end) {
            $q->where('status', 'completed')
              ->whereBetween('pickup_date', [$start, $end])
              ->with(['pickupPoint:id,name', 'vehicle:id,license_plate', 'cleanup:id,vehicle_id', 'cleanup.vehicle:id,license_plate'])
              ->orderBy('pickup_date')
              ->orderBy('updated_at');
        }])->findOrFail($companyId);
    }

    /**
     * The PR's monthly package for the mitra: invoice, BAPP, berita acara berat, logbook penimbangan and photos.
     * Expects $company->pickups = completed pickups in the invoice period.
     */
    private function generatePdf(Invoice $invoice, Company $company)
    {
        $pickups = $company->pickups->sortBy(['pickup_date', 'updated_at'])->values()
            ->load(['pickupPoint:id,name', 'vehicle:id,license_plate', 'cleanup:id,vehicle_id', 'cleanup.vehicle:id,license_plate']);

        $photos = $pickups->filter(fn ($p) => $p->evidence_pickup_path)
            ->map(fn ($p) => $this->photoThumb($p->evidence_pickup_path) + ['date' => $p->pickup_date, 'point' => $p->pickupPoint?->name])
            ->filter(fn ($p) => $p['src'])
            ->values();

        \Illuminate\Support\Facades\File::ensureDirectoryExists(storage_path('fonts')); // dompdf font cache (needed on hosting)

        return Pdf::loadView('pdf.invoice-lengkap', [
            'invoice' => $invoice,
            'company' => $company,
            'pickups' => $pickups,
            'photos'  => $photos,
            'co'      => config('company'),
        ])
            ->setPaper('A4', 'portrait')
            ->setOption('defaultFont', 'DejaVu Sans')
            ->setOption('enable_html5_parser', true)
            ->setOption('enable_remote', false);
    }

    /** Proof photo shrunk to ~480px JPEG: dozens of full-size phone photos would exhaust dompdf's memory. */
    private function photoThumb(string $path): array
    {
        $disk = Storage::disk('public');
        $img = $disk->exists($path) ? @imagecreatefromstring($disk->get($path)) : false;
        if (! $img) {
            return ['src' => null, 'portrait' => true];
        }
        $w = imagesx($img);
        $h = imagesy($img);
        $scale = min(1, 480 / max($w, $h));
        $thumb = imagescale($img, max(1, (int) ($w * $scale)), max(1, (int) ($h * $scale)));
        ob_start();
        imagejpeg($thumb, null, 70);

        return ['src' => 'data:image/jpeg;base64,' . base64_encode(ob_get_clean()), 'portrait' => $h >= $w];
    }
}
