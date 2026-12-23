import React, { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import CompanyLayout from '@/Layouts/CompanyLayout';
import {
    CheckCircle2,
    XCircle,
    Clock,
    FileText,
    Camera,
    X,
    Truck,
    AlertCircle,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';

interface Pickup {
    id: number;
    parent_pickup_id?: number | null;
    has_remaining_trash?: boolean;
    remaining_trash_note?: string | null;
    status: 'scheduled' | 'on_the_way' | 'completed' | 'failed' | 'missed';
    organic_weight: number | null;
    anorganic_weight: number | null;
    residue_weight: number | null;
    trash_bag_count?: number | null;
    evidence_pickup_path: string | null;
    cancellation_reason: string | null;
    pickup_date: string;
    pickup_point?: { id: number; name: string } | null;
    cleanup: {
        id: number;
        name: string;
    } | null;
}

interface Props {
    company: {
        id: number;
        company_name: string;
        subscription_plan: string;
    };
    auth: {
        user: { name: string; email: string };
    };
    pickups: {
        data: Pickup[];
        current_page: number;
        last_page: number;
        links: { url: string | null; label: string; active: boolean }[];
        total: number;
    };
}

export default function History({ auth, company, pickups }: Props) {
    const [selectedProof, setSelectedProof] = useState<Pickup | null>(null);

    const completedPickups = pickups.data.filter((p) => p.status === 'completed');
    const pageTotalWeight = completedPickups.reduce(
        (sum, p) =>
            sum +
            Number(p.organic_weight || 0) +
            Number(p.anorganic_weight || 0) +
            Number(p.residue_weight || 0),
        0
    );

    const formatDateIndo = (dateStr: string) => {
        try {
            return new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
            }).format(new Date(dateStr));
        } catch (e) {
            return dateStr;
        }
    };

    return (
        <CompanyLayout
            activeTab="history"
            title="Riwayat Penjemputan"
            subtitle="Daftar historis penjemputan berkala oleh armada CleanUP dan arsip timbangan harian."
            company={company}
            userName={auth.user.name}
            headerAction={
                <a
                    href={route('company.laporan.pdf')}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Unduh rekap PDF"
                    className="inline-flex h-9 items-center gap-1.5 px-3 rounded-md border border-slate-200 bg-white text-sm text-ink hover:bg-slate-50 transition-colors"
                >
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span className="hidden sm:inline">Unduh rekap PDF</span>
                </a>
            }
        >
            {/* TOP METRICS SUMMARY */}
            <dl className="grid grid-cols-3 bg-white rounded-lg border border-slate-200/80 shadow-2xs divide-x divide-slate-100">
                {[
                    { label: 'Total riwayat', value: pickups.total.toLocaleString('id-ID'), unit: 'ritase' },
                    { label: 'Berat hal. ini', value: pageTotalWeight.toLocaleString('id-ID'), unit: 'kg' },
                    {
                        label: 'Ritase selesai',
                        value: pickups.data.length > 0 ? Math.round((completedPickups.length / pickups.data.length) * 100) : 0,
                        unit: '%',
                    },
                ].map((m) => (
                    <div key={m.label} className="p-3 sm:p-5 min-w-0">
                        <dt className="text-[11px] sm:text-xs text-slate-500 truncate">{m.label}</dt>
                        <dd className="mt-1 flex items-baseline gap-1">
                            <span className="text-lg sm:text-2xl font-semibold text-ink font-jakarta tabular-nums">{m.value}</span>
                            <span className="text-[11px] sm:text-xs text-slate-500">{m.unit}</span>
                        </dd>
                    </div>
                ))}
            </dl>

            {/* LIST OF PICKUPS */}
            <section className="bg-white rounded-lg border border-slate-200/80 shadow-2xs overflow-hidden mt-4">
                <div className="px-4 py-3 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Riwayat penjemputan</h3>
                        <p className="hidden sm:block text-xs text-slate-500">Hasil timbangan dan bukti foto tiap penjemputan</p>
                    </div>
                    <span className="text-xs text-slate-500 font-jakarta tabular-nums">{pickups.total} catatan</span>
                </div>

                {pickups.data.length === 0 ? (
                    <div className="py-12 text-center">
                        <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" aria-hidden />
                        <h4 className="text-sm font-medium text-slate-700">Belum ada riwayat</h4>
                        <p className="text-xs text-slate-500 mt-1">Penjemputan yang selesai akan muncul di sini</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {pickups.data.map((pickup) => {
                            const isCompleted = pickup.status === 'completed';
                            const isFailed = pickup.status === 'failed';
                            const isMissed = pickup.status === 'missed';
                            const d = new Date(pickup.pickup_date);

                            return (
                                <li
                                    key={pickup.id}
                                    className="px-4 py-3 sm:p-5 hover:bg-slate-50/60 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-3 min-w-0">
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

                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <h4 className="hidden sm:block text-sm font-medium text-slate-900 mr-1">
                                                    {formatDateIndo(pickup.pickup_date)}
                                                </h4>
                                                {pickup.pickup_point && (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-paper text-ink border border-slate-200">
                                                        {pickup.pickup_point.name}
                                                    </span>
                                                )}
                                                {isCompleted ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        <CheckCircle2 className="w-3 h-3" aria-hidden />
                                                        Selesai
                                                    </span>
                                                ) : isFailed || isMissed ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                                        <XCircle className="w-3 h-3" aria-hidden />
                                                        {isFailed ? 'Batal' : 'Tidak terambil'}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                                        <Clock className="w-3 h-3" aria-hidden />
                                                        Dalam proses
                                                    </span>
                                                )}
                                                {pickup.parent_pickup_id && (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                                        Backup
                                                    </span>
                                                )}
                                                {pickup.has_remaining_trash && (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-orange-50 text-orange-700 border border-orange-200">
                                                        Ada sisa
                                                    </span>
                                                )}
                                            </div>

                                            <p className="flex items-center gap-1 text-xs text-slate-500 truncate">
                                                <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden />
                                                {pickup.cleanup?.name || 'Tim CleanUP'}
                                            </p>

                                            {isFailed && pickup.cancellation_reason && (
                                                <p className="flex items-start gap-1.5 text-xs text-rose-700">
                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden />
                                                    <span>{pickup.cancellation_reason}</span>
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {isCompleted && (
                                        <div className="flex items-center gap-2 pl-14 lg:pl-0">
                                            <dl className="flex-1 lg:flex-none grid grid-cols-4 gap-px rounded-md overflow-hidden border border-slate-200 bg-slate-200 text-center">
                                                {[
                                                    ['Organik', pickup.organic_weight, 'kg'],
                                                    ['Anorganik', pickup.anorganic_weight, 'kg'],
                                                    ['Residu', pickup.residue_weight, 'kg'],
                                                    ['Trashbag', pickup.trash_bag_count, ''],
                                                ].map(([label, v, u]) => (
                                                    <div key={label as string} className="bg-white px-2 py-1.5 lg:px-3">
                                                        <dt className="text-[11px] text-slate-500 truncate">{label}</dt>
                                                        <dd className="text-xs font-medium text-ink font-jakarta tabular-nums">
                                                            {Number(v || 0).toLocaleString('id-ID')}{u ? ` ${u}` : ''}
                                                        </dd>
                                                    </div>
                                                ))}
                                            </dl>

                                            {pickup.evidence_pickup_path && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedProof(pickup)}
                                                    aria-label="Lihat bukti foto"
                                                    className="shrink-0 inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                                                >
                                                    <Camera className="w-4 h-4" aria-hidden />
                                                    <span className="hidden sm:inline">Bukti foto</span>
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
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

            {/* LIGHTBOX MODAL FOR EVIDENCE PHOTO */}
            {selectedProof && (
                <div
                    className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
                    onClick={() => setSelectedProof(null)}
                >
                    <div
                        className="bg-white rounded-lg max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h4 className="text-xs font-medium text-slate-900">
                                    Dokumentasi Timbangan Armada
                                </h4>
                                <p className="text-[11px] text-slate-500">
                                    {formatDateIndo(selectedProof.pickup_date)}{selectedProof.pickup_point ? ` · ${selectedProof.pickup_point.name}` : ''} &bull; {selectedProof.cleanup?.name || 'CleanUP'}
                                </p>
                            </div>
                            <button
                                onClick={() => setSelectedProof(null)}
                                aria-label="Tutup"
                                className="p-1 rounded-md text-slate-500 hover:text-slate-600 hover:bg-slate-100"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-4 bg-slate-50 flex items-center justify-center">
                            <img
                                src={`/storage/${selectedProof.evidence_pickup_path}`}
                                alt="Bukti Penjemputan"
                                className="max-h-96 w-auto object-contain rounded-md shadow-xs"
                            />
                        </div>
                        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-slate-500 font-medium">Status: Terverifikasi Sistem</span>
                            <a
                                href={`/storage/${selectedProof.evidence_pickup_path}`}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium text-emerald-700 hover:underline"
                            >
                                Buka Ukuran Penuh
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </CompanyLayout>
    );
}

