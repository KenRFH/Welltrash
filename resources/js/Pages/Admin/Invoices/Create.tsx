import React, { useEffect, useMemo, useRef, useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    Building2,
    Calendar,
    Camera,
    Check,
    CheckCircle2,
    ChevronRight,
    ExternalLink,
    Eye,
    FileText,
    Info,
    Loader2,
    MapPin,
    MessageSquare,
    PhoneCall,
    Receipt,
    RefreshCw,
    Scale,
    Truck,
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

interface PickupSummaryRow {
    id: number;
    pickup_date: string;
    is_sunday: boolean;
    time: string;
    plate: string;
    point?: string | null;
    organic_weight: number;
    anorganic_weight: number;
    residue_weight: number;
    netto: number;
    trash_bag_count: number;
    has_photo: boolean;
    photo_url: string | null;
}

interface PickupSummaryResponse {
    pickup_count: number;
    photo_count: number;
    totals: {
        organic: number;
        anorganic: number;
        residue: number;
        total: number;
        trash_bags: number;
    };
    pickups: PickupSummaryRow[];
}

interface Props {
    companies: Company[];
    selectedCompanyId: number | null;
    nextNumber: string;
    wasteCategories: Record<string, string>;
}

type WasteRow = { total: string; recycled: string };
type StepId = 1 | 2 | 3;
type WasteMode = 'auto' | 'sorted';

const inputCls =
    'w-full h-11 px-3.5 rounded-md border border-slate-200 bg-white text-sm text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors';
const labelCls = 'block text-xs font-semibold text-slate-600 mb-1.5';
const kg = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(n);
const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

// Suggested prices per plan (admin / PR can override)
const PLAN_PRICES: Record<string, number> = {
    'Rumah Tangga (> 10km)': 1000000,
    Reguler: 2500000,
    Prime: 3200000,
    'Premium+': 5200000,
};

const STEPS: Array<{ id: StepId; label: string; hint: string }> = [
    { id: 1, label: 'Mitra & Tagihan', hint: 'Data mitra, periode, nominal' },
    { id: 2, label: 'Verifikasi Tonase', hint: 'Cek pickup & foto kru' },
    { id: 3, label: 'Preview & Terbitkan', hint: 'Pratinjau PDF sebelum cetak' },
];

function emptyWaste(wasteCategories: Record<string, string>): Record<string, WasteRow> {
    return Object.fromEntries(Object.keys(wasteCategories).map((k) => [k, { total: '', recycled: '' }]));
}

function toMonthRange(offsetMonths: number): { start: string; end: string } {
    const base = new Date();
    const target = new Date(base.getFullYear(), base.getMonth() + offsetMonths, 1);
    const y = target.getFullYear();
    const m = target.getMonth();
    const lastDay = new Date(y, m + 1, 0).getDate();
    return {
        start: `${y}-${pad2(m + 1)}-01`,
        end: `${y}-${pad2(m + 1)}-${pad2(lastDay)}`,
    };
}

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
        waste: emptyWaste(wasteCategories),
    });

    const [step, setStep] = useState<StepId>(1);
    const [stepError, setStepError] = useState<string | null>(null);
    const [wasteMode, setWasteMode] = useState<WasteMode>('auto');
    const [verifyTab, setVerifyTab] = useState<'logbook' | 'photos'>('logbook');

    // Pickup summary state for Step 2 & Step 3
    const [summary, setSummary] = useState<PickupSummaryResponse | null>(null);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [summaryError, setSummaryError] = useState<string | null>(null);

    // Real PDF preview state for Step 3
    const [previewTab, setPreviewTab] = useState<'pdf' | 'summary'>('pdf');
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [pdfLoading, setPdfLoading] = useState(false);
    const [pdfError, setPdfError] = useState<string | null>(null);
    const pdfUrlRef = useRef<string | null>(null);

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

    // Default periode bulan berjalan & jatuh tempo +14 hari
    useEffect(() => {
        const now = new Date();
        const current = toMonthRange(0);
        const due = new Date(now);
        due.setDate(due.getDate() + 14);
        const dueStr = `${due.getFullYear()}-${pad2(due.getMonth() + 1)}-${pad2(due.getDate())}`;

        setData((prev) => ({
            ...prev,
            period_start: prev.period_start || current.start,
            period_end: prev.period_end || current.end,
            due_date: prev.due_date || dueStr,
        }));
    }, []);

    useEffect(() => {
        if (data.due_date && data.wa_enabled) {
            setData('wa_send_at', `${data.due_date}T08:00`);
        }
    }, [data.due_date, data.wa_enabled]);

    // Ambil data penjemputan real-time setiap mitra atau periode berubah
    useEffect(() => {
        if (!data.company_id || !data.period_start || !data.period_end) {
            setSummary(null);
            return;
        }
        if (data.period_end < data.period_start) {
            setSummary(null);
            return;
        }

        let cancelled = false;
        setSummaryLoading(true);
        setSummaryError(null);

        axios
            .get<PickupSummaryResponse>(route('admin.invoices.pickupSummary'), {
                params: {
                    company_id: data.company_id,
                    period_start: data.period_start,
                    period_end: data.period_end,
                },
            })
            .then((res) => {
                if (!cancelled) {
                    setSummary(res.data);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setSummaryError('Gagal memuat data penjemputan periode ini.');
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setSummaryLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [data.company_id, data.period_start, data.period_end]);

    // Arahkan otomatis ke step relevan jika server mengembalikan error validasi setelah submit
    useEffect(() => {
        const keys = Object.keys(errors);
        if (keys.length === 0) return;
        if (keys.some((k) => k.startsWith('waste.'))) {
            setWasteMode('sorted');
            setStep(2);
            return;
        }
        if (keys.some((k) => ['company_id', 'period_start', 'period_end', 'due_date', 'invoice_number', 'amount', 'legal_name'].includes(k))) {
            setStep(1);
        }
    }, [errors]);

    // Bersihkan object URL saat keluar halaman
    useEffect(() => {
        return () => {
            if (pdfUrlRef.current) {
                URL.revokeObjectURL(pdfUrlRef.current);
            }
        };
    }, []);

    const toggleWa = (checked: boolean) => {
        setData((prev) => ({
            ...prev,
            wa_enabled: checked,
            wa_send_at: checked ? (prev.due_date ? `${prev.due_date}T08:00` : prev.wa_send_at) : '',
        }));
    };

    const handleWasteModeChange = (mode: WasteMode) => {
        setWasteMode(mode);
        if (mode === 'auto') {
            setData('waste', emptyWaste(wasteCategories));
        }
    };

    const copyCrewWeightsToSorted = () => {
        if (!summary) return;
        const next = emptyWaste(wasteCategories);
        if (summary.totals.organic > 0) {
            next.organic = { total: String(summary.totals.organic), recycled: String(summary.totals.organic) };
        }
        if (summary.totals.anorganic > 0) {
            next.plastic = { total: String(summary.totals.anorganic), recycled: String(summary.totals.anorganic) };
        }
        if (summary.totals.residue > 0) {
            next.residue = { total: String(summary.totals.residue), recycled: '0' };
        }
        setData('waste', next);
    };

    const validateStep1 = (): string | null => {
        if (!data.company_id) return 'Pilih perusahaan mitra terlebih dahulu.';
        if (!data.period_start || !data.period_end) return 'Tentukan tanggal awal dan akhir periode.';
        if (data.period_end < data.period_start) return 'Akhir periode tidak boleh lebih awal dari awal periode.';
        if (!data.due_date) return 'Tentukan tanggal jatuh tempo invoice.';
        if (!data.invoice_number) return 'Nomor invoice wajib diisi.';
        if (!data.amount || Number(data.amount) < 0) return 'Total tagihan wajib diisi dengan nominal yang valid.';
        if (data.wa_enabled && !data.wa_send_at) return 'Tentukan tanggal & jam kirim WhatsApp.';
        return null;
    };

    const validateStep2 = (): string | null => {
        if (wasteMode === 'sorted') {
            for (const [key, label] of Object.entries(wasteCategories)) {
                const row = data.waste[key];
                if (!row?.total) continue;
                if ((Number(row.recycled) || 0) > (Number(row.total) || 0)) {
                    return `${label}: berat didaur ulang melebihi total.`;
                }
            }
        }
        return null;
    };

    const loadPdfPreview = async () => {
        setPdfLoading(true);
        setPdfError(null);

        try {
            const payload = {
                ...data,
                waste: wasteMode === 'auto' ? {} : data.waste,
            };
            const response = await axios.post(route('admin.invoices.preview'), payload, {
                responseType: 'blob',
                headers: { Accept: 'application/pdf, application/json' },
            });

            const blob = new Blob([response.data], { type: 'application/pdf' });
            const nextUrl = URL.createObjectURL(blob);
            if (pdfUrlRef.current) {
                URL.revokeObjectURL(pdfUrlRef.current);
            }
            pdfUrlRef.current = nextUrl;
            setPdfUrl(nextUrl);
        } catch (error: any) {
            const msg = error?.response?.data?.message;
            setPdfError(msg || 'Gagal merender pratinjau PDF. Pastikan seluruh isian wajib sudah benar.');
        } finally {
            setPdfLoading(false);
        }
    };

    const goToStep = (target: StepId) => {
        setStepError(null);
        if (target > 1) {
            const msg1 = validateStep1();
            if (msg1) {
                setStep(1);
                setStepError(msg1);
                return;
            }
        }
        if (target > 2) {
            const msg2 = validateStep2();
            if (msg2) {
                setStep(2);
                setStepError(msg2);
                return;
            }
            setStep(3);
            void loadPdfPreview();
            return;
        }
        setStep(target);
    };

    const handlePublish = () => {
        // Hanya terbitkan ke server jika sudah berada di Step 3 dan bukan sedang memuat preview
        if (step !== 3 || processing || pdfLoading) {
            return;
        }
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

    const photosList = useMemo(
        () => (summary?.pickups ?? []).filter((p) => p.has_photo && p.photo_url),
        [summary]
    );

    const canSubmit = !processing && Boolean(data.company_id && data.amount && data.invoice_number);
    const suggestedPrice = selectedCompany ? PLAN_PRICES[selectedCompany.subscription_plan] : undefined;
    const tonnageMismatch =
        wasteMode === 'sorted' &&
        wasteTotal > 0 &&
        summary !== null &&
        Math.abs(wasteTotal - summary.totals.total) > 0.5;

    return (
        <AdminLayout
            title="Buat Invoice Baru"
            subtitle="Alur terstruktur untuk memastikan data penjemputan, tonase, dan PDF sesuai sebelum dicetak"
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

                {/* Stepper */}
                <div className="bg-white rounded-md border border-slate-200/80 p-3 sm:p-4">
                    <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {STEPS.map((s) => {
                            const isActive = step === s.id;
                            const isDone = step > s.id;
                            return (
                                <li key={s.id}>
                                    <button
                                        type="button"
                                        onClick={() => goToStep(s.id)}
                                        className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors flex items-center gap-3 ${
                                            isActive
                                                ? 'bg-green-deep border-green-deep text-white'
                                                : isDone
                                                ? 'bg-paper border-emerald-200 text-ink hover:border-green-deep/40'
                                                : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100/70'
                                        }`}
                                    >
                                        <span
                                            className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                                                isActive
                                                    ? 'bg-lime text-green-deep'
                                                    : isDone
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-white border border-slate-200 text-slate-500'
                                            }`}
                                        >
                                            {isDone ? <Check className="w-3.5 h-3.5" /> : s.id}
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block text-xs font-semibold truncate">{s.label}</span>
                                            <span className={`block text-[11px] truncate ${isActive ? 'text-white/75' : 'text-slate-500'}`}>
                                                {s.hint}
                                            </span>
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                </div>

                {(err.general || stepError) && (
                    <div role="alert" className="bg-rose-50 border border-rose-200 rounded-md p-4 text-sm text-rose-800 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                            <p className="font-semibold">{err.general ? 'Gagal Membuat Invoice' : 'Periksa Isian Langkah Ini'}</p>
                            <p className="text-rose-700 mt-0.5">{err.general || stepError}</p>
                        </div>
                    </div>
                )}

                <form onSubmit={(e) => e.preventDefault()} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
                    {/* Left Column: Active Step Content */}
                    <div className="space-y-6 min-w-0">
                        {/* ═════════ STEP 1: MITRA, PERIODE & TAGIHAN ═════════ */}
                        {step === 1 && (
                            <>
                                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                                    <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                        <Building2 className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                        <h2 className="text-sm font-semibold text-ink">1. Mitra &amp; Legalitas BAPP</h2>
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
                                            <div className="p-4 rounded-md bg-paper border border-slate-200/80 space-y-3">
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
                                                        Nama Badan Hukum (Kepada Yth di Invoice)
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
                                            </div>
                                        )}
                                    </div>
                                </section>

                                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                                    <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            <Calendar className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                            <h2 className="text-sm font-semibold text-ink">2. Periode Penjemputan &amp; Jatuh Tempo</h2>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const r = toMonthRange(-1);
                                                    setData((p) => ({ ...p, period_start: r.start, period_end: r.end }));
                                                }}
                                                className="px-2.5 py-1 rounded-md border border-slate-200 bg-paper hover:border-green-deep/40 text-xs font-medium text-ink transition-colors"
                                            >
                                                Bulan Lalu
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const r = toMonthRange(0);
                                                    setData((p) => ({ ...p, period_start: r.start, period_end: r.end }));
                                                }}
                                                className="px-2.5 py-1 rounded-md border border-slate-200 bg-paper hover:border-green-deep/40 text-xs font-medium text-ink transition-colors"
                                            >
                                                Bulan Ini
                                            </button>
                                        </div>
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

                                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                                    <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                        <Receipt className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                        <h2 className="text-sm font-semibold text-ink">3. Rincian Tagihan &amp; Jadwal WhatsApp</h2>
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
                                                rows={2}
                                                placeholder="Catatan tambahan yang akan muncul di PDF invoice..."
                                                className="w-full px-3.5 py-2.5 rounded-md border border-slate-200 bg-white text-sm text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors"
                                            />
                                            {errors.notes && <p className="text-rose-600 text-xs mt-1">{errors.notes}</p>}
                                        </div>

                                        <div className="pt-3 border-t border-slate-100 space-y-3">
                                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                                                <MessageSquare className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                                <span>Pengiriman WhatsApp Otomatis</span>
                                            </div>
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
                                                <span className={`text-sm font-medium ${data.wa_enabled ? 'text-green-deep font-semibold' : 'text-slate-600'}`}>
                                                    {data.wa_enabled ? 'Aktif — kirim otomatis sesuai jadwal' : 'Nonaktif — kirim manual setelah invoice terbit'}
                                                </span>
                                            </label>

                                            {data.wa_enabled && (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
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
                                                        <div className="flex items-center gap-3 bg-paper border border-slate-200/80 rounded-md px-4 py-2.5">
                                                            <PhoneCall className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                                            <div className="min-w-0">
                                                                <p className="text-xs text-slate-500">Penerima WhatsApp</p>
                                                                <p className="text-sm font-semibold text-ink truncate">{selectedCompany.pic_name}</p>
                                                                <p className="text-xs text-slate-600 tabular-nums">{selectedCompany.phone}</p>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </section>
                            </>
                        )}

                        {/* ═════════ STEP 2: VERIFIKASI DATA PENJEMPUTAN & TONASE ═════════ */}
                        {step === 2 && (
                            <>
                                {/* KPI Summary of Real Crew Pickups */}
                                <section className="bg-white rounded-md border border-slate-200/80 p-5 space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                                                <Truck className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                                <span>Data Penjemputan Terverifikasi ({selectedCompany?.company_name})</span>
                                            </h2>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Diambil otomatis dari laporan kru CleanUP periode {formatShortDate(data.period_start)} – {formatShortDate(data.period_end)}.
                                            </p>
                                        </div>
                                    </div>

                                    {summaryLoading ? (
                                        <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                                            <Loader2 className="w-4 h-4 animate-spin text-green-deep" />
                                            <span>Mengambil data penjemputan dan bukti foto...</span>
                                        </div>
                                    ) : summaryError ? (
                                        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">{summaryError}</div>
                                    ) : summary ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                            <div className="p-3.5 rounded-md bg-paper border border-slate-200/80">
                                                <p className="text-xs text-slate-500">Penjemputan Selesai</p>
                                                <p className="text-xl font-bold text-ink tabular-nums mt-0.5">{summary.pickup_count}x</p>
                                            </div>
                                            <div className="p-3.5 rounded-md bg-paper border border-slate-200/80">
                                                <p className="text-xs text-slate-500">Bukti Foto Terlampir</p>
                                                <p className="text-xl font-bold text-green-deep tabular-nums mt-0.5">{summary.photo_count} foto</p>
                                            </div>
                                            <div className="p-3.5 rounded-md bg-paper border border-slate-200/80">
                                                <p className="text-xs text-slate-500">Total Tonase Kru</p>
                                                <p className="text-xl font-bold text-ink tabular-nums mt-0.5">{kg(summary.totals.total)} kg</p>
                                            </div>
                                            <div className="p-3.5 rounded-md bg-paper border border-slate-200/80">
                                                <p className="text-xs text-slate-500">Total Trashbag</p>
                                                <p className="text-xl font-bold text-ink tabular-nums mt-0.5">{summary.totals.trash_bags} ktg</p>
                                            </div>
                                        </div>
                                    ) : null}
                                </section>

                                {/* Tonase Source Selection (prevents accidental manual input!) */}
                                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                                    <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                        <Scale className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                        <div>
                                            <h2 className="text-sm font-semibold text-ink">Sumber Data Berita Acara Berat Sampah</h2>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Secara default sistem langsung memakai berat timbangan dari kru CleanUP agar PR tidak perlu mengisi angka manual.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="p-5 space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <button
                                                type="button"
                                                onClick={() => handleWasteModeChange('auto')}
                                                className={`text-left p-4 rounded-md border transition-colors ${
                                                    wasteMode === 'auto'
                                                        ? 'border-green-deep bg-paper ring-1 ring-green-deep/20'
                                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-sm font-semibold text-ink">Otomatis dari Data Kru</span>
                                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-green-deep text-lime">
                                                        Direkomendasikan
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-600 mt-1">
                                                    Menggunakan angka Organik, Anorganik, dan Residu asli hasil timbang di lapangan (read-only).
                                                </p>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => handleWasteModeChange('sorted')}
                                                className={`text-left p-4 rounded-md border transition-colors ${
                                                    wasteMode === 'sorted'
                                                        ? 'border-green-deep bg-paper ring-1 ring-green-deep/20'
                                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-sm font-semibold text-ink">Rincian Sortir 7 Kategori</span>
                                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                                        Opsional
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-600 mt-1">
                                                    Gunakan hanya jika ada rekap sortir terperinci (Plastik, Kertas, Kaca, Logam, Cairan) dari Farm.
                                                </p>
                                            </button>
                                        </div>

                                        {wasteMode === 'auto' && summary && (
                                            <div className="rounded-md border border-slate-200 overflow-hidden">
                                                <table className="w-full text-sm text-left">
                                                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                                                        <tr>
                                                            <th className="px-4 py-2.5">Kategori Data Lapangan</th>
                                                            <th className="px-4 py-2.5 text-right">Total Tercatat (kg)</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100 tabular-nums">
                                                        <tr>
                                                            <td className="px-4 py-2.5 font-medium text-ink">Organik</td>
                                                            <td className="px-4 py-2.5 text-right font-semibold text-ink">{kg(summary.totals.organic)} kg</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="px-4 py-2.5 font-medium text-ink">Anorganik</td>
                                                            <td className="px-4 py-2.5 text-right font-semibold text-ink">{kg(summary.totals.anorganic)} kg</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="px-4 py-2.5 font-medium text-ink">Residu</td>
                                                            <td className="px-4 py-2.5 text-right font-semibold text-ink">{kg(summary.totals.residue)} kg</td>
                                                        </tr>
                                                    </tbody>
                                                    <tfoot className="bg-paper border-t border-slate-200 font-semibold text-ink tabular-nums">
                                                        <tr>
                                                            <td className="px-4 py-2.5">Total Akumulasi Berat</td>
                                                            <td className="px-4 py-2.5 text-right">{kg(summary.totals.total)} kg</td>
                                                        </tr>
                                                    </tfoot>
                                                </table>
                                            </div>
                                        )}

                                        {wasteMode === 'sorted' && (
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 text-xs">
                                                    <span className="text-slate-600">
                                                        Total penjemputan kru pada periode ini: <strong className="text-ink tabular-nums">{summary ? `${kg(summary.totals.total)} kg` : '—'}</strong>
                                                    </span>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={copyCrewWeightsToSorted}
                                                            disabled={!summary || summary.totals.total <= 0}
                                                            className="font-semibold text-green-deep hover:underline disabled:opacity-40"
                                                        >
                                                            Isi awal dari data kru
                                                        </button>
                                                        <span className="text-slate-300">|</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleWasteModeChange('auto')}
                                                            className="font-medium text-slate-600 hover:text-ink"
                                                        >
                                                            Reset ke otomatis
                                                        </button>
                                                    </div>
                                                </div>

                                                {tonnageMismatch && (
                                                    <div className="flex items-start gap-2.5 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
                                                        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                                                        <span>
                                                            Total input sortir ({kg(wasteTotal)} kg) berbeda dengan total timbangan logbook kru ({kg(summary!.totals.total)} kg). Pastikan angka sudah sesuai rekap pemilahan Farm.
                                                        </span>
                                                    </div>
                                                )}

                                                <div className="overflow-x-auto border border-slate-200 rounded-md">
                                                    <table className="w-full text-sm text-left">
                                                        <thead>
                                                            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                                                                <th className="px-4 py-2.5">Kategori</th>
                                                                <th className="px-3 py-2.5">Total (kg)</th>
                                                                <th className="px-3 py-2.5">Didaur ulang (kg)</th>
                                                                <th className="px-4 py-2.5 text-right">Tidak didaur ulang</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {Object.entries(wasteCategories).map(([key, label]) => {
                                                                const w = data.waste[key];
                                                                const rest = (Number(w.total) || 0) - (Number(w.recycled) || 0);
                                                                return (
                                                                    <tr key={key} className="hover:bg-paper/40 transition-colors">
                                                                        <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">{label}</td>
                                                                        <td className="px-3 py-2">
                                                                            <input
                                                                                type="number"
                                                                                min="0"
                                                                                step="0.1"
                                                                                inputMode="decimal"
                                                                                aria-label={`${label} total kg`}
                                                                                value={w.total}
                                                                                onChange={(e) => setWaste(key, 'total', e.target.value)}
                                                                                placeholder="0"
                                                                                className="w-28 h-9 px-3 rounded-md border border-slate-200 bg-white text-sm text-right tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                                                                            />
                                                                        </td>
                                                                        <td className="px-3 py-2">
                                                                            <input
                                                                                type="number"
                                                                                min="0"
                                                                                step="0.1"
                                                                                inputMode="decimal"
                                                                                aria-label={`${label} didaur ulang kg`}
                                                                                value={w.recycled}
                                                                                onChange={(e) => setWaste(key, 'recycled', e.target.value)}
                                                                                placeholder="0"
                                                                                className="w-28 h-9 px-3 rounded-md border border-slate-200 bg-white text-sm text-right tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                                                                            />
                                                                            {err[`waste.${key}.recycled`] && (
                                                                                <p className="text-rose-600 text-xs mt-1">{err[`waste.${key}.recycled`]}</p>
                                                                            )}
                                                                        </td>
                                                                        <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${rest < 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                                                                            {w.total ? `${kg(rest)} kg` : '—'}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                        <tfoot>
                                                            <tr className="bg-paper border-t border-slate-200 font-semibold text-ink tabular-nums">
                                                                <td className="px-4 py-2.5">Total</td>
                                                                <td className="px-3 py-2.5">{kg(wasteTotal)} kg</td>
                                                                <td className="px-3 py-2.5">{kg(recycledTotal)} kg</td>
                                                                <td className="px-4 py-2.5 text-right">{kg(wasteTotal - recycledTotal)} kg</td>
                                                            </tr>
                                                        </tfoot>
                                                    </table>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </section>

                                {/* Logbook & Photo Grid Verification */}
                                {summary && (
                                    <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                                        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                                            <div className="adm-seg">
                                                <button
                                                    type="button"
                                                    onClick={() => setVerifyTab('logbook')}
                                                    className={`adm-seg-item ${verifyTab === 'logbook' ? 'adm-seg-active' : ''}`}
                                                >
                                                    Logbook Penimbangan ({summary.pickup_count})
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setVerifyTab('photos')}
                                                    className={`adm-seg-item ${verifyTab === 'photos' ? 'adm-seg-active' : ''}`}
                                                >
                                                    Bukti Foto ({summary.photo_count})
                                                </button>
                                            </div>
                                            <span className="text-xs text-slate-500">
                                                Otomatis masuk ke halaman 4 &amp; 5+ PDF
                                            </span>
                                        </div>

                                        {verifyTab === 'logbook' ? (
                                            <div className="overflow-x-auto max-h-80">
                                                <table className="w-full text-xs text-left">
                                                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                                                        <tr>
                                                            <th className="px-4 py-2.5">No</th>
                                                            <th className="px-3 py-2.5">Tanggal</th>
                                                            <th className="px-3 py-2.5">Jam</th>
                                                            <th className="px-3 py-2.5">No. Truk</th>
                                                            <th className="px-3 py-2.5 text-right">Organik</th>
                                                            <th className="px-3 py-2.5 text-right">Anorganik</th>
                                                            <th className="px-3 py-2.5 text-right">Residu</th>
                                                            <th className="px-3 py-2.5 text-right">Netto (kg)</th>
                                                            <th className="px-4 py-2.5 text-center">Foto</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100 tabular-nums">
                                                        {summary.pickups.length === 0 ? (
                                                            <tr>
                                                                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                                                                    Belum ada penjemputan berstatus selesai pada periode ini.
                                                                </td>
                                                            </tr>
                                                        ) : (
                                                            summary.pickups.map((p, idx) => (
                                                                <tr key={p.id} className={p.is_sunday ? 'bg-amber-50/70' : ''}>
                                                                    <td className="px-4 py-2 text-slate-500">{idx + 1}</td>
                                                                    <td className="px-3 py-2 font-medium text-ink">
                                                                        {p.pickup_date}
                                                                        {p.point && <span className="block text-xs font-normal text-slate-500">{p.point}</span>}
                                                                    </td>
                                                                    <td className="px-3 py-2 text-slate-600">{p.time}</td>
                                                                    <td className="px-3 py-2 font-medium text-slate-700">{p.plate}</td>
                                                                    <td className="px-3 py-2 text-right">{kg(p.organic_weight)}</td>
                                                                    <td className="px-3 py-2 text-right">{kg(p.anorganic_weight)}</td>
                                                                    <td className="px-3 py-2 text-right">{kg(p.residue_weight)}</td>
                                                                    <td className="px-3 py-2 text-right font-semibold text-ink">{kg(p.netto)}</td>
                                                                    <td className="px-4 py-2 text-center">
                                                                        {p.has_photo ? (
                                                                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                                                                                Ada
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-slate-400">—</span>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <div className="p-4">
                                                {photosList.length === 0 ? (
                                                    <p className="text-xs text-slate-500 text-center py-6">
                                                        Belum ada foto bukti penjemputan pada periode ini.
                                                    </p>
                                                ) : (
                                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                        {photosList.map((ph) => (
                                                            <a
                                                                key={ph.id}
                                                                href={ph.photo_url!}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="group block rounded-md border border-slate-200 overflow-hidden bg-slate-50"
                                                            >
                                                                <img
                                                                    src={ph.photo_url!}
                                                                    alt={`Bukti ${ph.pickup_date}`}
                                                                    className="w-full h-28 object-cover group-hover:opacity-90 transition-opacity"
                                                                />
                                                                <div className="px-2.5 py-1.5 bg-white border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                                                                    <span className="font-medium text-ink">{ph.pickup_date}</span>
                                                                    <span>{ph.plate}</span>
                                                                </div>
                                                            </a>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </section>
                                )}
                            </>
                        )}

                        {/* ═════════ STEP 3: PREVIEW LAPORAN PDF SEBELUM TERBIT ═════════ */}
                        {step === 3 && (
                            <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                                <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <Eye className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                        <div>
                                            <h2 className="text-sm font-semibold text-ink">Preview Laporan Lengkap Sebelum Dicetak</h2>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Periksa Invoice, BAPP, Berita Acara Berat, Logbook, dan Grid Foto sebelum menekan Terbitkan.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className="adm-seg">
                                            <button
                                                type="button"
                                                onClick={() => setPreviewTab('pdf')}
                                                className={`adm-seg-item ${previewTab === 'pdf' ? 'adm-seg-active' : ''}`}
                                            >
                                                Dokumen PDF
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setPreviewTab('summary')}
                                                className={`adm-seg-item ${previewTab === 'summary' ? 'adm-seg-active' : ''}`}
                                            >
                                                Ringkasan &amp; Foto
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => void loadPdfPreview()}
                                            disabled={pdfLoading}
                                            className="adm-btn adm-btn-outline adm-btn-sm"
                                        >
                                            <RefreshCw className={`w-3.5 h-3.5 ${pdfLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                                            <span>Muat Ulang</span>
                                        </button>
                                        {pdfUrl && (
                                            <a
                                                href={pdfUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="adm-btn adm-btn-outline adm-btn-sm"
                                            >
                                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Buka Tab Baru</span>
                                            </a>
                                        )}
                                    </div>
                                </div>

                                {previewTab === 'pdf' ? (
                                    <div className="bg-slate-100 relative min-h-[680px]">
                                        {pdfLoading && (
                                            <div className="absolute inset-0 bg-white/85 z-10 flex flex-col items-center justify-center gap-2 text-sm text-slate-600">
                                                <Loader2 className="w-6 h-6 animate-spin text-green-deep" />
                                                <span className="font-medium">Merender pratinjau PDF lengkap (termasuk foto bukti)...</span>
                                            </div>
                                        )}
                                        {pdfError ? (
                                            <div className="p-8 text-center space-y-3">
                                                <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
                                                <p className="text-sm font-medium text-rose-700">{pdfError}</p>
                                                <button type="button" onClick={() => void loadPdfPreview()} className="adm-btn adm-btn-outline adm-btn-sm">
                                                    Coba Render Lagi
                                                </button>
                                            </div>
                                        ) : pdfUrl ? (
                                            <iframe
                                                src={pdfUrl}
                                                title="Preview Invoice & Laporan Lengkap PDF"
                                                className="w-full h-[760px] border-0 bg-slate-100"
                                            />
                                        ) : null}
                                    </div>
                                ) : (
                                    <div className="p-5 sm:p-6 space-y-5 text-sm">
                                        <div className="grid sm:grid-cols-2 gap-4 p-4 rounded-md bg-paper border border-slate-200/80">
                                            <div>
                                                <p className="text-xs text-slate-500">Kepada Yth (Invoice &amp; BAPP)</p>
                                                <p className="font-semibold text-ink mt-0.5">{data.legal_name || selectedCompany?.company_name}</p>
                                                {selectedCompany && data.legal_name && data.legal_name !== selectedCompany.company_name && (
                                                    <p className="text-xs text-slate-600">({selectedCompany.company_name})</p>
                                                )}
                                                <p className="text-xs text-slate-600 mt-1">
                                                    Representatif: {data.representative_name || '—'} {data.representative_title ? `(${data.representative_title})` : ''}
                                                </p>
                                            </div>
                                            <div className="sm:text-right">
                                                <p className="text-xs text-slate-500">Invoice #{data.invoice_number}</p>
                                                <p className="text-lg font-bold text-green-deep tabular-nums mt-0.5">{formatRupiah(data.amount)}</p>
                                                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                                                    {summary?.pickup_count ?? 0} penjemputan · {summary?.photo_count ?? 0} foto bukti
                                                </p>
                                            </div>
                                        </div>

                                        <div>
                                            <h3 className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
                                                <Camera className="w-3.5 h-3.5 text-green-deep" />
                                                <span>Foto Bukti Penjemputan yang Akan Dilampirkan ({photosList.length})</span>
                                            </h3>
                                            {photosList.length === 0 ? (
                                                <p className="text-xs text-slate-500 py-4 bg-slate-50 rounded-md text-center">
                                                    Tidak ada foto bukti pada periode ini.
                                                </p>
                                            ) : (
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    {photosList.map((ph) => (
                                                        <div key={ph.id} className="rounded-md border border-slate-200 overflow-hidden bg-slate-50">
                                                            <img src={ph.photo_url!} alt={`Foto ${ph.pickup_date}`} className="w-full h-24 object-cover" />
                                                            <div className="px-2 py-1 bg-white text-[11px] text-slate-600 flex justify-between tabular-nums">
                                                                <span>{ph.pickup_date}</span>
                                                                <span>{kg(ph.netto)} kg</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </section>
                        )}

                        {/* Wizard Footer Navigation */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            {step === 1 ? (
                                <Link href={route('admin.invoices.index')} className="adm-btn adm-btn-outline">
                                    Batal
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => goToStep((step - 1) as StepId)}
                                    className="adm-btn adm-btn-outline"
                                >
                                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                                    <span>Sebelumnya</span>
                                </button>
                            )}

                            {step < 3 ? (
                                <button
                                    key="wizard-next-btn"
                                    type="button"
                                    onClick={() => goToStep((step + 1) as StepId)}
                                    className="adm-btn adm-btn-primary"
                                >
                                    <span>{step === 1 ? 'Lanjut: Verifikasi Tonase' : 'Lanjut: Preview Laporan PDF'}</span>
                                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                                </button>
                            ) : (
                                <button
                                    key="wizard-publish-btn"
                                    type="button"
                                    onClick={handlePublish}
                                    disabled={!canSubmit || pdfLoading}
                                    className="adm-btn adm-btn-primary xl:hidden"
                                >
                                    {processing ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                            <span>Menyimpan Invoice...</span>
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                            <span>Terbitkan &amp; Simpan PDF</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Right Column: Sticky Live Summary */}
                    <aside className="xl:sticky xl:top-24 space-y-4">
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100">
                                <h2 className="text-sm font-semibold text-ink">Ringkasan Invoice</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Langkah {step} dari 3</p>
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
                                        <dt className="text-xs text-slate-500">Data Penjemputan</dt>
                                        <dd className="text-xs font-medium text-ink text-right tabular-nums">
                                            {summaryLoading
                                                ? 'Memuat...'
                                                : summary
                                                ? `${summary.pickup_count}x · ${summary.photo_count} foto`
                                                : '—'}
                                        </dd>
                                    </div>
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Berita Acara Berat</dt>
                                        <dd className="text-xs font-medium text-ink text-right tabular-nums">
                                            {wasteMode === 'sorted' && wasteTotal > 0
                                                ? `Sortir manual (${kg(wasteTotal)} kg)`
                                                : summary
                                                ? `Otomatis kru (${kg(summary.totals.total)} kg)`
                                                : 'Otomatis dari kru'}
                                        </dd>
                                    </div>
                                    <div className="py-2.5 flex items-start justify-between gap-3">
                                        <dt className="text-xs text-slate-500">Jatuh Tempo</dt>
                                        <dd className="text-xs font-medium text-ink text-right tabular-nums">
                                            {formatShortDate(data.due_date)}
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
                                    {step < 3 ? (
                                        <button
                                            key="sidebar-next-btn"
                                            type="button"
                                            onClick={() => goToStep((step + 1) as StepId)}
                                            className="adm-btn adm-btn-primary w-full"
                                        >
                                            <span>{step === 1 ? 'Lanjut ke Verifikasi' : 'Lanjut ke Preview PDF'}</span>
                                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                                        </button>
                                    ) : (
                                        <button
                                            key="sidebar-publish-btn"
                                            type="button"
                                            onClick={handlePublish}
                                            disabled={!canSubmit || pdfLoading}
                                            className="adm-btn adm-btn-primary w-full"
                                        >
                                            {processing ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                                    <span>Menyimpan Invoice...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <FileText className="w-4 h-4" aria-hidden="true" />
                                                    <span>Terbitkan &amp; Simpan PDF</span>
                                                </>
                                            )}
                                        </button>
                                    )}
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
