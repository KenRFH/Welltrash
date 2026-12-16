import React, { useState } from 'react';
import { Link } from '@inertiajs/react';
import CompanyLayout from '@/Layouts/CompanyLayout';
import LottieAnim from '@/Components/LottieAnim';
import CompanyTrackingCard from '@/Components/CompanyTrackingCard';
import { FileText, Calendar, ArrowUpRight, Truck, Clock } from 'lucide-react';

interface Pickup {
    id: number;
    pickup_date: string;
    status: string;
    organic_weight?: number | null;
    anorganic_weight?: number | null;
    residue_weight?: number | null;
    trash_bag_count?: number | null;
    pickup_point?: { id: number; name: string } | null;
}

interface Props {
    company: {
        id: number;
        company_name: string;
        subscription_plan: string;
        subscription_status: string;
        pic_name?: string;
    };
    auth: { user: { name: string } };
    statistics: {
        total_organic: number;
        total_anorganic: number;
        total_residue: number;
        total_trash_bags?: number;
    };
    weekly_statistics: Array<{ week: string; organic: number; anorganic: number }>;
    month_kg: { this: number; last: number };
    upcoming: Pickup[];
    recent: Pickup[];
    monthly_trash_bags: Array<{ month: string; bags: number }>;
    points_summary?: Array<{ id: number; name: string; trips: number; kg: number; bags: number }>;
}

const kg = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
const fmtPct = (v: number) => v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const day = (d: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
    new Intl.DateTimeFormat('id-ID', opts).format(new Date(d));
const pickupKg = (p: Pickup) => Number(p.organic_weight || 0) + Number(p.anorganic_weight || 0) + Number(p.residue_weight || 0);

export default function Dashboard({ auth, company, statistics, weekly_statistics, month_kg, upcoming, recent, monthly_trash_bags = [], points_summary = [] }: Props) {
    const [activeWeek, setActiveWeek] = useState<number | null>(null);

    const totalOrganic = Number(statistics.total_organic || 0);
    const totalAnorganic = Number(statistics.total_anorganic || 0);
    const totalResidue = Number(statistics.total_residue || 0);
    const totalTrashBags = Number(statistics.total_trash_bags || 0);
    const grandTotal = totalOrganic + totalAnorganic + totalResidue;
    const pct = (v: number) => (grandTotal > 0 ? (v / grandTotal) * 100 : 0);

    const thisMonth = Number(month_kg?.this || 0);
    const lastMonth = Number(month_kg?.last || 0);
    const monthDelta = lastMonth > 0 ? ((thisMonth - lastMonth) / lastMonth) * 100 : null;
    const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(new Date());

    const fractions = [
        { label: 'Organik', value: totalOrganic, bar: 'bg-lime', note: 'pakan maggot BSF' },
        { label: 'Anorganik', value: totalAnorganic, bar: 'bg-white/60', note: 'daur ulang' },
        { label: 'Residu', value: totalResidue, bar: 'bg-white/25', note: 'ke TPA' },
    ];

    const bagsMax = Math.max(...monthly_trash_bags.map((m) => m.bags), 1);
    const bagsThis = monthly_trash_bags.at(-1)?.bags ?? 0;
    const bagsLast = monthly_trash_bags.at(-2)?.bags ?? 0;
    const monthShort = (ym: string) =>
        new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date(`${ym}-01T00:00:00`));

    const maxWeeklyVal = Math.max(
        ...weekly_statistics.flatMap((w) => [Number(w.organic || 0), Number(w.anorganic || 0)]),
        10
    );

    return (
        <CompanyLayout
            activeTab="dashboard"
            title="Dasbor"
            subtitle="Tonase terangkut, komposisi sampah, dan jadwal penjemputan"
            company={company}
            userName={auth.user.name}
            headerAction={
                <a
                    href={route('company.laporan.pdf')}
                    aria-label="Unduh laporan PDF"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 px-3 rounded-md border border-slate-200 bg-white text-[13px] text-ink hover:bg-slate-50 transition-colors"
                >
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span className="hidden sm:inline">Unduh PDF</span>
                </a>
            }
        >
            {/* Hero: identity, the four figures that matter, composition */}
            <section className="relative overflow-hidden rounded-lg bg-green-deep text-white">
                {/* weighbridge-ticket perforation: the portal's signature detail */}
                <div className="absolute inset-x-0 top-0 h-1 bg-[repeating-linear-gradient(90deg,#B7E35C_0_12px,transparent_12px_20px)] opacity-70" aria-hidden="true" />

                <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-[13px] text-white/60">Mitra · Paket {company.subscription_plan}</p>
                        <h2 className="mt-1 text-xl sm:text-2xl font-semibold truncate">{company.company_name}</h2>
                        {company.pic_name && <p className="mt-0.5 text-[13px] text-white/60 truncate">PIC {company.pic_name}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link
                            href={route('company.schedule')}
                            className="inline-flex h-9 items-center gap-2 px-3.5 rounded-md bg-lime text-green-deep text-[13px] font-medium hover:bg-lime-300 transition-colors"
                        >
                            <Calendar className="w-4 h-4" />
                            Atur jadwal
                        </Link>
                        <Link
                            href={route('company.history')}
                            className="inline-flex h-9 items-center px-3.5 rounded-md border border-white/20 text-[13px] text-white hover:bg-white/10 transition-colors"
                        >
                            Lihat riwayat
                        </Link>
                    </div>
                </div>

                <dl className="grid grid-cols-2 lg:grid-cols-4 border-t border-white/10">
                    <div className="p-5 sm:px-6 border-r border-white/10">
                        <dt className="text-[13px] text-white/60">Total terangkut</dt>
                        <dd className="mt-1 font-jakarta tabular-nums text-2xl sm:text-3xl">
                            {kg(grandTotal)}<span className="text-sm text-lime ml-1">kg</span>
                        </dd>
                    </div>
                    <div className="p-5 sm:px-6 lg:border-r border-white/10">
                        <dt className="text-[13px] text-white/60">Bulan {monthName}</dt>
                        <dd className="mt-1 font-jakarta tabular-nums text-2xl sm:text-3xl">
                            {kg(thisMonth)}<span className="text-sm text-lime ml-1">kg</span>
                        </dd>
                        <p className="mt-1 text-xs text-white/60">
                            {monthDelta === null
                                ? 'Belum ada data bulan lalu'
                                : `${monthDelta >= 0 ? '+' : ''}${fmtPct(monthDelta)}% vs bulan lalu`}
                        </p>
                    </div>
                    <div className="p-5 sm:px-6 border-r border-t lg:border-t-0 border-white/10">
                        <dt className="text-[13px] text-white/60">Tidak ke TPA</dt>
                        <dd className="mt-1 flex items-center justify-between gap-2">
                            <span className="font-jakarta tabular-nums text-2xl sm:text-3xl text-lime">{fmtPct(pct(totalOrganic + totalAnorganic))}%</span>
                            <LottieAnim name="ecology" className="w-11 h-11 shrink-0 -my-2" />
                        </dd>
                    </div>
                    <div className="p-5 sm:px-6 border-t lg:border-t-0 border-white/10">
                        <dt className="text-[13px] text-white/60">Trashbag</dt>
                        <dd className="mt-1 font-jakarta tabular-nums text-2xl sm:text-3xl">
                            {totalTrashBags.toLocaleString('id-ID')}
                        </dd>
                    </div>
                </dl>

                <div className="px-5 sm:px-6 pb-5 pt-4 border-t border-white/10">
                    <div
                        className="flex h-2 w-full overflow-hidden rounded-full bg-white/10"
                        role="img"
                        aria-label={fractions.map((f) => `${f.label} ${fmtPct(pct(f.value))}%`).join(', ')}
                    >
                        {fractions.map((f) => (
                            <span key={f.label} className={f.bar} style={{ width: `${pct(f.value)}%` }} />
                        ))}
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-white/70">
                        {fractions.map((f) => (
                            <li key={f.label} className="flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full ${f.bar}`} aria-hidden="true" />
                                <span className="text-white">{f.label}</span>
                                <span className="font-jakarta tabular-nums">{kg(f.value)} kg · {fmtPct(pct(f.value))}%</span>
                                <span className="hidden sm:inline">· {f.note}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <CompanyTrackingCard />

            {points_summary.length > 0 && (
                <section className="bg-white rounded-lg border border-slate-200">
                    <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-100">
                        <h3 className="text-sm font-semibold text-ink">Per titik penjemputan</h3>
                        <span className="text-xs text-slate-500">Bulan {monthName}</span>
                    </div>
                    <table className="w-full text-[13px]">
                        <thead>
                            <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                                <th className="font-medium px-4 sm:px-5 py-2">Titik</th>
                                <th className="font-medium px-3 py-2 text-right">Ritase</th>
                                <th className="font-medium px-3 py-2 text-right">Trashbag</th>
                                <th className="font-medium px-4 sm:px-5 py-2 text-right">Berat</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-jakarta tabular-nums">
                            {points_summary.map((pt) => (
                                <tr key={pt.id}>
                                    <td className="px-4 sm:px-5 py-2.5 font-sans text-ink">{pt.name}</td>
                                    <td className="px-3 py-2.5 text-right text-slate-600">{pt.trips}</td>
                                    <td className="px-3 py-2.5 text-right text-slate-600">{pt.bags.toLocaleString('id-ID')}</td>
                                    <td className="px-4 sm:px-5 py-2.5 text-right text-ink font-medium">{kg(pt.kg)} kg</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            )}

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-white rounded-lg p-4 sm:p-5 border border-slate-200">
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                        <div>
                            <h3 className="text-sm font-semibold text-ink">Tonase per minggu</h3>
                            <p className="text-xs text-slate-500">Organik dan anorganik bulan {monthName}, dalam kg</p>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-slate-600">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-green-deep" />Organik</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-muted" />Anorganik</span>
                        </div>
                    </div>

                    <div className="relative h-56 w-full">
                        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-7" aria-hidden="true">
                            {[1, 0.75, 0.5, 0.25, 0].map((step) => (
                                <div key={step} className="flex items-center w-full">
                                    <span className="text-[11px] text-slate-500 w-10 text-right pr-2 font-jakarta tabular-nums">
                                        {Math.round(maxWeeklyVal * step)}
                                    </span>
                                    <div className="flex-1 border-t border-slate-100" />
                                </div>
                            ))}
                        </div>

                        <div className="absolute inset-0 pl-10 flex items-end justify-around">
                            {weekly_statistics.map((w, idx) => {
                                const orgVal = Number(w.organic || 0);
                                const anorgVal = Number(w.anorganic || 0);
                                const orgH = orgVal > 0 ? Math.max((orgVal / maxWeeklyVal) * 100, 2) : 0;
                                const anorgH = anorgVal > 0 ? Math.max((anorgVal / maxWeeklyVal) * 100, 2) : 0;
                                const isActive = activeWeek === idx;
                                const dim = activeWeek !== null && !isActive ? 'opacity-40' : '';

                                return (
                                    <button
                                        type="button"
                                        key={idx}
                                        className="relative flex flex-col items-center h-full justify-end px-2 sm:px-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-deep/40"
                                        onMouseEnter={() => setActiveWeek(idx)}
                                        onMouseLeave={() => setActiveWeek(null)}
                                        onFocus={() => setActiveWeek(idx)}
                                        onBlur={() => setActiveWeek(null)}
                                        onClick={() => setActiveWeek(isActive ? null : idx)}
                                        aria-label={`${w.week}: organik ${kg(orgVal)} kg, anorganik ${kg(anorgVal)} kg`}
                                    >
                                        {isActive && (
                                            <span className="absolute -top-9 z-20 bg-ink text-white text-xs rounded-md px-2 py-1 whitespace-nowrap font-jakarta tabular-nums pointer-events-none">
                                                {kg(orgVal)} / {kg(anorgVal)} kg
                                            </span>
                                        )}
                                        <span className="flex items-end gap-1.5 sm:gap-2 h-[calc(100%-28px)]">
                                            <span className={`w-4 sm:w-6 rounded-t bg-green-deep transition-opacity ${dim}`} style={{ height: `${orgH}%` }} />
                                            <span className={`w-4 sm:w-6 rounded-t bg-muted transition-opacity ${dim}`} style={{ height: `${anorgH}%` }} />
                                        </span>
                                        <span className="h-7 pt-2 text-xs text-slate-500">{w.week}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-slate-200 flex flex-col">
                    <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-100">
                        <h3 className="text-sm font-semibold text-ink">Jadwal berikutnya</h3>
                        <Link href={route('company.schedule')} className="text-xs font-medium text-green-deep hover:underline underline-offset-4">Semua jadwal</Link>
                    </div>
                    {upcoming.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center px-4 py-6 text-center">
                            <LottieAnim name="dump-truck" className="w-28 h-28" />
                            <p className="text-[13px] text-slate-500">Belum ada penjemputan terjadwal</p>
                        </div>
                    ) : (
                        <ul className="divide-y divide-slate-100">
                            {upcoming.map((p, i) => (
                                <li key={p.id} className="flex items-center gap-3 px-4 sm:px-5 py-3">
                                    <span className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${i === 0 ? 'bg-green-deep text-lime' : 'bg-paper text-slate-500'}`}>
                                        {p.status === 'on_the_way' ? <Truck className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-ink">{day(p.pickup_date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                                        <p className="text-xs text-slate-500">
                                            {p.pickup_point ? `${p.pickup_point.name} · ` : ''}
                                            {p.status === 'on_the_way' ? 'Armada menuju lokasi' : 'Terjadwal'}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 lg:order-1 order-2">
                <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-100">
                    <h3 className="text-sm font-semibold text-ink">Penjemputan terakhir</h3>
                    <Link href={route('company.history')} className="inline-flex items-center gap-1 text-xs font-medium text-green-deep hover:underline underline-offset-4">
                        Rincian riwayat <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
                {recent.length === 0 ? (
                    <p className="px-4 sm:px-5 py-6 text-[13px] text-slate-500">Belum ada penjemputan selesai</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px]">
                            <thead>
                                <tr className="text-left text-xs text-slate-500 border-b border-slate-100">
                                    <th className="font-medium px-4 sm:px-5 py-2">Tanggal</th>
                                    <th className="font-medium px-3 py-2 text-right">Organik</th>
                                    <th className="font-medium px-3 py-2 text-right">Anorganik</th>
                                    <th className="hidden sm:table-cell font-medium px-3 py-2 text-right">Residu</th>
                                    <th className="hidden sm:table-cell font-medium px-3 py-2 text-right">Trashbag</th>
                                    <th className="font-medium px-4 sm:px-5 py-2 text-right">Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-jakarta tabular-nums">
                                {recent.map((p) => (
                                    <tr key={p.id} className="hover:bg-paper/60">
                                        <td className="px-4 sm:px-5 py-2.5 font-sans text-ink whitespace-nowrap">
                                            {day(p.pickup_date)}
                                            {p.pickup_point && <span className="block text-xs text-slate-500">{p.pickup_point.name}</span>}
                                        </td>
                                        <td className="px-3 py-2.5 text-right text-slate-600">{kg(Number(p.organic_weight || 0))}</td>
                                        <td className="px-3 py-2.5 text-right text-slate-600">{kg(Number(p.anorganic_weight || 0))}</td>
                                        <td className="hidden sm:table-cell px-3 py-2.5 text-right text-slate-600">{kg(Number(p.residue_weight || 0))}</td>
                                        <td className="hidden sm:table-cell px-3 py-2.5 text-right text-slate-600">{Number(p.trash_bag_count || 0)}</td>
                                        <td className="px-4 sm:px-5 py-2.5 text-right text-ink font-medium">{kg(pickupKg(p))} kg</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5 order-1 lg:order-2">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-ink">Kantong trashbag</h3>
                        <p className="text-xs text-slate-500">6 bulan terakhir</p>
                    </div>
                    <div className="text-right">
                        <p className="font-jakarta tabular-nums text-xl font-semibold text-ink leading-none">
                            {bagsThis.toLocaleString('id-ID')}
                            <span className="text-xs font-normal text-slate-500 ml-1">kantong</span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                            {bagsThis - bagsLast === 0
                                ? 'Sama dengan bulan lalu'
                                : `${bagsThis > bagsLast ? '+' : '−'}${Math.abs(bagsThis - bagsLast).toLocaleString('id-ID')} vs bulan lalu`}
                        </p>
                    </div>
                </div>

                <ul className="mt-4 space-y-2" aria-label="Jumlah trashbag per bulan">
                    {monthly_trash_bags.map((m, i) => {
                        const current = i === monthly_trash_bags.length - 1;
                        return (
                            <li key={m.month} className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                                <span className={current ? 'font-medium text-ink' : 'text-slate-500'}>{monthShort(m.month)}</span>
                                <span className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                    <span
                                        className={`block h-full rounded-full ${current ? 'bg-green-deep' : 'bg-slate-300'}`}
                                        style={{ width: `${m.bags > 0 ? Math.max((m.bags / bagsMax) * 100, 3) : 0}%` }}
                                    />
                                </span>
                                <span className={`text-right font-jakarta tabular-nums ${current ? 'font-medium text-ink' : 'text-slate-600'}`}>
                                    {m.bags.toLocaleString('id-ID')}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </div>
            </section>
        </CompanyLayout>
    );
}
