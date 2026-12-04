import React, { useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Link, router, useForm } from '@inertiajs/react';
import { MapPin, Download } from 'lucide-react';
import CompanyLocationPickerModal from '@/Components/CompanyLocationPickerModal';
import Modal from '@/Components/Modal';
import { compressImage } from '@/utils/compressImage';

interface PickupItem {
    id: number;
    parent_pickup_id?: number | null;
    has_remaining_trash?: boolean;
    remaining_trash_note?: string | null;
    backup_pickups?: { id: number; status: string }[];
    pickup_date: string;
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

interface Company {
    id: number;
    company_name: string;
    pic_name: string;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
    phone: string;
    business_category: string | null;
    subscription_plan: string;
    subscription_status: string;
    payment_evidence_path: string | null;
    signed_mou_path: string | null;
    pickup_schedule: string[] | null;
    user: {
        name: string;
        email: string;
    };
    created_at: string;
    remaining_days: number | null;
    pickups?: PickupItem[];
}

interface Props {
    company: Company;
    operators: { id: number; name: string }[];
}

const fmtDateTime = (iso: string) =>
    new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Admin fallback when the operator app could not submit: weights, operator and optional photo. */
function CompletePickupModal({ pickup, operators, onClose }: { pickup: PickupItem; operators: Props['operators']; onClose: () => void }) {
    const { data, setData, post, processing, errors } = useForm<{
        cleanup_id: string; trash_bag_count: string; organic_weight: string; anorganic_weight: string; residue_weight: string;
        has_remaining_trash: boolean; remaining_trash_note: string;
        evidence_pickup_path: File | null;
    }>({
        cleanup_id: pickup.cleanup ? String(pickup.cleanup.id) : '',
        trash_bag_count: '', organic_weight: '', anorganic_weight: '', residue_weight: '',
        has_remaining_trash: false, remaining_trash_note: '',
        evidence_pickup_path: null,
    });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/admin/pickups/${pickup.id}/complete`, { forceFormData: true, preserveScroll: true, onSuccess: onClose });
    };
    const input = 'mt-1 w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-emerald-500';
    const label = 'block text-xs font-bold text-gray-600';
    const weights: [keyof typeof data, string][] = [
        ['organic_weight', 'Organik (kg)'], ['anorganic_weight', 'Anorganik (kg)'], ['residue_weight', 'Residu (kg)'], ['trash_bag_count', 'Trash bag'],
    ];

    return (
        <Modal show onClose={onClose} maxWidth="md">
            <form onSubmit={submit} className="p-6 space-y-4">
                <div>
                    <h3 className="text-base font-black text-gray-900">Selesaikan Penjemputan Manual</h3>
                    <p className="text-xs text-gray-500 mt-1">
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
                            <input id={key} type="number" min="0" step={key === 'trash_bag_count' ? '1' : '0.1'} inputMode="decimal"
                                value={data[key] as string} onChange={(e) => setData(key, e.target.value)} className={input} />
                        </div>
                    ))}
                </div>
                {errors.organic_weight && <p className="text-xs text-rose-600">{errors.organic_weight}</p>}
                <div>
                    <label htmlFor="evidence_pickup_path" className={label}>Foto bukti (opsional)</label>
                    <input id="evidence_pickup_path" type="file" accept="image/*" className="mt-1 block w-full text-xs"
                        onChange={async (e) => setData('evidence_pickup_path', e.target.files?.[0] ? await compressImage(e.target.files[0], 1600, 1600, 0.8) : null)} />
                    {errors.evidence_pickup_path && <p className="text-xs text-rose-600 mt-1">{errors.evidence_pickup_path}</p>}
                </div>
                <div className="rounded-md bg-amber-50 border border-amber-200 p-3 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={data.has_remaining_trash}
                            onChange={(e) => setData('has_remaining_trash', e.target.checked)}
                            className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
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
                            className="w-full rounded-md border border-amber-200 px-3 py-1.5 text-xs focus:border-amber-500 focus:ring-amber-500"
                        />
                    )}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-bold text-gray-600 rounded-md hover:bg-gray-100">Batal</button>
                    <button type="submit" disabled={processing} className="px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md disabled:opacity-60">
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
                    <h3 className="text-base font-black text-gray-900">Buat Tugas Backup Sisa Sampah</h3>
                    <p className="text-xs text-gray-500 mt-1">
                        Jadwal backup dibuat untuk tanggal {new Date(pickup.pickup_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.
                    </p>
                </div>
                <div>
                    <label htmlFor="backup_cleanup_id" className="block text-xs font-bold text-gray-600">Tugaskan Operator (Opsional)</label>
                    <select id="backup_cleanup_id" value={data.cleanup_id} onChange={(e) => setData('cleanup_id', e.target.value)}
                        className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-amber-500 focus:ring-amber-500">
                        <option value="">Terbuka untuk kru CleanUP manapun</option>
                        {operators.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {errors.cleanup_id && <p className="text-xs text-rose-600 mt-1">{errors.cleanup_id}</p>}
                </div>
                <div>
                    <label htmlFor="backup_note" className="block text-xs font-bold text-gray-600">Catatan Sisa Sampah</label>
                    <textarea id="backup_note" rows={2} maxLength={500}
                        placeholder="Misal: Masih tersisa 4 trashbag residu di area loading dock"
                        value={data.remaining_trash_note} onChange={(e) => setData('remaining_trash_note', e.target.value)}
                        className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-amber-500 focus:ring-amber-500" />
                    {errors.remaining_trash_note && <p className="text-xs text-rose-600 mt-1">{errors.remaining_trash_note}</p>}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-bold text-gray-600 rounded-md hover:bg-gray-100">Batal</button>
                    <button type="submit" disabled={processing} className="px-4 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-md disabled:opacity-60">
                        {processing ? 'Membuat...' : 'Buat Tugas Backup'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export default function Show({ company, operators }: Props) {
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const [reportMonth, setReportMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
    const [completing, setCompleting] = useState<PickupItem | null>(null);
    const [backingUp, setBackingUp] = useState<PickupItem | null>(null);
    const [resendingId, setResendingId] = useState<number | null>(null);
    const resend = (p: PickupItem) => {
        setResendingId(p.id);
        router.post(`/admin/pickups/${p.id}/resend-report`, {}, { preserveScroll: true, onFinish: () => setResendingId(null) });
    };
    const todayIso = new Date().toLocaleDateString('en-CA'); // yyyy-mm-dd in local time
    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'active':
                return <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-xs font-black bg-green-50 text-green-700 border border-green-200 shadow-sm uppercase tracking-widest">Aktif</span>;
            case 'pending':
                return <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-xs font-black bg-yellow-50 text-yellow-700 border border-yellow-200 shadow-sm uppercase tracking-widest">Menunggu</span>;
            case 'rejected':
                return <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-xs font-black bg-red-50 text-red-700 border border-red-200 shadow-sm uppercase tracking-widest">Ditolak</span>;
            default:
                return <span className="inline-flex items-center px-4 py-1.5 rounded-xl text-xs font-black bg-gray-50 text-gray-700 border border-gray-200 shadow-sm uppercase tracking-widest">{status}</span>;
        }
    };

    return (
        <AdminLayout
            title={company.company_name}
            subtitle="Detail Profil Perusahaan"
            activeTab="companies"
            headerAction={
                <div className="flex items-center gap-2">
                <input
                    type="month"
                    aria-label="Bulan laporan (kosong = semua riwayat)"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                />
                <a
                    href={route('admin.companies.report', { company: company.id, ...(reportMonth ? { month: reportMonth } : {}) })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Laporan</span>
                </a>
                <Link href="/admin/companies" className="p-2 bg-white rounded-full text-gray-400 hover:text-orange-600 hover:bg-orange-50 transition-all shadow-sm border border-gray-100">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/></svg>
                </Link>
                </div>
            }
        >
            <div className="max-w-5xl mx-auto space-y-6">
                {/* Header Information Card */}
                <div className="bg-white rounded-md shadow-[0_4px_24px_rgb(0,0,0,0.04)] border border-gray-100 overflow-hidden relative group">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-orange-50 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-orange-100 transition-colors" />
                    <div className="p-8 relative z-10">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <h2 className="text-3xl font-black text-gray-900 tracking-tight mb-2">{company.company_name}</h2>
                                <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-gray-400 uppercase tracking-widest">
                                    <span className="flex items-center gap-2">
                                        <svg className="w-4 h-4 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                                        PIC: {company.pic_name}
                                    </span>
                                    <span className="flex items-center gap-2">
                                        <svg className="w-4 h-4 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                                        {company.user?.email || '-'}
                                    </span>
                                </div>
                            </div>
                            <div className="flex flex-col items-start md:items-end gap-3">
                                <div className="flex flex-col items-end gap-1.5">
                                    {getStatusBadge(company.subscription_status)}
                                </div>
                                <span className="text-[10px] font-black text-gray-300 uppercase tracking-widest">Terdaftar: {new Date(company.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Details Section */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white rounded-md p-8 shadow-[0_4px_24px_rgb(0,0,0,0.04)] border border-gray-100">
                            <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-6 pb-4 border-b border-gray-50 flex items-center gap-3">
                                <span className="w-8 h-8 bg-orange-50 text-orange-600 rounded-lg flex items-center justify-center text-xs">ℹ️</span>
                                Informasi Utama
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Telepon</p>
                                    <div className="flex items-center gap-3">
                                        <p className="text-sm font-black text-gray-900">{company.phone}</p>
                                        {company.subscription_status === 'active' && (
                                            <a 
                                                href={`https://wa.me/${company.phone?.startsWith('0') ? '62' + company.phone.slice(1) : company.phone}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-black bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all border border-emerald-100 hover:border-emerald-600 uppercase tracking-widest"
                                                title="Hubungi PIC via WhatsApp"
                                            >
                                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                                                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                                                </svg>
                                                WA
                                            </a>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Kategori Bisnis</p>
                                    <p className="text-sm font-black text-gray-900">{company.business_category || 'N/A'}</p>
                                </div>
                                <div className="md:col-span-2">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Alamat Perusahaan</p>
                                    <div className="bg-gray-50 p-4 rounded-md border border-gray-100 text-sm font-medium text-gray-600 leading-relaxed italic">
                                        "{company.address}"
                                    </div>
                                    <div className="flex items-center justify-between mt-3 p-3 rounded-md bg-slate-50 border border-slate-100 text-xs">
                                        <div className="flex items-center gap-1.5 font-mono text-slate-600">
                                            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                            <span>
                                                GPS: {company.latitude && company.longitude ? `${company.latitude}, ${company.longitude}` : <span className="text-amber-600 font-sans italic">Belum diatur</span>}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsPickerOpen(true)}
                                            className="px-3 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                                        >
                                            <MapPin className="w-3 h-3" />
                                            <span>Atur Titik Peta</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white rounded-md p-8 shadow-[0_4px_24px_rgb(0,0,0,0.04)] border border-gray-100">
                            <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-6 pb-4 border-b border-gray-50 flex items-center gap-3">
                                <span className="w-8 h-8 bg-orange-50 text-orange-600 rounded-lg flex items-center justify-center text-xs">📅</span>
                                Jadwal & Layanan
                            </h3>
                            <div className="space-y-6">
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Paket Berlangganan</p>
                                    <span className="inline-flex items-center px-4 py-2 rounded-xl text-sm font-black bg-orange-50 text-orange-600 border border-orange-100">{company.subscription_plan}</span>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Hari Pengambilan Sampah</p>
                                    <div className="flex flex-wrap gap-2">
                                        {company.pickup_schedule && company.pickup_schedule.length > 0 ? (
                                            company.pickup_schedule.map((day, i) => (
                                                <span key={i} className="px-4 py-2 rounded-xl text-xs font-black bg-blue-50 text-blue-600 border border-blue-100">{day}</span>
                                            ))
                                        ) : (
                                            <span className="text-xs font-bold text-gray-300 italic">Belum diatur</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                        {/* Pickups History Section */}
                        <div className="bg-white rounded-md p-8 shadow-[0_4px_24px_rgb(0,0,0,0.04)] border border-gray-100">
                            <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-6 pb-4 border-b border-gray-50 flex items-center justify-between">
                                <span className="flex items-center gap-3">
                                    <span className="w-8 h-8 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center text-xs">🚚</span>
                                    Data & Riwayat Penjemputan
                                </span>
                                <span className="text-[10px] font-bold text-gray-400 normal-case">
                                    {company.pickups?.length || 0} riwayat
                                </span>
                            </h3>

                            {company.pickups && company.pickups.length > 0 ? (
                                <div className="divide-y divide-gray-100">
                                    {company.pickups.map((p) => {
                                        const isCompleted = p.status === 'completed';
                                        const isOtw = p.status === 'on_the_way';
                                        const isFailed = p.status === 'failed';
                                        const isMissed = p.status === 'missed';
                                        const totalWeight = ((p.organic_weight || 0) + (p.anorganic_weight || 0) + (p.residue_weight || 0)).toFixed(1);

                                        return (
                                            <div key={p.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-sm font-black text-gray-900">
                                                            {new Date(p.pickup_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
                                                        </span>
                                                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                                            isCompleted ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                            isOtw ? 'bg-amber-50 text-amber-700 border border-amber-200 animate-pulse' :
                                                            isFailed || isMissed ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                                                            'bg-blue-50 text-blue-700 border border-blue-200'
                                                        }`}>
                                                            {isCompleted ? 'Selesai' : isOtw ? 'OTW' : isFailed ? 'Gagal' : isMissed ? 'Tidak Terambil' : 'Terjadwal'}
                                                        </span>
                                                        {p.parent_pickup_id && (
                                                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                                                Backup
                                                            </span>
                                                        )}
                                                        {p.has_remaining_trash && (
                                                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                                                                Ada Sisa
                                                            </span>
                                                        )}
                                                    </div>
                                                    {p.remaining_trash_note && (
                                                        <p className="text-[11px] text-amber-800 mt-1 font-medium">
                                                            Catatan sisa: {p.remaining_trash_note}
                                                        </p>
                                                    )}
                                                    <p className="text-xs text-gray-500 mt-1 font-medium">
                                                        Driver: <strong className="text-gray-800">{p.cleanup?.name || 'Belum ditugaskan'}</strong>
                                                        {isCompleted && Number(totalWeight) > 0 && (
                                                            <span className="ml-2 text-emerald-700 font-bold">&bull; {totalWeight} Kg limbah</span>
                                                        )}
                                                    </p>
                                                    {isCompleted && (
                                                        <p className={`text-[11px] mt-1 font-semibold ${
                                                            p.report_emailed_at ? 'text-emerald-700' : p.report_email_error ? 'text-rose-600' : 'text-gray-400'
                                                        }`}>
                                                            {p.report_emailed_at
                                                                ? `Email laporan terkirim ${fmtDateTime(p.report_emailed_at)}`
                                                                : p.report_email_error
                                                                    ? `Email laporan gagal: ${p.report_email_error}`
                                                                    : 'Status email laporan tidak tercatat'}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap gap-2 self-start sm:self-auto">
                                                    {p.evidence_pickup_path && (
                                                        <a
                                                            href={`/storage/${p.evidence_pickup_path}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors"
                                                        >
                                                            <span>Foto Bukti</span>
                                                        </a>
                                                    )}
                                                    {isCompleted && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => resend(p)}
                                                                disabled={resendingId === p.id}
                                                                className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors disabled:opacity-60"
                                                            >
                                                                {resendingId === p.id ? 'Mengirim...' : 'Kirim Ulang Laporan'}
                                                            </button>
                                                            {!(p.backup_pickups || []).some((b) => b.status === 'scheduled' || b.status === 'on_the_way') && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setBackingUp(p)}
                                                                    className="px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-xl transition-colors"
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
                                                            className="px-3 py-1.5 text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors"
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
                                <div className="p-6 bg-gray-50/60 rounded-md border border-dashed border-gray-200 text-center">
                                    <p className="text-xs font-bold text-gray-400">Belum ada riwayat penjemputan tercatat</p>
                                </div>
                            )}
                        </div>

                    </div>

                    {/* Documents Sidebar Section */}
                    <div className="space-y-6">
                        <div className="bg-white rounded-md p-8 shadow-[0_4px_24px_rgb(0,0,0,0.04)] border border-gray-100 sticky top-28">
                            <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest mb-6 pb-4 border-b border-gray-50">Dokumen</h3>
                            <div className="space-y-4">
                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Legalitas & Pembayaran</p>
                                
                                {company.payment_evidence_path ? (
                                    <a href={`/storage/${company.payment_evidence_path}`} target="_blank" className="group block p-4 bg-gray-50 hover:bg-orange-50 rounded-md border border-gray-100 hover:border-orange-100 transition-all">
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 bg-white text-orange-600 rounded-xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest mb-0.5">Bukti Bayar</p>
                                                <p className="text-xs font-bold text-gray-900 truncate">payment_proof.jpg</p>
                                            </div>
                                        </div>
                                    </a>
                                ) : (
                                    <div className="p-4 bg-gray-50/50 rounded-md border border-dashed border-gray-200 text-center">
                                        <p className="text-[10px] font-bold text-gray-300 uppercase tracking-widest italic">Belum Ada Pembayaran</p>
                                    </div>
                                )}

                                {company.signed_mou_path ? (
                                    <a href={`/storage/${company.signed_mou_path}`} target="_blank" className="group block p-4 bg-gray-50 hover:bg-blue-50 rounded-md border border-gray-100 hover:border-blue-100 transition-all">
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 bg-white text-blue-600 rounded-xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-0.5">Dokumen MOU</p>
                                                <p className="text-xs font-bold text-gray-900 truncate">signed_mou_v1.pdf</p>
                                            </div>
                                        </div>
                                    </a>
                                ) : (
                                    <div className="p-4 bg-gray-50/50 rounded-md border border-dashed border-gray-200 text-center">
                                        <p className="text-[10px] font-bold text-gray-300 uppercase tracking-widest italic">Belum Ada MOU</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {/* Modal Pinpoint Lokasi Mitra */}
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
            {completing && <CompletePickupModal pickup={completing} operators={operators} onClose={() => setCompleting(null)} />}
            {backingUp && <CreateBackupModal pickup={backingUp} operators={operators} onClose={() => setBackingUp(null)} />}

        </AdminLayout>
    );
}
