import React from 'react';
import { Head, useForm, Link } from '@inertiajs/react';
import CompanyLayout from '@/Layouts/CompanyLayout';
import CompanyTrackingCard from '@/Components/CompanyTrackingCard';
import {
    Check,
    Clock,
    Truck,
    Info,
    ChevronLeft,
    ChevronRight,
    Save,
    CalendarCheck,
} from 'lucide-react';

interface Pickup {
    id: number;
    parent_pickup_id?: number | null;
    has_remaining_trash?: boolean;
    remaining_trash_note?: string | null;
    pickup_date: string;
    status: 'scheduled' | 'on_the_way' | 'completed' | 'failed' | 'missed';
    organic_weight: number | null;
    anorganic_weight: number | null;
    residue_weight: number | null;
    trash_bag_count?: number | null;
    cancellation_reason: string | null;
    pickup_point?: { id: number; name: string } | null;
}

interface Company {
    id: number;
    company_name: string;
    subscription_plan: string;
    pickup_schedule: string[];
}

interface Props {
    company: Company;
    pickups: {
        data: Pickup[];
        current_page: number;
        last_page: number;
        links: { url: string | null; label: string; active: boolean }[];
        total: number;
    };
}

const DAYS_OF_WEEK = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export default function Schedule({ company, pickups }: Props) {
    const isRestrictedPlan =
        company.subscription_plan?.includes('Rumah Tangga') ||
        company.subscription_plan === 'Reguler';
    const maxDays = isRestrictedPlan ? 5 : 7;

    const { data, setData, post, processing, errors } = useForm({
        pickup_schedule: company.pickup_schedule || [],
    });

    const toggleDay = (day: string) => {
        if (data.pickup_schedule.includes(day)) {
            setData('pickup_schedule', data.pickup_schedule.filter((d) => d !== day));
        } else {
            if (isRestrictedPlan && data.pickup_schedule.length >= 5) {
                window.dispatchEvent(
                    new CustomEvent('toast', {
                        detail: {
                            type: 'error',
                            message: `Paket ${company.subscription_plan} maksimal hanya dapat memilih 5 hari penjemputan per minggu.`,
                        },
                    })
                );
                return;
            }
            setData('pickup_schedule', [...data.pickup_schedule, day]);
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('company.schedule.update'), {
            preserveScroll: true,
        });
    };

    const formatDateIndo = (dateStr: string) => {
        try {
            return new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
            }).format(new Date(dateStr));
        } catch {
            return dateStr;
        }
    };

    return (
        <CompanyLayout
            activeTab="schedule"
            title="Jadwal & Agenda Pengambilan"
            subtitle="Atur hari rutin penjemputan sampah dan pantau jadwal agenda armada CleanUP mendatang."
            company={company}
        >
            {/* Live GPS Driver Tracking */}
            <CompanyTrackingCard />


            {/* 1. SCHEDULE CONFIGURATION CARD */}
            <section className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Hari rutin penjemputan</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Pilih hari armada CleanUP datang ke drop point Anda
                        </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-500 font-jakarta tabular-nums">
                        {data.pickup_schedule.length}/{maxDays} hari
                    </span>
                </div>

                <form onSubmit={submit} className="mt-4">
                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                        {DAYS_OF_WEEK.map((day) => {
                            const isSelected = data.pickup_schedule.includes(day);
                            return (
                                <button
                                    type="button"
                                    key={day}
                                    onClick={() => toggleDay(day)}
                                    aria-pressed={isSelected}
                                    aria-label={day}
                                    className={`h-12 sm:h-14 rounded-md border flex flex-col items-center justify-center gap-1 text-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-deep ${
                                        isSelected
                                            ? 'bg-green-deep border-green-deep text-white font-medium'
                                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                    }`}
                                >
                                    <span className="sm:hidden">{day.slice(0, 3)}</span>
                                    <span className="hidden sm:inline">{day}</span>
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-lime' : 'bg-slate-200'}`}
                                        aria-hidden
                                    />
                                </button>
                            );
                        })}
                    </div>

                    {errors.pickup_schedule && (
                        <p className="text-xs text-rose-600 bg-rose-50 p-3 rounded-md border border-rose-100 mt-3">
                            {errors.pickup_schedule}
                        </p>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 pt-4 border-t border-slate-100">
                        <p className="text-[11px] text-slate-500">
                            Perubahan berlaku mulai siklus agenda minggu berikutnya
                        </p>
                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 rounded-md bg-green-deep hover:bg-green-forest text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            <Save className="w-3.5 h-3.5" />
                            <span>{processing ? 'Menyimpan…' : 'Simpan jadwal'}</span>
                        </button>
                    </div>
                </form>
            </section>

            {/* 2. SOP PENGAMBILAN */}
            <ul className="bg-white rounded-lg border border-slate-200/80 shadow-2xs mt-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 sm:grid sm:grid-cols-3">
                {[
                    { icon: Clock, title: 'Jam operasional', body: 'Armada datang pukul 07:00–15:00 WIB pada hari terpilih' },
                    { icon: Info, title: 'Pisahkan di drop point', body: 'Siapkan wadah organik dan anorganik sebelum armada tiba' },
                    { icon: Truck, title: 'Timbang dan foto', body: 'Driver menimbang dan memotret setiap penjemputan' },
                ].map(({ icon: Icon, title, body }) => (
                    <li key={title} className="flex items-start gap-3 p-3 sm:p-4">
                        <Icon className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden />
                        <div>
                            <h4 className="text-xs font-medium text-slate-900">{title}</h4>
                            <p className="text-[11px] text-slate-500 mt-0.5">{body}</p>
                        </div>
                    </li>
                ))}
            </ul>

            {/* 3. AGENDA */}
            <section className="bg-white rounded-lg border border-slate-200/80 shadow-2xs overflow-hidden mt-4">
                <div className="px-4 py-3 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Agenda penjemputan</h3>
                        <p className="hidden sm:block text-xs text-slate-500">Jadwal armada CleanUP yang sudah direncanakan</p>
                    </div>
                    <span className="text-xs text-slate-500 font-jakarta tabular-nums">{pickups.total} agenda</span>
                </div>

                {pickups.data.length === 0 ? (
                    <div className="py-12 text-center">
                        <CalendarCheck className="w-6 h-6 text-slate-400 mx-auto mb-2" aria-hidden />
                        <h4 className="text-sm font-medium text-slate-700">Belum ada agenda</h4>
                        <p className="text-xs text-slate-500 mt-1">Agenda akan dibuat otomatis dari hari rutin Anda</p>
                    </div>
                ) : (
                    <>
                        {/* Mobile: card list */}
                        <ul className="sm:hidden divide-y divide-slate-100">
                            {pickups.data.map((pickup) => {
                                const done = pickup.status === 'completed';
                                const d = new Date(pickup.pickup_date);
                                return (
                                    <li key={pickup.id} className="flex items-start gap-3 px-4 py-3">
                                        <div className="w-11 shrink-0 rounded-md bg-paper text-center py-1.5">
                                            <div className="text-[11px] text-slate-500 leading-none">
                                                {d.toLocaleDateString('id-ID', { weekday: 'short' })}
                                            </div>
                                            <div className="text-base font-semibold text-ink font-jakarta tabular-nums leading-tight">
                                                {d.getDate()}
                                            </div>
                                            <div className="text-[11px] text-slate-500 leading-none">
                                                {d.toLocaleDateString('id-ID', { month: 'short' })}
                                            </div>
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {pickup.pickup_point && (
                                                    <span className="text-xs font-medium text-ink">{pickup.pickup_point.name}</span>
                                                )}
                                                <StatusBadge status={pickup.status} />
                                                {pickup.parent_pickup_id && (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                                        Backup
                                                    </span>
                                                )}
                                            </div>
                                            {done ? (
                                                <p className="text-xs text-slate-600 font-jakarta tabular-nums">
                                                    {Number(pickup.organic_weight || 0)} / {Number(pickup.anorganic_weight || 0)} /{' '}
                                                    {Number(pickup.residue_weight || 0)} kg
                                                    {pickup.trash_bag_count ? ` · ${pickup.trash_bag_count} trashbag` : ''}
                                                    <span className="block text-[11px] text-slate-500 font-sans">Organik / anorganik / residu</span>
                                                </p>
                                            ) : (
                                                <p className="text-xs text-slate-500">{agendaNote(pickup)}</p>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>

                        {/* Desktop: table */}
                        <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-medium text-slate-500">
                                        <th className="py-3 px-5">Tanggal</th>
                                        <th className="py-3 px-5">Status</th>
                                        <th className="py-3 px-5 text-right">Organik</th>
                                        <th className="py-3 px-5 text-right">Anorganik</th>
                                        <th className="py-3 px-5 text-right">Residu</th>
                                        <th className="py-3 px-5">Catatan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {pickups.data.map((pickup) => {
                                        const done = pickup.status === 'completed';
                                        const w = (v: number | null) =>
                                            done ? `${Number(v || 0)} kg` : <span className="text-slate-300">–</span>;
                                        return (
                                            <tr key={pickup.id} className="hover:bg-slate-50/50 transition-colors">
                                                <td className="py-3 px-5 font-medium text-slate-800">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span>{formatDateIndo(pickup.pickup_date)}</span>
                                                        {pickup.pickup_point && (
                                                            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-paper text-ink border border-slate-200">
                                                                {pickup.pickup_point.name}
                                                            </span>
                                                        )}
                                                        {pickup.parent_pickup_id && (
                                                            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                                                Backup
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-5"><StatusBadge status={pickup.status} /></td>
                                                <td className="py-3 px-5 text-right font-jakarta tabular-nums text-slate-700">{w(pickup.organic_weight)}</td>
                                                <td className="py-3 px-5 text-right font-jakarta tabular-nums text-slate-700">{w(pickup.anorganic_weight)}</td>
                                                <td className="py-3 px-5 text-right font-jakarta tabular-nums text-slate-700">{w(pickup.residue_weight)}</td>
                                                <td className="py-3 px-5 text-slate-500">
                                                    {done ? (
                                                        <span className="flex flex-wrap items-center gap-1.5">
                                                            {pickup.trash_bag_count ? (
                                                                <span className="font-jakarta tabular-nums">{pickup.trash_bag_count} trashbag</span>
                                                            ) : (
                                                                <span>Selesai</span>
                                                            )}
                                                            {pickup.has_remaining_trash && (
                                                                <span className="text-[11px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-md font-medium">
                                                                    Ada sisa, backup dijadwalkan
                                                                </span>
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <span className={pickup.status === 'failed' ? 'text-rose-600' : ''}>{agendaNote(pickup)}</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </section>

            {/* PAGINATION */}
            {pickups.last_page > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 mt-4 bg-white p-4 rounded-lg border border-slate-200/80 shadow-2xs">
                    <span className="text-xs text-slate-500 font-medium">
                        Halaman <strong>{pickups.current_page}</strong> dari <strong>{pickups.last_page}</strong>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {pickups.links.map((link, i) => {
                            const isPrev = link.label.includes('Previous') || link.label.includes('&laquo;');
                            const isNext = link.label.includes('Next') || link.label.includes('&raquo;');
                            const content = isPrev ? <ChevronLeft className="w-4 h-4" /> : isNext ? <ChevronRight className="w-4 h-4" /> : link.label;

                            if (!link.url) {
                                return (
                                    <span
                                        key={i}
                                        className="w-8 h-8 rounded-md flex items-center justify-center text-xs font-semibold text-slate-300 cursor-not-allowed"
                                    >
                                        {content}
                                    </span>
                                );
                            }

                            return (
                                <Link
                                    key={i}
                                    href={link.url}
                                    className={`w-8 h-8 rounded-md flex items-center justify-center text-xs font-medium transition-colors ${
                                        link.active
                                            ? 'bg-green-deep text-white'
                                            : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    {content}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}
        </CompanyLayout>
    );
}


function agendaNote(p: Pickup): string {
    if (p.status === 'failed' && p.cancellation_reason) return p.cancellation_reason;
    if (p.parent_pickup_id && p.remaining_trash_note) return `Backup: ${p.remaining_trash_note}`;
    if (p.status === 'on_the_way') return 'Armada sedang menuju lokasi';
    return 'Menunggu jadwal';
}

const STATUS: Record<Pickup['status'], { label: string; cls: string }> = {
    completed: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    on_the_way: { label: 'Menuju lokasi', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    failed: { label: 'Batal', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    missed: { label: 'Tidak terambil', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    scheduled: { label: 'Terjadwal', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function StatusBadge({ status }: { status: Pickup['status'] }) {
    const s = STATUS[status] ?? STATUS.scheduled;
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${s.cls}`}>
            {status === 'on_the_way' && <Truck className="w-3 h-3" aria-hidden />}
            {status === 'completed' && <Check className="w-3 h-3" aria-hidden />}
            {s.label}
        </span>
    );
}
