import React, { useState, useMemo } from 'react';
import StatCard from '@/Components/Admin/StatCard';
import { MeterList, CHART } from '@/Components/Admin/Charts';
import AdminLayout from '@/Layouts/AdminLayout';
import CompanyEditModal, { EditableCompany } from '@/Components/Admin/CompanyEditModal';
import { Link } from '@inertiajs/react';
import {
    Building2,
    CheckCircle2,
    Clock,
    AlertCircle,
    Search,
    PlusCircle,
    FileText,
    Power,
    Pencil,
    PhoneCall,
    ArrowUpRight,
    X,
} from 'lucide-react';

// Plans in their natural order (smallest service level first), not alphabetical.
const PLAN_ORDER = ['Reguler', 'Prime', 'Premium+'];

interface Company extends EditableCompany {
    subscription_status: string;
    remaining_days: number | null;
    user?: {
        name: string;
        email: string;
    } | null;
}

interface Props {
    companies: Company[];
}

export default function Index({ companies }: Props) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [planFilter, setPlanFilter] = useState<string>('all');
    const [editing, setEditing] = useState<Company | null>(null);

    const totalCompanies = companies.length;
    const activeCompanies = useMemo(() => companies.filter((c) => c.subscription_status === 'active').length, [companies]);
    const pendingActivation = useMemo(() => companies.filter((c) => ['payment_uploaded', 'pending'].includes(c.subscription_status)).length, [companies]);
    const inactiveCompanies = useMemo(() => companies.filter((c) => ['inactive', 'rejected'].includes(c.subscription_status)).length, [companies]);
    const activeRate = totalCompanies > 0 ? Math.round((activeCompanies / totalCompanies) * 100) : 0;

    const planCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        companies.forEach((c) => {
            const plan = c.subscription_plan || 'Reguler';
            counts[plan] = (counts[plan] || 0) + 1;
        });
        return counts;
    }, [companies]);

    const uniquePlans = useMemo(() => Object.keys(planCounts).sort(), [planCounts]);

    const statusCounts = useMemo(() => {
        const counts: Record<string, number> = {
            active: 0,
            payment_uploaded: 0,
            pending: 0,
            inactive: 0,
            rejected: 0,
            approved: 0,
        };
        companies.forEach((c) => {
            if (counts[c.subscription_status] !== undefined) {
                counts[c.subscription_status]++;
            }
        });
        return counts;
    }, [companies]);

    const filteredCompanies = useMemo(() => {
        return companies.filter((c) => {
            const q = searchQuery.toLowerCase();
            const matchesSearch =
                c.company_name.toLowerCase().includes(q) ||
                (c.user?.name && c.user.name.toLowerCase().includes(q)) ||
                (c.user?.email && c.user.email.toLowerCase().includes(q)) ||
                (c.pic_name && c.pic_name.toLowerCase().includes(q)) ||
                (c.phone && c.phone.includes(searchQuery));

            const matchesStatus = statusFilter === 'all' || c.subscription_status === statusFilter;
            const matchesPlan = planFilter === 'all' || (c.subscription_plan || 'Reguler') === planFilter;

            return matchesSearch && matchesStatus && matchesPlan;
        });
    }, [companies, searchQuery, statusFilter, planFilter]);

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
            case 'rejected':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                        Ditolak
                    </span>
                );
            case 'approved':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />
                        Disetujui
                    </span>
                );
            case 'payment_uploaded':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Verifikasi Pembayaran
                    </span>
                );
            case 'inactive':
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                        Nonaktif
                    </span>
                );
            default:
                return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        {status}
                    </span>
                );
        }
    };

    const getPlanBadge = (plan: string) => {
        const p = (plan || 'Reguler').toLowerCase();
        if (p.includes('prime') || p.includes('enterprise')) {
            return (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-green-deep text-lime">
                    {plan}
                </span>
            );
        }
        if (p.includes('premium')) {
            return (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-lime/30 text-green-deep border border-green-deep/15">
                    {plan}
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                {plan || 'Reguler'}
            </span>
        );
    };

    const formatWaHref = (phone: string) => {
        const digits = phone.replace(/\D/g, '');
        const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('62') ? digits : `62${digits}`;
        return `https://wa.me/${normalized}`;
    };

    return (
        <AdminLayout
            title="Semua Mitra"
            subtitle="Direktori dan status operasional seluruh perusahaan mitra WellTrash"
            activeTab="companies"
            headerAction={
                <Link href={route('admin.invoices.create')} className="adm-btn adm-btn-primary">
                    <PlusCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Buat Invoice Baru</span>
                </Link>
            }
        >
            <div className="space-y-6">
                {/* 1. Metric Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <StatCard
                        index={0}
                        tone="brand"
                        icon={Building2}
                        label="Total mitra"
                        value={totalCompanies}
                        unit="entitas"
                        note={<><span className="font-semibold text-lime">{activeRate}%</span><span>berlangganan aktif</span></>}
                    />
                    <StatCard
                        index={1}
                        tone="ok"
                        icon={CheckCircle2}
                        label="Mitra aktif"
                        value={activeCompanies}
                        unit="mitra"
                        note={<span>Jadwal rutin terintegrasi</span>}
                    />
                    <StatCard
                        index={2}
                        tone="warn"
                        icon={Clock}
                        label="Perlu tindakan"
                        value={pendingActivation}
                        unit="mitra"
                        note={pendingActivation > 0 ? <span className="font-semibold text-amber-700">Verifikasi &amp; aktivasi segera</span> : <span>Semua mitra terverifikasi</span>}
                    />
                    <StatCard
                        index={3}
                        tone="neutral"
                        icon={AlertCircle}
                        label="Nonaktif / ditolak"
                        value={inactiveCompanies}
                        unit="entitas"
                        note={<span>Bisa diaktifkan kembali sewaktu-waktu</span>}
                    />
                </div>

                {/* 2. Distribution */}
                <section className="bg-white rounded-md p-5 sm:p-6 border border-slate-200/80">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
                        <div>
                            <h2 className="text-base font-semibold text-ink tracking-tight">Sebaran mitra</h2>
                            <p className="text-xs text-slate-500 mt-0.5">Jumlah mitra per status dan per paket. Klik baris paket untuk menyaring daftar.</p>
                        </div>
                        <span className="text-sm text-slate-600">
                            Dari <span className="font-semibold text-ink tabular-nums">{totalCompanies}</span> mitra
                        </span>
                    </div>
                    <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
                        <div>
                            <h3 className="mb-3 text-sm font-semibold text-slate-700">Status</h3>
                            <MeterList
                                label="Mitra per status"
                                unit="mitra"
                                total={totalCompanies}
                                rows={[
                                    { label: 'Aktif', value: activeCompanies, color: CHART.green },
                                    { label: 'Verifikasi pembayaran', value: statusCounts.payment_uploaded, color: CHART.blue },
                                    { label: 'Menunggu', value: statusCounts.pending, color: CHART.amber },
                                    { label: 'Nonaktif / ditolak', value: inactiveCompanies, color: CHART.gray },
                                ]}
                            />
                        </div>
                        <div>
                            <h3 className="mb-3 text-sm font-semibold text-slate-700">Paket langganan</h3>
                            <MeterList
                                label="Mitra per paket langganan"
                                unit="mitra"
                                total={totalCompanies}
                                rows={[...uniquePlans]
                                    .sort((a, b) => (PLAN_ORDER.indexOf(a) + 1 || 99) - (PLAN_ORDER.indexOf(b) + 1 || 99))
                                    .map((plan) => ({
                                        label: plan,
                                        value: planCounts[plan],
                                        onClick: () => setPlanFilter(planFilter === plan ? 'all' : plan),
                                        active: planFilter === plan,
                                    }))}
                            />
                        </div>
                    </div>
                </section>

                {/* 3. Search & Filter Bar */}
                <search className="bg-white rounded-md p-4 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <label htmlFor="company-search" className="sr-only">Cari mitra</label>
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                            id="company-search"
                            type="search"
                            placeholder="Cari nama perusahaan, PIC, email, atau telepon..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 pl-9 pr-9 rounded-lg bg-slate-50 border border-slate-200 text-sm text-ink placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Hapus pencarian"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-ink rounded"
                            >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {planFilter !== 'all' && (
                            <button
                                type="button"
                                onClick={() => setPlanFilter('all')}
                                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-paper border border-green-deep/20 text-xs font-semibold text-green-deep hover:bg-mint/60 transition-colors"
                            >
                                <span>Paket: {planFilter}</span>
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        )}
                        <div className="adm-seg" role="group" aria-label="Filter status mitra">
                            {([
                                ['all', 'Semua', totalCompanies],
                                ['active', 'Aktif', activeCompanies],
                                ['payment_uploaded', 'Verifikasi', statusCounts.payment_uploaded],
                                ['inactive', 'Nonaktif', inactiveCompanies],
                            ] as const).map(([key, label, count]) => (
                                <button key={key} type="button" onClick={() => setStatusFilter(key)} aria-pressed={statusFilter === key} className="adm-seg-item">
                                    {label} <span className="adm-seg-count">{count}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </search>

                {/* 4. Companies Directory */}
                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-semibold text-ink">Daftar Mitra Terdaftar</h2>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                Menampilkan {filteredCompanies.length} dari {totalCompanies} perusahaan mitra
                            </p>
                        </div>
                    </div>

                    {filteredCompanies.length === 0 ? (
                        <div className="p-14 text-center">
                            <div className="w-11 h-11 bg-paper rounded-lg flex items-center justify-center mx-auto mb-3 text-slate-500 border border-slate-200/80">
                                <Building2 className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <h3 className="text-sm font-semibold text-ink">Tidak ada perusahaan ditemukan</h3>
                            <p className="text-xs text-slate-500 mt-1">
                                Ubah kata kunci pencarian atau sesuaikan filter status dan paket di atas.
                            </p>
                            {(searchQuery || statusFilter !== 'all' || planFilter !== 'all') && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearchQuery('');
                                        setStatusFilter('all');
                                        setPlanFilter('all');
                                    }}
                                    className="mt-4 adm-btn adm-btn-outline adm-btn-sm"
                                >
                                    Reset Semua Filter
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table */}
                            <div className="hidden lg:block overflow-x-auto">
                                <table className="min-w-full divide-y divide-slate-100 text-left">
                                    <thead>
                                        <tr className="bg-slate-50/80 border-b border-slate-100">
                                            <th className="px-5 py-3.5">Perusahaan &amp; PIC</th>
                                            <th className="px-5 py-3.5">Paket Langganan</th>
                                            <th className="px-5 py-3.5">Status</th>
                                            <th className="px-5 py-3.5">Kontak</th>
                                            <th className="px-5 py-3.5 text-right">Tindakan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredCompanies.map((company) => (
                                            <tr key={company.id} className="hover:bg-paper/60 transition-colors group">
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-9 h-9 rounded-md bg-paper text-green-deep border border-slate-200/80 flex items-center justify-center font-bold text-xs shrink-0" aria-hidden="true">
                                                            {company.company_name.substring(0, 2).toUpperCase()}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={route('admin.companies.show', company.id)}
                                                                className="font-semibold text-ink group-hover:text-green-deep transition-colors block truncate"
                                                            >
                                                                {company.company_name}
                                                            </Link>
                                                            <div className="text-xs text-slate-500 mt-0.5 truncate">
                                                                PIC: <span className="text-slate-700 font-medium">{company.pic_name || company.user?.name || '—'}</span>
                                                                {company.user?.email ? ` · ${company.user.email}` : ''}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    {getPlanBadge(company.subscription_plan)}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    {getStatusBadge(company.subscription_status)}
                                                </td>
                                                <td className="px-5 py-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                                                    {company.phone ? (
                                                        <a
                                                            href={formatWaHref(company.phone)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 text-slate-700 hover:text-green-deep font-medium transition-colors"
                                                            title="Buka WhatsApp PIC"
                                                        >
                                                            <PhoneCall className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                                            <span>{company.phone}</span>
                                                        </a>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        {company.subscription_status === 'payment_uploaded' && (
                                                            <Link
                                                                href={route('admin.companies.activate', company.id)}
                                                                method="patch"
                                                                as="button"
                                                                preserveScroll
                                                                className="adm-btn adm-btn-sm border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white"
                                                            >
                                                                Verifikasi &amp; Aktifkan
                                                            </Link>
                                                        )}

                                                        {(company.subscription_status === 'active' || company.subscription_status === 'inactive') && (
                                                            <Link
                                                                href={route('admin.companies.toggleStatus', company.id)}
                                                                method="patch"
                                                                as="button"
                                                                preserveScroll
                                                                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${
                                                                    company.subscription_status === 'active'
                                                                        ? 'text-rose-600 border-slate-200 hover:bg-rose-50 hover:border-rose-200'
                                                                        : 'text-emerald-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-200'
                                                                }`}
                                                                title={company.subscription_status === 'active' ? 'Nonaktifkan Mitra' : 'Aktifkan Mitra'}
                                                                aria-label={company.subscription_status === 'active' ? `Nonaktifkan ${company.company_name}` : `Aktifkan ${company.company_name}`}
                                                            >
                                                                <Power className="w-3.5 h-3.5" aria-hidden="true" />
                                                            </Link>
                                                        )}

                                                        {company.subscription_status === 'active' && (
                                                            <Link
                                                                href={`${route('admin.invoices.create')}?company_id=${company.id}`}
                                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-green-deep hover:bg-paper hover:border-green-deep/30 transition-colors"
                                                                title="Buat Tagihan Invoice"
                                                                aria-label={`Buat invoice untuk ${company.company_name}`}
                                                            >
                                                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                                            </Link>
                                                        )}

                                                        <button type="button" onClick={() => setEditing(company)} className="adm-btn adm-btn-outline adm-btn-sm" aria-label={`Edit ${company.company_name}`}>
                                                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                                            <span>Edit</span>
                                                        </button>

                                                        <Link
                                                            href={route('admin.companies.show', company.id)}
                                                            className="adm-btn adm-btn-outline adm-btn-sm"
                                                        >
                                                            <span>Detail</span>
                                                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile List */}
                            <div className="lg:hidden divide-y divide-slate-100">
                                {filteredCompanies.map((company) => (
                                    <div key={company.id} className="p-4 sm:p-5">
                                        <div className="flex items-start justify-between gap-3 mb-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-10 h-10 rounded-md bg-paper text-green-deep border border-slate-200/80 flex items-center justify-center font-bold text-xs shrink-0" aria-hidden="true">
                                                    {company.company_name.substring(0, 2).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className="font-semibold text-ink text-sm truncate">{company.company_name}</h3>
                                                    <p className="text-xs text-slate-500 truncate mt-0.5">
                                                        PIC: {company.pic_name || company.user?.name || '—'}
                                                    </p>
                                                </div>
                                            </div>
                                            {getStatusBadge(company.subscription_status)}
                                        </div>

                                        <div className="grid grid-cols-2 gap-3 text-xs py-2.5 px-3 rounded-md bg-paper border border-slate-200/60 mb-3">
                                            <div>
                                                <span className="text-slate-500 block">Paket</span>
                                                <span className="font-semibold text-ink mt-0.5 inline-block">{company.subscription_plan || 'Reguler'}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-500 block">Telepon / WA</span>
                                                <span className="font-medium text-ink tabular-nums mt-0.5 inline-block">{company.phone || '—'}</span>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <Link
                                                href={route('admin.companies.show', company.id)}
                                                className="adm-btn adm-btn-primary adm-btn-sm flex-1"
                                            >
                                                <span>Lihat Detail Mitra</span>
                                                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                            </Link>

                                            <button type="button" onClick={() => setEditing(company)} className="adm-btn adm-btn-outline adm-btn-sm" aria-label={`Edit ${company.company_name}`}>
                                                <Pencil className="w-4 h-4" aria-hidden="true" />
                                                <span>Edit</span>
                                            </button>

                                            {company.phone && (
                                                <a
                                                    href={formatWaHref(company.phone)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="adm-btn adm-btn-outline adm-btn-sm px-2.5"
                                                    title="Hubungi WhatsApp"
                                                    aria-label={`Hubungi WhatsApp ${company.company_name}`}
                                                >
                                                    <PhoneCall className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                                </a>
                                            )}

                                            {company.subscription_status === 'active' && (
                                                <Link
                                                    href={`${route('admin.invoices.create')}?company_id=${company.id}`}
                                                    className="adm-btn adm-btn-outline adm-btn-sm px-2.5"
                                                    title="Buat Tagihan Invoice"
                                                    aria-label={`Buat invoice untuk ${company.company_name}`}
                                                >
                                                    <FileText className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </section>
            </div>
            {editing && <CompanyEditModal company={editing} onClose={() => setEditing(null)} />}
        </AdminLayout>
    );
}
