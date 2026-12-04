import React, { useState, useEffect } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { useForm, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Building2,
    Calendar,
    ChevronRight,
    FileText,
    Loader2,
    MapPin,
    MessageSquare,
    PhoneCall,
    Receipt,
    Scale,
} from 'lucide-react';

interface Company {
    id: number;
    company_name: string;
    legal_name: string | null;
    pic_name: string;
    representative_name: string | null;
    representative_title: string | null;
    phone: string;
    address: string;
    subscription_plan: string;
}

interface Props {
    companies: Company[];
    selectedCompanyId: number | null;
    nextNumber: string;
    wasteCategories: Record<string, string>;
}

type WasteRow = { total: string; recycled: string };

const inputCls =
    'w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors';
const labelCls = 'block text-xs font-semibold text-slate-600 mb-1.5';
const kg = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(n);

// Suggested prices per plan (admin can override)
const PLAN_PRICES: Record<string, number> = {
    'Rumah Tangga (> 10km)': 1000000,
    Reguler: 2500000,
    Prime: 3200000,
    'Premium+': 5200000,
};

export default function InvoicesCreate({ companies, selectedCompanyId, nextNumber, wasteCategories }: Props) {
    const { data, setData, post, processing, errors } = useForm({
        company_id: selectedCompanyId ? String(selectedCompanyId) : '',
        period_start: '',
        period_end: '',
        due_date: '',
        amount: '',
        notes: '',
        wa_send_at: '',
        wa_enabled: false as boolean,
        invoice_number: nextNumber,
        legal_name: '',
        representative_name: '',
        representative_title: '',
        waste: Object.fromEntries(Object.keys(wasteCategories).map((k) => [k, { total: '', recycled: '' }])) as Record<string, WasteRow>,
    });

    const err = errors as Record<string, string | undefined>;
    const setWaste = (key: string, field: keyof WasteRow, value: string) =>
        setData('waste', { ...data.waste, [key]: { ...data.waste[key], [field]: value } });

    const wasteTotal = Object.values(data.waste).reduce((s, w) => s + (Number(w.total) || 0), 0);
    const recycledTotal = Object.values(data.waste).reduce((s, w) => s + (Number(w.recycled) || 0), 0);

    const [selectedCompany, setSelectedCompany] = useState<Company | null>(
        selectedCompanyId ? companies.find((c) => c.id === selectedCompanyId) ?? null : null
    );

    useEffect(() => {
        if (data.company_id) {
            const found = companies.find((c) => c.id === Number(data.company_id)) ?? null;
            setSelectedCompany(found);
            if (found) {
                setData((prev) => ({
                    ...prev,
                    amount: String(PLAN_PRICES[found.subscription_plan] ?? prev.amount ?? ''),
                    legal_name: found.legal_name ?? '',
                    representative_name: found.representative_name ?? '',
                    representative_title: found.representative_title ?? '',
                }));
            }
        } else {
            setSelectedCompany(null);
        }
    }, [data.company_id]);

    // Auto-set period to current month if empty
    useEffect(() => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0'); // taste-skill-ignore
        const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
        const due = new Date(now);
        due.setDate(due.getDate() + 14);
        const dueStr = due.toISOString().split('T')[0];

        setData((prev) => ({
            ...prev,
            period_start: prev.period_start || `${y}-${m}-01`,
            period_end: prev.period_end || `${y}-${m}-${lastDay}`,
            due_date: prev.due_date || dueStr,
        }));
    }, []);

    // Keep wa_send_at synced with due_date while WA automation is enabled
    useEffect(() => {
        if (data.due_date && data.wa_enabled) {
            setData('wa_send_at', `${data.due_date}T08:00`);
        }
    }, [data.due_date, data.wa_enabled]);

    const toggleWa = (checked: boolean) => {
        setData((prev) => ({
            ...prev,
            wa_enabled: checked,
            wa_send_at: checked ? (prev.due_date ? `${prev.due_date}T08:00` : prev.wa_send_at) : '',
        }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('admin.invoices.store'));
    };

    const formatRupiah = (val: string | number) => {
        const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/\D/g, ''));
        if (isNaN(num)) return 'Rp 0';
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);
    };

    const formatShortDate = (iso: string) => {
        if (!iso) return '—';
        return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    };

    const canSubmit = !processing && Boolean(data.company_id && data.amount && data.invoice_number);
    const suggestedPrice = selectedCompany ? PLAN_PRICES[selectedCompany.subscription_plan] : undefined;

    return (
        <AdminLayout
            title="Buat Invoice Baru"
            subtitle="Terbitkan tagihan retribusi dan Berita Acara Berat Sampah mitra"
            activeTab="invoices"
            headerAction={
                <Link href={route('admin.invoices.index')} className="adm-btn adm-btn-outline adm-btn-sm">
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Daftar Invoice</span>
                </Link>
            }
        >
            <div className="space-y-6">
                {/* Breadcrumb */}
                <nav aria-label="Navigasi halaman" className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Link href={route('admin.invoices.index')} className="hover:text-green-deep transition-colors">
                        Invoice Mitra
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span className="text-ink font-semibold">Buat Invoice Baru</span>
                </nav>

                {err.general && (
                    <div role="alert" className="bg-rose-50 border border-rose-200 rounded-md p-4 text-sm text-rose-800 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                            <p className="font-semibold">Gagal Membuat Invoice</p>
                            <p className="text-rose-700 mt-0.5">{err.general}</p>
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
                    {/* Left Column: Form Sections */}
                    <div className="space-y-6 min-w-0">
                        {/* Section 1: Partner & Legal */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <Building2 className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <h2 className="text-sm font-semibold text-ink">Mitra &amp; Legalitas</h2>
                            </div>

                            <div className="p-5 sm:p-6 space-y-5">
                                <div>
                                    <label htmlFor="inv_company" className={labelCls}>
                                        Perusahaan Mitra <span className="text-rose-600" aria-hidden="true">*</span>
                                    </label>
                                    <select
                                        id="inv_company"
                                        name="company_id"
                                        required
                                        value={data.company_id}
                                        onChange={(e) => setData('company_id', e.target.value)}
                                        aria-invalid={Boolean(errors.company_id)}
                                        className={inputCls}
                                    >
                                        <option value="">Pilih mitra aktif...</option>
                                        {companies.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.company_name} ({c.subscription_plan})
                                            </option>
                                        ))}
                                    </select>
                                    {errors.company_id && <p className="text-rose-600 text-xs mt-1">{errors.company_id}</p>}
                                </div>

                                {selectedCompany && (
                                    <div className="p-4 rounded-md bg-paper border border-slate-200/80 space-y-4">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="font-semibold text-ink">{selectedCompany.company_name}</p>
                                                <p className="text-xs text-slate-600 mt-0.5">PIC: {selectedCompany.pic_name}</p>
                                            </div>
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-green-deep text-lime">
                                                {selectedCompany.subscription_plan}
                                            </span>
                                        </div>
                                        <div className="grid sm:grid-cols-2 gap-2.5 text-xs text-slate-600 pt-2 border-t border-slate-200/70">
                                            <div className="flex items-center gap-2">
                                                <PhoneCall className="w-3.5 h-3.5 text-green-deep shrink-0" aria-hidden="true" />
                                                <span className="tabular-nums">{selectedCompany.phone || '—'}</span>
                                            </div>
                                            <div className="flex items-start gap-2">
                                                <MapPin className="w-3.5 h-3.5 text-green-deep shrink-0 mt-0.5" aria-hidden="true" />
                                                <span className="line-clamp-2">{selectedCompany.address || '—'}</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {selectedCompany && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                                        <div className="sm:col-span-3">
                                            <label htmlFor="inv_legal" className={labelCls}>
                                                Nama Badan Hukum (Kepada Yth)
                                            </label>
                                            <input
                                                id="inv_legal"
                                                type="text"
                                                value={data.legal_name}
                                                onChange={(e) => setData('legal_name', e.target.value)}
                                                placeholder={`Mis. PT. Wahana Citra Gemilang (kosong = ${selectedCompany.company_name})`}
                                                className={inputCls}
                                            />
                                            {err.legal_name && <p className="text-rose-600 text-xs mt-1">{err.legal_name}</p>}
                                        </div>
                                        <div className="sm:col-span-2">
                                            <label htmlFor="inv_rep_name" className={labelCls}>
                                                Penandatangan BAPP (Pihak Mitra)
                                            </label>
                                            <input
                                                id="inv_rep_name"
                                                type="text"
                                                value={data.representative_name}
                                                onChange={(e) => setData('representative_name', e.target.value)}
                                                placeholder="Nama lengkap penandatangan"
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label htmlFor="inv_rep_title" className={labelCls}>
                                                Jabatan
                                            </label>
                                            <input
                                                id="inv_rep_title"
                                                type="text"
                                                value={data.representative_title}
                                                onChange={(e) => setData('representative_title', e.target.value)}
                                                placeholder="Mis. Operational Manager"
                                                className={inputCls}
                                            />
                                        </div>
                                        <p className="sm:col-span-3 text-xs text-slate-500 -mt-1">
                                            Tersimpan ke data mitra sehingga terisi otomatis untuk invoice berikutnya.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Section 2: Period & Due Date */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <Calendar className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <h2 className="text-sm font-semibold text-ink">Periode &amp; Jatuh Tempo</h2>
                            </div>

                            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label htmlFor="inv_start" className={labelCls}>
                                        Awal Periode <span className="text-rose-600" aria-hidden="true">*</span>
                                    </label>
                                    <input
                                        id="inv_start"
                                        type="date"
                                        required
                                        value={data.period_start}
                                        onChange={(e) => setData('period_start', e.target.value)}
                                        aria-invalid={Boolean(errors.period_start)}
                                        className={inputCls}
                                    />
                                    {errors.period_start && <p className="text-rose-600 text-xs mt-1">{errors.period_start}</p>}
                                </div>
                                <div>
                                    <label htmlFor="inv_end" className={labelCls}>
                                        Akhir Periode <span className="text-rose-600" aria-hidden="true">*</span>
                                    </label>
                                    <input
                                        id="inv_end"
                                        type="date"
                                        required
                                        value={data.period_end}
                                        onChange={(e) => setData('period_end', e.target.value)}
                                        aria-invalid={Boolean(errors.period_end)}
                                        className={inputCls}
                                    />
                                    {errors.period_end && <p className="text-rose-600 text-xs mt-1">{errors.period_end}</p>}
                                </div>
                                <div>
                                    <label htmlFor="inv_due" className={labelCls}>
                                        Tanggal Jatuh Tempo <span className="text-rose-600" aria-hidden="true">*</span>
                                    </label>
                                    <input
                                        id="inv_due"
                                        type="date"
                                        required
                                        value={data.due_date}
                                        onChange={(e) => setData('due_date', e.target.value)}
                                        aria-invalid={Boolean(errors.due_date)}
                                        className={inputCls}
                                    />
                                    {errors.due_date && <p className="text-rose-600 text-xs mt-1">{errors.due_date}</p>}
                                </div>
                            </div>
                        </section>

                        {/* Section 3: Billing Details */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <Receipt className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <h2 className="text-sm font-semibold text-ink">Rincian Tagihan &amp; Catatan</h2>
                            </div>

                            <div className="p-5 sm:p-6 space-y-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="inv_number" className={labelCls}>
                                            Nomor Invoice <span className="text-rose-600" aria-hidden="true">*</span>
                                        </label>
                                        <input
                                            id="inv_number"
                                            type="text"
                                            inputMode="numeric"
                                            required
                                            aria-describedby="inv_number_help"
                                            aria-invalid={Boolean(err.invoice_number)}
                                            value={data.invoice_number}
                                            onChange={(e) => setData('invoice_number', e.target.value.replace(/\D/g, ''))}
                                            className={`${inputCls} font-semibold tabular-nums`}
                                        />
                                        <p id="inv_number_help" className="text-xs text-slate-500 mt-1">
                                            Lanjutan nomor urut terakhir; dapat disesuaikan dengan buku invoice.
                                        </p>
                                        {err.invoice_number && <p className="text-rose-600 text-xs mt-1">{err.invoice_number}</p>}
                                    </div>

                                    <div>
                                        <label htmlFor="inv_amount" className={labelCls}>
                                            Total Tagihan (Rp) <span className="text-rose-600" aria-hidden="true">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-semibold text-sm pointer-events-none">
                                                Rp
                                            </span>
                                            <input
                                                id="inv_amount"
                                                type="number"
                                                min="0"
                                                step="1000"
                                                required
                                                value={data.amount}
                                                onChange={(e) => setData('amount', e.target.value)}
                                                placeholder="0"
                                                aria-invalid={Boolean(errors.amount)}
                                                className={`${inputCls} pl-10 text-right font-bold tabular-nums`}
                                            />
                                        </div>
                                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="font-semibold text-green-deep tabular-nums">
                                                {data.amount ? formatRupiah(data.amount) : '—'}
                                            </span>
                                            {suggestedPrice !== undefined && (
                                                <button
                                                    type="button"
                                                    onClick={() => setData('amount', String(suggestedPrice))}
                                                    className="font-medium text-slate-600 hover:text-green-deep underline underline-offset-2"
                                                >
                                                    Pakai tarif {selectedCompany?.subscription_plan}: {formatRupiah(suggestedPrice)}
                                                </button>
                                            )}
                                        </div>
                                        {errors.amount && <p className="text-rose-600 text-xs mt-1">{errors.amount}</p>}
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="inv_notes" className={labelCls}>Catatan Invoice (Opsional)</label>
                                    <textarea
                                        id="inv_notes"
                                        value={data.notes}
                                        onChange={(e) => setData('notes', e.target.value)}
                                        rows={3}
                                        placeholder="Catatan tambahan yang akan muncul di PDF invoice..."
                                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors"
                                    />
                                    {errors.notes && <p className="text-rose-600 text-xs mt-1">{errors.notes}</p>}
                                </div>
                            </div>
                        </section>

                        {/* Section 4: Waste Categories */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <Scale className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <div>
                                    <h2 className="text-sm font-semibold text-ink">Berat Sampah per Kategori (kg)</h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Untuk Berita Acara Berat Sampah. Kosongkan semua jika memakai data penjemputan (Organik / Anorganik / Residu).
                                    </p>
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead>
                                        <tr className="bg-slate-50/80 border-b border-slate-100">
                                            <th className="px-5 py-3">Kategori</th>
                                            <th className="px-3 py-3">Total (kg)</th>
                                            <th className="px-3 py-3">Didaur ulang (kg)</th>
                                            <th className="px-5 py-3 text-right">Tidak didaur ulang</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {Object.entries(wasteCategories).map(([key, label]) => {
                                            const w = data.waste[key];
                                            const rest = (Number(w.total) || 0) - (Number(w.recycled) || 0);
                                            return (
                                                <tr key={key} className="hover:bg-paper/40 transition-colors">
                                                    <td className="px-5 py-3 font-medium text-ink whitespace-nowrap">{label}</td>
                                                    <td className="px-3 py-2.5">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="0.1"
                                                            inputMode="decimal"
                                                            aria-label={`${label} total kg`}
                                                            value={w.total}
                                                            onChange={(e) => setWaste(key, 'total', e.target.value)}
                                                            placeholder="0"
                                                            className="w-28 h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-right tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="0.1"
                                                            inputMode="decimal"
                                                            aria-label={`${label} didaur ulang kg`}
                                                            value={w.recycled}
                                                            onChange={(e) => setWaste(key, 'recycled', e.target.value)}
                                                            placeholder="0"
                                                            className="w-28 h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-right tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                                                        />
                                                        {err[`waste.${key}.recycled`] && (
                                                            <p className="text-rose-600 text-xs mt-1">{err[`waste.${key}.recycled`]}</p>
                                                        )}
                                                    </td>
                                                    <td className={`px-5 py-3 text-right font-semibold tabular-nums ${rest < 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                                                        {w.total ? `${kg(rest)} kg` : '—'}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    <tfoot>
                                        <tr className="bg-paper border-t border-slate-200 font-semibold text-ink tabular-nums">
                                            <td className="px-5 py-3">Total</td>
                                            <td className="px-3 py-3">{kg(wasteTotal)} kg</td>
                                            <td className="px-3 py-3">{kg(recycledTotal)} kg</td>
                                            <td className="px-5 py-3 text-right">{kg(wasteTotal - recycledTotal)} kg</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </section>

                        {/* Section 5: WhatsApp Automation */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <MessageSquare className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <div>
                                    <h2 className="text-sm font-semibold text-ink">Jadwal Kirim WhatsApp</h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Kirim invoice otomatis ke nomor WhatsApp PIC pada waktu yang dijadwalkan.
                                    </p>
                                </div>
                            </div>

                            <div className="p-5 sm:p-6 space-y-4">
                                <label htmlFor="wa_enabled" className="inline-flex items-center gap-3 cursor-pointer select-none">
                                    <input
                                        id="wa_enabled"
                                        type="checkbox"
                                        role="switch"
                                        checked={data.wa_enabled}
                                        onChange={(e) => toggleWa(e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <span className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-slate-200 transition-colors peer-checked:bg-green-deep peer-focus-visible:ring-2 peer-focus-visible:ring-lime peer-focus-visible:ring-offset-2">
                                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${data.wa_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                                    </span>
                                    <span className={`text-sm font-semibold ${data.wa_enabled ? 'text-green-deep' : 'text-slate-600'}`}>
                                        {data.wa_enabled ? 'Aktif — kirim otomatis sesuai jadwal' : 'Nonaktif — kirim manual setelah dibuat'}
                                    </span>
                                </label>

                                {data.wa_enabled && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                                        <div>
                                            <label htmlFor="wa_send_at" className={labelCls}>
                                                Tanggal &amp; Jam Kirim WA <span className="text-rose-600" aria-hidden="true">*</span>
                                            </label>
                                            <input
                                                id="wa_send_at"
                                                type="datetime-local"
                                                required={data.wa_enabled}
                                                value={data.wa_send_at}
                                                onChange={(e) => setData('wa_send_at', e.target.value)}
                                                className={inputCls}
                                            />
                                            {errors.wa_send_at && <p className="text-rose-600 text-xs mt-1">{errors.wa_send_at}</p>}
                                        </div>

                                        {selectedCompany && (
                                            <div className="flex items-center gap-3 bg-paper border border-slate-200/80 rounded-md px-4 py-3">
                                                <PhoneCall className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                                <div className="min-w-0">
                                                    <p className="text-xs font-medium text-slate-500">Penerima WhatsApp</p>
                                                    <p className="text-sm font-semibold text-ink truncate">{selectedCompany.pic_name}</p>
                                                    <p className="text-xs text-slate-600 tabular-nums">{selectedCompany.phone}</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Mobile Actions */}
                        <div className="xl:hidden flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                            <Link href={route('admin.invoices.index')} className="adm-btn adm-btn-outline w-full sm:w-auto">
                                Batal
                            </Link>
                            <button type="submit" disabled={!canSubmit} className="adm-btn adm-btn-primary w-full sm:w-auto">
                                {processing ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                        <span>Membuat Invoice...</span>
                                    </>
                                ) : (
                                    <>
                                        <FileText className="w-4 h-4" aria-hidden="true" />
                                        <span>Buat Invoice &amp; Generate PDF</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Right Column: Live Summary & Primary Action */}
                    <aside className="xl:sticky xl:top-24 space-y-4">
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100">
                                <h2 className="text-sm font-semibold text-ink">Ringkasan Invoice</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Pratinjau data sebelum PDF diterbitkan</p>
                            </div>

                            <div className="p-5 space-y-4">
                                <div className="rounded-md bg-green-deep p-4 text-white">
                                    <p className="text-xs font-medium text-white/75">Total Tagihan</p>
                                    <p className="text-2xl font-bold tracking-tight tabular-nums mt-1">
                                        {data.amount ? formatRupiah(data.amount) : 'Rp 0'}
                                    </p>
                                    <p className="text-xs text-lime mt-1.5 tabular-nums">
                                        No. {data.invoice_number || '—'}
                                    </p>
                                </div>

                                <dl className="divide-y divide-slate-100 text-sm">
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Mitra</dt>
                                        <dd className="text-xs font-semibold text-ink text-right">
                                            {selectedCompany ? selectedCompany.company_name : 'Belum dipilih'}
                                        </dd>
                                    </div>
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Periode</dt>
                                        <dd className="text-xs font-medium text-ink text-right tabular-nums">
                                            {formatShortDate(data.period_start)} – {formatShortDate(data.period_end)}
                                        </dd>
                                    </div>
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Jatuh Tempo</dt>
                                        <dd className="text-xs font-medium text-ink text-right tabular-nums">
                                            {formatShortDate(data.due_date)}
                                        </dd>
                                    </div>
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Berat Sampah</dt>
                                        <dd className="text-xs font-medium text-ink text-right tabular-nums">
                                            {wasteTotal > 0 ? `${kg(wasteTotal)} kg (${kg(recycledTotal)} kg daur ulang)` : 'Otomatis dari pickup'}
                                        </dd>
                                    </div>
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Kirim WhatsApp</dt>
                                        <dd className="text-xs font-medium text-ink text-right">
                                            {data.wa_enabled ? 'Dijadwalkan otomatis' : 'Manual'}
                                        </dd>
                                    </div>
                                </dl>

                                <div className="pt-2 space-y-2.5">
                                    <button type="submit" disabled={!canSubmit} className="adm-btn adm-btn-primary w-full">
                                        {processing ? (
                                            <>
                                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                                <span>Membuat Invoice...</span>
                                            </>
                                        ) : (
                                            <>
                                                <FileText className="w-4 h-4" aria-hidden="true" />
                                                <span>Buat Invoice &amp; Generate PDF</span>
                                            </>
                                        )}
                                    </button>
                                    <Link href={route('admin.invoices.index')} className="adm-btn adm-btn-outline w-full">
                                        Batal
                                    </Link>
                                </div>
                            </div>
                        </section>
                    </aside>
                </form>
            </div>
        </AdminLayout>
    );
}
