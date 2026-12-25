import React, { useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    Calendar,
    Download,
    ExternalLink,
    FileText,
    Mail,
    MapPin,
    MessageSquare,
    Pencil,
    PhoneCall,
    PlusCircle,
    Receipt,
    Search,
    Truck,
    User,
    X,
} from 'lucide-react';
import CompanyLocationPickerModal from '@/Components/CompanyLocationPickerModal';
import PickupPointsCard, { PickupPoint } from '@/Components/Admin/PickupPointsCard';
import CompanyEditModal, { EditableCompany } from '@/Components/Admin/CompanyEditModal';
import Modal from '@/Components/Modal';
import { compressImage } from '@/utils/compressImage';

interface PickupItem {
    id: number;
    parent_pickup_id?: number | null;
    has_remaining_trash?: boolean;
    remaining_trash_note?: string | null;
    backup_pickups?: { id: number; status: string }[];
    pickup_date: string;
    pickup_point?: { id: number; name: string } | null;
    status: 'scheduled' | 'on_the_way' | 'completed' | 'failed' | 'missed';
    organic_weight?: number;
    anorganic_weight?: number;
    residue_weight?: number;
    trash_bag_count?: number;
    evidence_pickup_path?: string | null;
    report_emailed_at?: string | null;
    report_email_error?: string | null;
    cleanup?: {
        id: number;
        name: string;
    } | null;
}

interface Company extends EditableCompany {
    subscription_status: string;
    payment_evidence_path: string | null;
    user: {
        name: string;
        email: string;
    };
    created_at: string;
    remaining_days: number | null;
    pickups?: PickupItem[];
    pickup_points?: PickupPoint[];
}

interface Props {
    company: Company;
    operators: { id: number; name: string }[];
}

const fmtDateTime = (iso: string) =>
    new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const formatWaHref = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('62') ? digits : `62${digits}`;
    return `https://wa.me/${normalized}`;
};

/** Admin fallback when the operator app could not submit: weights, operator and optional photo. */
function CompletePickupModal({ pickup, operators, onClose }: { pickup: PickupItem; operators: Props['operators']; onClose: () => void }) {
    const { data, setData, post, processing, errors } = useForm<{
        cleanup_id: string;
        trash_bag_count: string;
        organic_weight: string;
        anorganic_weight: string;
        residue_weight: string;
        has_remaining_trash: boolean;
        remaining_trash_note: string;
        evidence_pickup_path: File | null;
    }>({
        cleanup_id: pickup.cleanup ? String(pickup.cleanup.id) : '',
        trash_bag_count: '',
        organic_weight: '',
        anorganic_weight: '',
        residue_weight: '',
        has_remaining_trash: false,
        remaining_trash_note: '',
        evidence_pickup_path: null,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/admin/pickups/${pickup.id}/complete`, { forceFormData: true, preserveScroll: true, onSuccess: onClose });
    };

    const input = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink focus:border-green-deep focus:ring-2 focus:ring-lime/50 focus:outline-none';
    const label = 'block text-xs font-semibold text-slate-600';
    const weights: [keyof typeof data, string][] = [
        ['organic_weight', 'Organik (kg)'],
        ['anorganic_weight', 'Anorganik (kg)'],
        ['residue_weight', 'Residu (kg)'],
        ['trash_bag_count', 'Trash bag'],
    ];

    return (
        <Modal show onClose={onClose} maxWidth="md">
            <form onSubmit={submit} className="p-6 space-y-4">
                <div>
                    <h3 className="text-base font-bold text-ink">Selesaikan Penjemputan Manual</h3>
                    <p className="text-xs text-slate-500 mt-1">
                        {new Date(pickup.pickup_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.
                        Laporan PDF otomatis dikirim ke email mitra setelah disimpan.
                    </p>
                </div>
                <div>
                    <label htmlFor="cleanup_id" className={label}>Operator</label>
                    <select id="cleanup_id" value={data.cleanup_id} onChange={(e) => setData('cleanup_id', e.target.value)} className={input} required>
                        <option value="">Pilih operator</option>
                        {operators.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {errors.cleanup_id && <p className="text-xs text-rose-600 mt-1">{errors.cleanup_id}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {weights.map(([key, text]) => (
                        <div key={key}>
                            <label htmlFor={key} className={label}>{text}</label>
                            <input
                                id={key}
                                type="number"
                                min="0"
                                step={key === 'trash_bag_count' ? '1' : '0.1'}
                                inputMode="decimal"
                                value={data[key] as string}
                                onChange={(e) => setData(key, e.target.value)}
                                className={`${input} tabular-nums`}
                            />
                        </div>
                    ))}
                </div>
                {errors.organic_weight && <p className="text-xs text-rose-600">{errors.organic_weight}</p>}
                <div>
                    <label htmlFor="evidence_pickup_path" className={label}>Foto bukti (opsional)</label>
                    <input
                        id="evidence_pickup_path"
                        type="file"
                        accept="image/*"
                        className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-paper file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink hover:file:bg-mint/40"
                        onChange={async (e) => setData('evidence_pickup_path', e.target.files?.[0] ? await compressImage(e.target.files[0], 1600, 1600, 0.8) : null)}
                    />
                    {errors.evidence_pickup_path && <p className="text-xs text-rose-600 mt-1">{errors.evidence_pickup_path}</p>}
                </div>
                <div className="rounded-md bg-amber-50/70 border border-amber-200 p-3 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={data.has_remaining_trash}
                            onChange={(e) => setData('has_remaining_trash', e.target.checked)}
                            className="rounded border-amber-300 text-green-deep focus:ring-lime"
                        />
                        Masih ada sisa sampah (buat tugas backup)
                    </label>
                    {data.has_remaining_trash && (
                        <input
                            type="text"
                            maxLength={500}
                            placeholder="Catatan sisa sampah (opsional)"
                            value={data.remaining_trash_note}
                            onChange={(e) => setData('remaining_trash_note', e.target.value)}
                            className="w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs text-ink focus:border-amber-500 focus:outline-none"
                        />
                    )}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="adm-btn adm-btn-outline adm-btn-sm">Batal</button>
                    <button type="submit" disabled={processing} className="adm-btn adm-btn-primary adm-btn-sm">
                        {processing ? 'Menyimpan...' : 'Simpan & Kirim Laporan'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function CreateBackupModal({ pickup, operators, onClose }: { pickup: PickupItem; operators: Props['operators']; onClose: () => void }) {
    const { data, setData, post, processing, errors } = useForm({
        cleanup_id: '',
        remaining_trash_note: pickup.remaining_trash_note || '',
    });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/admin/pickups/${pickup.id}/backup`, { preserveScroll: true, onSuccess: onClose });
    };

    return (
        <Modal show onClose={onClose} maxWidth="md">
            <form onSubmit={submit} className="p-6 space-y-4">
                <div>
                    <h3 className="text-base font-bold text-ink">Buat Tugas Backup Sisa Sampah</h3>
                    <p className="text-xs text-slate-500 mt-1">
                        Jadwal backup dibuat untuk tanggal {new Date(pickup.pickup_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.
                    </p>
                </div>
                <div>
                    <label htmlFor="backup_cleanup_id" className="block text-xs font-semibold text-slate-600">Tugaskan Operator (Opsional)</label>
                    <select
                        id="backup_cleanup_id"
                        value={data.cleanup_id}
                        onChange={(e) => setData('cleanup_id', e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink focus:border-green-deep focus:ring-2 focus:ring-lime/50 focus:outline-none"
                    >
                        <option value="">Terbuka untuk kru CleanUP manapun</option>
                        {operators.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {errors.cleanup_id && <p className="text-xs text-rose-600 mt-1">{errors.cleanup_id}</p>}
                </div>
                <div>
                    <label htmlFor="backup_note" className="block text-xs font-semibold text-slate-600">Catatan Sisa Sampah</label>
                    <textarea
                        id="backup_note"
                        rows={2}
                        maxLength={500}
                        placeholder="Misal: Masih tersisa 4 trashbag residu di area loading dock"
                        value={data.remaining_trash_note}
                        onChange={(e) => setData('remaining_trash_note', e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink focus:border-green-deep focus:ring-2 focus:ring-lime/50 focus:outline-none"
                    />
                    {errors.remaining_trash_note && <p className="text-xs text-rose-600 mt-1">{errors.remaining_trash_note}</p>}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="adm-btn adm-btn-outline adm-btn-sm">Batal</button>
                    <button type="submit" disabled={processing} className="adm-btn adm-btn-primary adm-btn-sm">
                        {processing ? 'Membuat...' : 'Buat Tugas Backup'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export default function Show({ company, operators }: Props) {
    const [isEditing, setIsEditing] = useState(false);
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const [reportMonth, setReportMonth] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; // taste-skill-ignore
    });
    const [completing, setCompleting] = useState<PickupItem | null>(null);
    const [backingUp, setBackingUp] = useState<PickupItem | null>(null);
    const [resendingId, setResendingId] = useState<number | null>(null);
    const [pickupSearch, setPickupSearch] = useState('');
    const [pickupStatusFilter, setPickupStatusFilter] = useState<'all' | PickupItem['status']>('all');

    const filteredPickups = React.useMemo(() => {
        const list = company.pickups || [];
        const q = pickupSearch.trim().toLowerCase();
        return list.filter((p) => {
            if (pickupStatusFilter !== 'all' && p.status !== pickupStatusFilter) return false;
            if (!q) return true;
            const dateStr = new Date(p.pickup_date).toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
            const hay = `${dateStr} ${p.cleanup?.name || ''} ${p.remaining_trash_note || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [company.pickups, pickupSearch, pickupStatusFilter]);

    const resend = (p: PickupItem) => {
        setResendingId(p.id);
        router.post(`/admin/pickups/${p.id}/resend-report`, {}, { preserveScroll: true, onFinish: () => setResendingId(null) });
    };

    const todayIso = new Date().toLocaleDateString('en-CA');

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'active':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Aktif
                    </span>
                );
            case 'pending':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Menunggu
                    </span>
                );
            case 'payment_uploaded':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Verifikasi Pembayaran
                    </span>
                );
            case 'rejected':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                        Ditolak
                    </span>
                );
            default:
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                        {status === 'inactive' ? 'Nonaktif' : status}
                    </span>
                );
        }
    };

    const getPlanBadge = (plan: string) => {
        const p = (plan || 'Reguler').toLowerCase();
        if (p.includes('prime') || p.includes('enterprise')) {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-green-deep text-lime">
                    {plan}
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-paper text-ink border border-slate-200">
                {plan || 'Reguler'}
            </span>
        );
    };

    return (
        <AdminLayout
            title={company.company_name}
            subtitle="Detail profil, jadwal penjemputan, dan dokumen mitra"
            activeTab="companies"
            headerAction={
                <div className="flex flex-wrap items-center gap-2">
                    <Link href={route('admin.companies.index')} className="adm-btn adm-btn-outline adm-btn-sm">
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Semua Mitra</span>
                    </Link>
                    <button type="button" onClick={() => setIsEditing(true)} className="adm-btn adm-btn-outline adm-btn-sm">
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                    </button>
                    <input
                        type="month"
                        aria-label="Bulan laporan (kosong = semua riwayat)"
                        value={reportMonth}
                        onChange={(e) => setReportMonth(e.target.value)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-ink bg-white focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                    />
                    <a
                        href={route('admin.companies.report', { company: company.id, ...(reportMonth ? { month: reportMonth } : {}) })}
                        className="adm-btn adm-btn-primary adm-btn-sm"
                    >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Unduh Laporan</span>
                    </a>
                </div>
            }
        >
            <div className="space-y-6">
                {/* Partner Identity Header */}
                <section className="bg-white rounded-md border border-slate-200/80 p-5 sm:p-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-start sm:items-center gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-md bg-green-deep text-lime flex items-center justify-center font-bold text-base shrink-0" aria-hidden="true">
                                {company.company_name.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">{company.company_name}</h2>
                                    {getStatusBadge(company.subscription_status)}
                                    {getPlanBadge(company.subscription_plan)}
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600">
                                    <span className="inline-flex items-center gap-1.5">
                                        <User className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                        <span>PIC: <strong className="font-semibold text-ink">{company.pic_name || company.user?.name || '—'}</strong></span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <Mail className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                                        <span>{company.user?.email || '—'}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 text-slate-500 text-xs">
                                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                        <span>Terdaftar {new Date(company.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                                    </span>
                                </div>
                            </div>
                        </div>

                        {company.subscription_status === 'active' && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <Link
                                    href={`${route('admin.invoices.create')}?company_id=${company.id}`}
                                    className="adm-btn adm-btn-outline adm-btn-sm"
                                >
                                    <PlusCircle className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                    <span>Buat Invoice</span>
                                </Link>
                            </div>
                        )}
                    </div>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                    {/* Left Column */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Main Details */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <Building2 className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <h3 className="text-sm font-semibold text-ink">Informasi Utama</h3>
                            </div>

                            <dl className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div>
                                    <dt className="text-xs font-medium text-slate-500">Telepon / WhatsApp</dt>
                                    <dd className="mt-1.5 flex flex-wrap items-center gap-2.5">
                                        <span className="text-sm font-semibold text-ink tabular-nums">{company.phone || '—'}</span>
                                        {company.phone && (
                                            <a
                                                href={formatWaHref(company.phone)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-paper text-green-deep border border-slate-200 hover:bg-mint/50 transition-colors"
                                                title="Hubungi PIC via WhatsApp"
                                            >
                                                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>WhatsApp</span>
                                            </a>
                                        )}
                                    </dd>
                                </div>

                                <div>
                                    <dt className="text-xs font-medium text-slate-500">Kategori Bisnis</dt>
                                    <dd className="mt-1.5 text-sm font-semibold text-ink">{company.business_category || '—'}</dd>
                                </div>

                                <div className="sm:col-span-2">
                                    <dt className="text-xs font-medium text-slate-500">Alamat Perusahaan</dt>
                                    <dd className="mt-1.5 rounded-md bg-paper border border-slate-200/70 p-3.5 text-sm text-ink leading-relaxed">
                                        {company.address || '—'}
                                    </dd>
                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50/80 border border-slate-200/70 px-3.5 py-2.5">
                                        <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                                            <MapPin className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                            <span>
                                                Koordinat GPS:{' '}
                                                {company.latitude && company.longitude ? (
                                                    <strong className="font-semibold text-ink">{company.latitude}, {company.longitude}</strong>
                                                ) : (
                                                    <span className="text-amber-700 font-medium">Belum diatur</span>
                                                )}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsPickerOpen(true)}
                                            className="adm-btn adm-btn-outline adm-btn-sm"
                                        >
                                            <MapPin className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                            <span>Atur Titik Peta</span>
                                        </button>
                                    </div>
                                </div>
                            </dl>
                        </section>

                        <PickupPointsCard companyId={company.id} companyName={company.company_name} points={company.pickup_points ?? []} />

                        {/* Schedule & Service */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <Calendar className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <h3 className="text-sm font-semibold text-ink">Jadwal &amp; Layanan</h3>
                            </div>
                            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div>
                                    <p className="text-xs font-medium text-slate-500 mb-2">Paket Berlangganan</p>
                                    {getPlanBadge(company.subscription_plan)}
                                </div>
                                <div>
                                    <p className="text-xs font-medium text-slate-500 mb-2">Hari Pengambilan Sampah</p>
                                    <div className="flex flex-wrap gap-2">
                                        {company.pickup_schedule && company.pickup_schedule.length > 0 ? (
                                            company.pickup_schedule.map((day, i) => (
                                                <span key={i} className="px-3 py-1 rounded-md text-xs font-semibold bg-paper text-ink border border-slate-200">
                                                    {day}
                                                </span>
                                            ))
                                        ) : (
                                            <span className="text-xs text-slate-500">Belum diatur</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Pickups History */}
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                    <Truck className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                    <h3 className="text-sm font-semibold text-ink">Data &amp; Riwayat Penjemputan</h3>
                                </div>
                                <span className="text-xs font-medium text-slate-500 tabular-nums">
                                    {filteredPickups.length} dari {company.pickups?.length || 0} riwayat
                                </span>
                            </div>

                            {company.pickups && company.pickups.length > 0 && (
                                <div className="px-5 py-3 bg-paper/60 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                    <div className="relative flex-1">
                                        <label htmlFor="company-pickup-search" className="sr-only">Cari riwayat penjemputan</label>
                                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                                        <input
                                            id="company-pickup-search"
                                            type="search"
                                            placeholder="Cari tanggal, operator, atau catatan..."
                                            value={pickupSearch}
                                            onChange={(e) => setPickupSearch(e.target.value)}
                                            className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 bg-white text-xs text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                                        />
                                        {pickupSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setPickupSearch('')}
                                                aria-label="Hapus pencarian penjemputan"
                                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-ink"
                                            >
                                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                                            </button>
                                        )}
                                    </div>
                                    <select
                                        aria-label="Filter status penjemputan"
                                        value={pickupStatusFilter}
                                        onChange={(e) => setPickupStatusFilter(e.target.value as any)}
                                        className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                                    >
                                        <option value="all">Semua status</option>
                                        <option value="completed">Selesai</option>
                                        <option value="on_the_way">OTW</option>
                                        <option value="scheduled">Terjadwal</option>
                                        <option value="missed">Tidak Terambil</option>
                                        <option value="failed">Gagal</option>
                                    </select>
                                </div>
                            )}

                            {company.pickups && company.pickups.length > 0 ? (
                                filteredPickups.length > 0 ? (
                                <div className="divide-y divide-slate-100">
                                    {filteredPickups.map((p) => {
                                        const isCompleted = p.status === 'completed';
                                        const isOtw = p.status === 'on_the_way';
                                        const isFailed = p.status === 'failed';
                                        const isMissed = p.status === 'missed';
                                        const totalWeight = ((p.organic_weight || 0) + (p.anorganic_weight || 0) + (p.residue_weight || 0)).toFixed(1);

                                        return (
                                            <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-sm font-semibold text-ink">
                                                            {new Date(p.pickup_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
                                                        </span>
                                                        {p.pickup_point && (
                                                            <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-paper text-ink border border-slate-200">{p.pickup_point.name}</span>
                                                        )}
                                                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                                                            isCompleted ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80' :
                                                            isOtw ? 'bg-amber-50 text-amber-800 border-amber-200/80' :
                                                            isFailed || isMissed ? 'bg-rose-50 text-rose-800 border-rose-200/80' :
                                                            'bg-sky-50 text-sky-800 border-sky-200/80'
                                                        }`}>
                                                            {isCompleted ? 'Selesai' : isOtw ? 'OTW' : isFailed ? 'Gagal' : isMissed ? 'Tidak Terambil' : 'Terjadwal'}
                                                        </span>
                                                        {p.parent_pickup_id && (
                                                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">
                                                                Backup
                                                            </span>
                                                        )}
                                                        {p.has_remaining_trash && (
                                                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">
                                                                Ada Sisa
                                                            </span>
                                                        )}
                                                    </div>

                                                    {p.remaining_trash_note && (
                                                        <p className="text-xs text-amber-800 mt-1 font-medium">
                                                            Catatan sisa: {p.remaining_trash_note}
                                                        </p>
                                                    )}

                                                    <p className="text-xs text-slate-600 mt-1">
                                                        Operator: <strong className="font-semibold text-ink">{p.cleanup?.name || 'Belum ditugaskan'}</strong>
                                                        {isCompleted && Number(totalWeight) > 0 && (
                                                            <span className="ml-2 text-green-deep font-semibold tabular-nums">&bull; {totalWeight} kg limbah</span>
                                                        )}
                                                    </p>

                                                    {isCompleted && (
                                                        <p className={`text-xs mt-1 font-medium ${
                                                            p.report_emailed_at ? 'text-emerald-700' : p.report_email_error ? 'text-rose-600' : 'text-slate-500'
                                                        }`}>
                                                            {p.report_emailed_at
                                                                ? `Email laporan terkirim ${fmtDateTime(p.report_emailed_at)}`
                                                                : p.report_email_error
                                                                    ? `Email laporan gagal: ${p.report_email_error}`
                                                                    : 'Status email laporan tidak tercatat'}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap gap-2 self-start sm:self-auto shrink-0">
                                                    {p.evidence_pickup_path && (
                                                        <a
                                                            href={`/storage/${p.evidence_pickup_path}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="adm-btn adm-btn-outline adm-btn-sm"
                                                        >
                                                            <span>Foto Bukti</span>
                                                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                                        </a>
                                                    )}
                                                    {isCompleted && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => resend(p)}
                                                                disabled={resendingId === p.id}
                                                                className="adm-btn adm-btn-outline adm-btn-sm"
                                                            >
                                                                {resendingId === p.id ? 'Mengirim...' : 'Kirim Ulang Laporan'}
                                                            </button>
                                                            {!(p.backup_pickups || []).some((b) => b.status === 'scheduled' || b.status === 'on_the_way') && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setBackingUp(p)}
                                                                    className="adm-btn adm-btn-outline adm-btn-sm"
                                                                >
                                                                    Buat Backup
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                    {(p.status === 'scheduled' || isOtw || isMissed) && p.pickup_date.slice(0, 10) <= todayIso && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setCompleting(p)}
                                                            className="adm-btn adm-btn-primary adm-btn-sm"
                                                        >
                                                            Selesaikan Manual
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                ) : (
                                    <div className="p-8 text-center space-y-2">
                                        <p className="text-xs font-medium text-slate-500">Tidak ada riwayat penjemputan yang cocok dengan filter.</p>
                                        <button
                                            type="button"
                                            onClick={() => { setPickupSearch(''); setPickupStatusFilter('all'); }}
                                            className="adm-btn adm-btn-outline adm-btn-sm"
                                        >
                                            Reset Filter
                                        </button>
                                    </div>
                                )
                            ) : (
                                <div className="p-10 text-center">
                                    <p className="text-sm font-medium text-slate-500">Belum ada riwayat penjemputan tercatat.</p>
                                </div>
                            )}
                        </section>
                    </div>

                    {/* Right Sidebar: Legal & Payment Documents */}
                    <aside className="space-y-6 lg:sticky lg:top-24">
                        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                                <FileText className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                                <h3 className="text-sm font-semibold text-ink">Dokumen Legalitas &amp; Pembayaran</h3>
                            </div>
                            <div className="p-5 space-y-3">
                                {company.payment_evidence_path ? (
                                    <a
                                        href={`/storage/${company.payment_evidence_path}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group flex items-center gap-3.5 p-3.5 bg-paper hover:bg-mint/40 rounded-md border border-slate-200/80 hover:border-green-deep/30 transition-colors"
                                    >
                                        <div className="w-10 h-10 bg-white text-green-deep border border-slate-200/80 rounded-lg flex items-center justify-center shrink-0">
                                            <Receipt className="w-5 h-5" aria-hidden="true" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-medium text-slate-500">Bukti Bayar Awal</p>
                                            <p className="text-sm font-semibold text-ink truncate">Lihat bukti pembayaran</p>
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-green-deep shrink-0" aria-hidden="true" />
                                    </a>
                                ) : (
                                    <div className="p-4 bg-slate-50/70 rounded-md border border-dashed border-slate-200 text-center">
                                        <p className="text-xs font-medium text-slate-500">Belum ada bukti pembayaran</p>
                                    </div>
                                )}

                                {company.signed_mou_path ? (
                                    <a
                                        href={`/storage/${company.signed_mou_path}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group flex items-center gap-3.5 p-3.5 bg-paper hover:bg-mint/40 rounded-md border border-slate-200/80 hover:border-green-deep/30 transition-colors"
                                    >
                                        <div className="w-10 h-10 bg-white text-green-deep border border-slate-200/80 rounded-lg flex items-center justify-center shrink-0">
                                            <FileText className="w-5 h-5" aria-hidden="true" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-medium text-slate-500">Dokumen MOU</p>
                                            <p className="text-sm font-semibold text-ink truncate">MOU Ditandatangani (PDF)</p>
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-green-deep shrink-0" aria-hidden="true" />
                                    </a>
                                ) : (
                                    <div className="p-4 bg-slate-50/70 rounded-md border border-dashed border-slate-200 text-center">
                                        <p className="text-xs font-medium text-slate-500">Belum ada dokumen MOU</p>
                                    </div>
                                )}

                                {company.phone && (
                                    <div className="pt-2 border-t border-slate-100">
                                        <a
                                            href={formatWaHref(company.phone)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="adm-btn adm-btn-outline adm-btn-sm w-full"
                                        >
                                            <PhoneCall className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                            <span>Hubungi PIC via WhatsApp</span>
                                        </a>
                                    </div>
                                )}
                            </div>
                        </section>
                    </aside>
                </div>
            </div>

            <CompanyLocationPickerModal
                isOpen={isPickerOpen}
                onClose={() => setIsPickerOpen(false)}
                companyId={company.id}
                companyName={company.company_name}
                initialLat={company.latitude}
                initialLng={company.longitude}
                onSaved={(nLat, nLng) => {
                    company.latitude = nLat;
                    company.longitude = nLng;
                    router.reload({ only: ['company'] });
                }}
            />
            {isEditing && <CompanyEditModal company={company} onClose={() => setIsEditing(false)} />}
            {completing && <CompletePickupModal pickup={completing} operators={operators} onClose={() => setCompleting(null)} />}
            {backingUp && <CreateBackupModal pickup={backingUp} operators={operators} onClose={() => setBackingUp(null)} />}
        </AdminLayout>
    );
}
