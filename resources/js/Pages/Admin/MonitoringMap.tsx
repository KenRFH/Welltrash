import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { Link, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import { MITRA_ROLES } from '@/Components/AdminSidebar';
import AdminLayout from '@/Layouts/AdminLayout';
import LiveTrackingMap, { MapMarker } from '@/Components/LiveTrackingMap';
import MonitoringCompanyDetailModal from './MonitoringCompanyDetailModal';
import StatCard from '@/Components/Admin/StatCard';
import { CHART, Donut } from '@/Components/Admin/Charts';
import {
    ArrowUpRight,
    CheckCircle2,
    Clock,
    Download,
    MapPin,
    Navigation,
    Radio,
    RefreshCw,
    Search,
    Users,
    X,
} from 'lucide-react';

// The app sends a position at least every 30 seconds: older than this means the phone stopped sending.
const GPS_STALE_MS = 5 * 60 * 1000;

interface Driver {
    id: number;
    name: string;
    current_lat: number | null;
    current_lng: number | null;
    last_location_at: string | null;
    last_seen: string | null;
    is_online: boolean;
    vehicle?: {
        id: number;
        name: string;
        license_plate: string;
        type: string;
        capacity?: string | null;
    } | null;
    active_task: {
        id: number;
        status: string;
        company_name?: string;
        address?: string;
    } | null;
}

export interface CompanyLocation {
    id: number;
    company_name: string;
    pic_name?: string;
    phone?: string;
    address: string;
    latitude: number;
    longitude: number;
    status: 'completed' | 'on_the_way' | 'scheduled' | 'failed' | 'missed' | 'none';
    subscription_plan?: string | null;
    business_category?: string | null;
    driver_name?: string | null;
    vehicle_name?: string | null;
    vehicle_plate?: string | null;
    total_weight: number;
    organic_weight?: number;
    anorganic_weight?: number;
    residue_weight?: number;
    trash_bag_count: number;
    pickup_id?: number | null;
    pickup_time?: string | null;
    detail_url: string;
}

interface PickupRow {
    id: number;
    company_id: number;
    company_name: string | null;
    address: string | null;
    status: 'completed' | 'on_the_way' | 'scheduled' | 'failed' | 'missed';
    is_backup: boolean;
    crew: string[];
    vehicle_plate: string | null;
    evidence_url: string | null;
    total_weight: number;
    note: string | null;
    updated_time: string | null;
}

interface PlanRow {
    vehicle_id: number;
    name: string | null;
    plate: string | null;
    company_ids: number[];
}

// One status vocabulary for the mitra list and the pickup table: a dot plus a word, no tinted pills.
const STATUS: Record<CompanyLocation['status'], { label: string; dot: string }> = {
    completed: { label: 'Selesai', dot: 'bg-emerald-600' },
    on_the_way: { label: 'OTW', dot: 'bg-amber-500' },
    scheduled: { label: 'Terjadwal', dot: 'bg-sky-500' },
    failed: { label: 'Gagal', dot: 'bg-rose-500' },
    missed: { label: 'Terlewat', dot: 'bg-slate-400' },
    none: { label: 'Tanpa jadwal', dot: 'bg-slate-300' },
};

const StatusTag = ({ status }: { status: CompanyLocation['status'] }) => {
    const st = STATUS[status] ?? STATUS.none;
    return (
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-700">
            <span className={`h-2 w-2 rounded-full ${st.dot}`} aria-hidden="true" />
            {st.label}
        </span>
    );
};

// Plan ring segments; whatever is left of the plan is the grey track ("Belum").
const PLAN_PARTS = [
    { key: 'done', label: 'Selesai', color: CHART.green },
    { key: 'otw', label: 'OTW', color: CHART.amber },
    { key: 'failed', label: 'Gagal / terlewat', color: CHART.red },
] as const;

// Local (WIB) date, not UTC: toISOString() would roll back a day before 07:00.
const localToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // taste-skill-ignore
};

const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const buildPopupHtml = (c: CompanyLocation) => {
    let badgeText = 'Tidak Ada Jadwal';
    let badgeBg = '#f1f5f9';
    let badgeColor = '#475569';
    let badgeBorder = '#cbd5e1';

    if (c.status === 'completed') {
        badgeText = 'Sudah Diambil';
        badgeBg = '#ecfdf5';
        badgeColor = '#047857';
        badgeBorder = '#a7f3d0';
    } else if (c.status === 'on_the_way') {
        badgeText = 'Sedang Dijemput (OTW)';
        badgeBg = '#fffbeb';
        badgeColor = '#b45309';
        badgeBorder = '#fde68a';
    } else if (c.status === 'scheduled') {
        badgeText = 'Belum Diambil';
        badgeBg = '#f0f9ff';
        badgeColor = '#0369a1';
        badgeBorder = '#bae6fd';
    } else if (c.status === 'failed' || c.status === 'missed') {
        badgeText = c.status === 'failed' ? 'Penjemputan Gagal' : 'Terlewat';
        badgeBg = '#fff1f2';
        badgeColor = '#be123c';
        badgeBorder = '#fecdd3';
    }

    let detailRows = '';
    const vehicleInfo = c.vehicle_plate ? ` · ${c.vehicle_name ? `${esc(c.vehicle_name)} ` : ''}(${esc(c.vehicle_plate)})` : '';

    if (c.status === 'completed') {
        detailRows = `
            <div style="background: #f4f6ef; border-radius: 6px; padding: 6px 8px; margin-top: 6px; font-size: 11px; color: #334155; line-height: 1.4;">
                <div><strong>Driver:</strong> ${esc(c.driver_name || '-')}${vehicleInfo}</div>
                <div><strong>Total Sampah:</strong> ${c.total_weight} kg ${c.trash_bag_count > 0 ? `(${c.trash_bag_count} kantong)` : ''}</div>
                ${c.pickup_time ? `<div><strong>Selesai:</strong> ${esc(c.pickup_time)} WIB</div>` : ''}
            </div>
        `;
    } else if (c.status === 'on_the_way') {
        detailRows = `
            <div style="background: #fffbeb; border-radius: 6px; padding: 6px 8px; margin-top: 6px; font-size: 11px; color: #92400e; line-height: 1.4;">
                <div><strong>Driver Bertugas:</strong> ${esc(c.driver_name || 'Armada CleanUP')}${vehicleInfo}</div>
            </div>
        `;
    }

    return `
        <div style="font-family: inherit; font-size: 12px; min-width: 230px; max-width: 290px; padding: 2px;">
            <div style="font-weight: 600; font-size: 13px; color: #10271d; line-height: 1.25; margin-bottom: 4px;">${esc(c.company_name)}</div>
            <div style="margin-bottom: 6px;">
                <span style="display: inline-block; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 6px; background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder};">
                    ${badgeText}
                </span>
            </div>
            <div style="font-size: 11px; color: #5f756a; line-height: 1.35; margin-bottom: 6px;">
                ${esc(c.address)}
            </div>
            ${detailRows}
            <div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between;">
                <button onclick="window.__openMonitoringCompanyDetail && window.__openMonitoringCompanyDetail(${c.id})" style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600; color: #0c3325; background: none; border: none; padding: 0; cursor: pointer;">
                    Lihat penjemputan &rarr;
                </button>
            </div>
        </div>
    `;
};

export default function MonitoringMap() {
    // Coordinators can monitor, but the server refuses them the company page.
    const canOpenCompany = MITRA_ROLES.includes(usePage<PageProps>().props.auth.user.role);
    const [companies, setCompanies] = useState<CompanyLocation[]>([]);
    const [drivers, setDrivers] = useState<Driver[]>([]);
    const [pickups, setPickups] = useState<PickupRow[]>([]);
    const [plans, setPlans] = useState<PlanRow[]>([]);
    const [date, setDate] = useState(localToday);
    const isToday = date === localToday();
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'today' | 'completed' | 'on_the_way' | 'scheduled' | 'none'>('all');
    const [pickupSearch, setPickupSearch] = useState('');
    const [pickupStatusFilter, setPickupStatusFilter] = useState<'all' | PickupRow['status']>('all');
    const [focusCoordinate, setFocusCoordinate] = useState<{ lat: number; lng: number } | null>(null);
    const [selectedCompany, setSelectedCompany] = useState<CompanyLocation | null>(null);

    // Global listener for map popup clicks
    useEffect(() => {
        (window as any).__openMonitoringCompanyDetail = (id: number) => {
            const target = companies.find((item) => item.id === id);
            if (target) setSelectedCompany(target);
        };
        return () => {
            delete (window as any).__openMonitoringCompanyDetail;
        };
    }, [companies]);

    const fetchData = () => {
        setLoading(true);
        axios
            .get(route('admin.cleanups.liveLocations'), { params: { date } })
            .then((res) => {
                setCompanies(res.data.companies || []);
                setDrivers(res.data.cleanups || []);
                setPickups(res.data.pickups || []);
                setPlans(res.data.plans || []);
            })
            .catch(() => {})
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        fetchData();
        // Everything every 20 seconds; crew positions every 5, the pace moving phones send at.
        const timer = setInterval(fetchData, 20000);
        const crewTimer = setInterval(() => {
            if (document.hidden) return;
            axios.get(route('admin.cleanups.liveLocations'), { params: { date, crew_only: 1 } })
                .then((res) => setDrivers(res.data.cleanups || []))
                .catch(() => {});
        }, 5000);
        return () => {
            clearInterval(timer);
            clearInterval(crewTimer);
        };
    }, [date]);

    const filteredCompanies = useMemo(() => {
        const q = searchQuery.toLowerCase();
        return companies.filter((c) => {
            const matchesSearch =
                c.company_name.toLowerCase().includes(q) ||
                c.address.toLowerCase().includes(q) ||
                (c.pic_name && c.pic_name.toLowerCase().includes(q));

            if (!matchesSearch) return false;
            if (statusFilter === 'all') return true;
            if (statusFilter === 'today') return c.status !== 'none';
            return c.status === statusFilter;
        });
    }, [companies, searchQuery, statusFilter]);

    const filteredPickups = useMemo(() => {
        const q = pickupSearch.trim().toLowerCase();
        return pickups.filter((p) => {
            if (pickupStatusFilter !== 'all' && p.status !== pickupStatusFilter) {
                return false;
            }
            if (!q) return true;
            const haystack = [
                p.company_name ?? '',
                p.address ?? '',
                p.crew.join(' '),
                p.vehicle_plate ?? '',
                p.note ?? '',
            ]
                .join(' ')
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [pickups, pickupSearch, pickupStatusFilter]);

    const markers = useMemo<MapMarker[]>(() => {
        const list: MapMarker[] = [];
        // Crew GPS is live only: on a past date it would show where they are now, not where they were.
        if (isToday) {
            // One marker per vehicle with its online crew in the popup; crew offline or without a vehicle stay off the map.
            const groups = new Map<string, Driver[]>();
            drivers.forEach((d) => {
                if (!d.vehicle || !d.is_online) return;
                const key = `vehicle-${d.vehicle.id}`;
                groups.set(key, [...(groups.get(key) || []), d]);
            });
            groups.forEach((crew, key) => {
                const located = crew.filter((d) => typeof d.current_lat === 'number' && typeof d.current_lng === 'number');
                // The truck is where its freshest phone is; a crewmate's phone may have stopped sending hours ago.
                const seen = (d: Driver) => (d.last_seen ? Date.parse(d.last_seen) : 0);
                const pos = located.sort((a, b) => seen(b) - seen(a))[0];
                if (!pos) return;
                const isLive = Date.now() - seen(pos) < GPS_STALE_MS;
                const v = crew[0].vehicle!;
                const task = crew.find((d) => d.active_task?.status === 'on_the_way')?.active_task || crew.find((d) => d.active_task)?.active_task;
                const crewRows = crew
                    .map((d) => `
                        <div style="display: flex; align-items: center; gap: 6px; padding: 3px 0;">
                            <span style="width: 7px; height: 7px; border-radius: 9999px; background: ${Date.now() - seen(d) < GPS_STALE_MS ? '#10b981' : '#94a3b8'}; flex-shrink: 0;"></span>
                            <span style="font-weight: 600; color: #10271d;">${esc(d.name)}</span>
                            <span style="margin-left: auto; color: #94a3b8; font-size: 10px;">${esc(d.last_location_at || '-')}</span>
                        </div>`)
                    .join('');
                list.push({
                    id: key,
                    lat: pos.current_lat as number,
                    lng: pos.current_lng as number,
                    title: `${v.name} (${v.license_plate})`,
                    type: 'truck',
                    isOnline: isLive,
                    staleLabel: isLive ? undefined : pos.last_location_at || undefined,
                    popupHtml: `
                        <div style="font-family: inherit; font-size: 12px; min-width: 220px; max-width: 290px; padding: 2px;">
                            <div style="font-weight: 600; font-size: 13px; color: #10271d;">${esc(v.name)}</div>
                            <div style="font-size: 11px; color: #5f756a; margin-bottom: 6px;">${esc(v.license_plate)}</div>
                            ${isLive ? '' : `<div style="font-size: 11px; font-weight: 600; color: #b45309;">GPS terputus. Ini posisi terakhir, bukan live.</div>`}
                            ${task ? `<div style="background: #fffbeb; border-radius: 6px; padding: 6px 8px; margin: 6px 0; font-size: 11px; color: #92400e;"><strong>${task.status === 'on_the_way' ? 'OTW' : 'Tugas berikutnya'}:</strong> ${esc(task.company_name || '-')}</div>` : ''}
                            <div style="font-size: 11px; color: #5f756a; margin-top: 6px; border-top: 1px solid #e2e8f0; padding-top: 6px;">Kru (${crew.length})</div>
                            <div style="font-size: 11px;">${crewRows}</div>
                        </div>`,
                });
            });
        }

        filteredCompanies.forEach((c) => {
            if (typeof c.latitude === 'number' && typeof c.longitude === 'number' && c.latitude !== 0) {
                list.push({
                    id: `company-${c.id}`,
                    lat: c.latitude,
                    lng: c.longitude,
                    title: c.company_name,
                    subtitle: c.address,
                    type: 'company',
                    status: c.status,
                    popupHtml: buildPopupHtml(c),
                });
            }
        });

        return list;
    }, [drivers, filteredCompanies, isToday]);

    const completedCount = companies.filter((c) => c.status === 'completed').length;
    const otwCount = companies.filter((c) => c.status === 'on_the_way').length;
    const scheduledCount = companies.filter((c) => c.status === 'scheduled').length;
    const activeDrivers = drivers.filter((d) => d.is_online).length;
    const evidenceCount = pickups.filter((p) => p.evidence_url).length;
    const scheduledTotal = companies.filter((c) => c.status !== 'none').length;

    // A planned mitra counts as done once its pickup that day is completed, whichever vehicle took it.
    const planProgress = useMemo(() => {
        const statusOf = new Map(companies.map((c) => [c.id, c.status]));
        return plans.map((plan) => {
            const n = { done: 0, otw: 0, failed: 0 };
            plan.company_ids.forEach((id) => {
                const st = statusOf.get(id);
                if (st === 'completed') n.done++;
                else if (st === 'on_the_way') n.otw++;
                else if (st === 'failed' || st === 'missed') n.failed++;
            });
            return { ...plan, ...n, total: plan.company_ids.length };
        });
    }, [plans, companies]);
    const planTotal = planProgress.reduce((a, p) => a + p.total, 0);
    const planDone = planProgress.reduce((a, p) => a + p.done, 0);
    const dateLabel = new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    return (
        <AdminLayout
            title="Monitor Operasional"
            subtitle="Posisi kru CleanUP, lokasi mitra, dan penjemputan pada tanggal yang dipilih"
            activeTab="map"
            headerAction={
                <div className="flex items-center gap-2">
                    <input
                        type="date"
                        aria-label="Tanggal penjemputan"
                        value={date}
                        max={localToday()}
                        onChange={(e) => e.target.value && setDate(e.target.value)}
                        className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-ink bg-white focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep"
                    />
                    <button
                        type="button"
                        onClick={fetchData}
                        disabled={loading}
                        className="adm-btn adm-btn-outline adm-btn-sm"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-green-deep' : ''}`} aria-hidden="true" />
                        <span>Perbarui</span>
                    </button>
                </div>
            }
        >
            <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                    <StatCard index={0} tone="brand" icon={CheckCircle2} label="Selesai" value={completedCount}
                        note={<span className="tabular-nums">dari {scheduledTotal} mitra terjadwal</span>} />
                    <StatCard index={1} tone="warn" icon={Radio} label="OTW" value={otwCount} note="Menuju lokasi" />
                    <StatCard index={2} tone="info" icon={Clock} label="Belum diambil" value={scheduledCount}
                        note={isToday ? 'Hari ini' : dateLabel} />
                    <StatCard index={3} icon={MapPin} label="Total mitra" value={companies.length} note="Titik lokasi di peta" />
                    <StatCard index={4} icon={Users} label="Kru online" value={activeDrivers} unit="orang"
                        note={isToday ? 'GPS terhubung' : 'Posisi kru hari ini'} />
                </div>

                <section className="rounded-md border border-slate-200/80 bg-white" aria-labelledby="plan-heading">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-4">
                        <h2 id="plan-heading" className="text-sm font-semibold text-ink">Realisasi plan per kendaraan</h2>
                        {planTotal > 0 && (
                            <p className="text-xs text-slate-500 tabular-nums">
                                {planDone} dari {planTotal} mitra plan sudah dijemput · {Math.round((planDone / planTotal) * 100)}%
                            </p>
                        )}
                    </div>
                    {planProgress.length === 0 ? (
                        <p className="px-5 py-8 text-center text-sm text-slate-500">Belum ada plan prioritas kendaraan untuk {isToday ? 'hari ini' : dateLabel}</p>
                    ) : (
                        <ul className="grid gap-px bg-slate-100 sm:grid-cols-2 xl:grid-cols-4">
                            {planProgress.map((v) => {
                                const pct = v.total > 0 ? Math.round((v.done / v.total) * 100) : 0;
                                const rest = v.total - v.done - v.otw - v.failed;
                                return (
                                    <li key={v.vehicle_id} className="flex items-center gap-5 bg-white px-5 py-4">
                                        <Donut
                                            total={v.total}
                                            parts={PLAN_PARTS.map((p) => ({ label: p.label, value: v[p.key], color: p.color }))}
                                            label={`${v.name ?? v.plate}: ${v.done} dari ${v.total} mitra plan selesai`}
                                            center={
                                                <span className="leading-none">
                                                    <span className="block text-lg font-semibold text-ink tabular-nums">{pct}%</span>
                                                    <span className="mt-1 block text-[11px] text-slate-500 tabular-nums">{v.done}/{v.total}</span>
                                                </span>
                                            }
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold text-ink">{v.name ?? 'Kendaraan'}</p>
                                            <p className="truncate font-mono text-xs text-slate-500">{v.plate ?? '—'}</p>
                                            <dl className="mt-3 space-y-1 text-xs">
                                                {[...PLAN_PARTS.map((p) => [p.label, v[p.key], p.color] as const), ['Belum', rest, '#e8ece6'] as const].map(([label, n, color]) => (
                                                    <div key={label} className="flex items-center gap-2">
                                                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                                                        <dt className="text-slate-600">{label}</dt>
                                                        <dd className="ml-auto font-medium text-ink tabular-nums">{n}</dd>
                                                    </div>
                                                ))}
                                            </dl>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>

                <search className="flex flex-col justify-between gap-3 rounded-md border border-slate-200/80 bg-white p-4 lg:flex-row lg:items-center">
                    <div className="relative max-w-md flex-1">
                        <label htmlFor="map-company-search" className="sr-only">Cari mitra di peta</label>
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input
                            id="map-company-search"
                            type="search"
                            placeholder="Cari mitra, PIC, atau alamat"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm text-ink placeholder-slate-400 transition-colors focus:border-green-deep focus:bg-white focus:outline-none focus:ring-2 focus:ring-lime/60"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Hapus pencarian peta"
                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-ink"
                            >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        )}
                    </div>
                    <div className="adm-seg" role="group" aria-label="Filter status peta">
                        {(
                            [
                                ['all', 'Semua', companies.length],
                                ['today', 'Berjadwal', scheduledTotal],
                                ['completed', 'Selesai', completedCount],
                                ['on_the_way', 'OTW', otwCount],
                                ['scheduled', 'Belum', scheduledCount],
                                ['none', 'Tanpa jadwal', companies.length - scheduledTotal],
                            ] as const
                        ).map(([key, label, count]) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setStatusFilter(key)}
                                aria-pressed={statusFilter === key}
                                className="adm-seg-item"
                            >
                                {label} <span className="adm-seg-count">{count}</span>
                            </button>
                        ))}
                    </div>
                </search>

                <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
                    <section className="space-y-3 rounded-md border border-slate-200/80 bg-white p-4 lg:col-span-8" aria-labelledby="map-heading">
                        <div className="flex items-baseline justify-between gap-3 px-1">
                            <h2 id="map-heading" className="text-sm font-semibold text-ink">Peta kru dan mitra, Kabupaten Jember</h2>
                            <span className="hidden text-xs text-slate-500 sm:inline">Klik titik untuk detail penjemputan</span>
                        </div>
                        <div className="overflow-hidden rounded-md border border-slate-200">
                            <LiveTrackingMap markers={markers} height="540px" focusCoordinate={focusCoordinate} />
                        </div>
                    </section>

                    <section className="flex flex-col rounded-md border border-slate-200/80 bg-white lg:col-span-4" aria-labelledby="list-heading">
                        <div className="flex items-baseline justify-between border-b border-slate-100 px-4 py-3">
                            <h2 id="list-heading" className="text-sm font-semibold text-ink">Titik mitra</h2>
                            <span className="font-mono text-xs text-slate-500 tabular-nums">{filteredCompanies.length}</span>
                        </div>
                        {filteredCompanies.length > 0 ? (
                            <ul className="max-h-[560px] flex-1 divide-y divide-slate-100 overflow-y-auto">
                                {filteredCompanies.map((c) => (
                                    <li key={c.id} className="px-4 py-3 transition-colors hover:bg-paper/60">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-ink">{c.company_name}</p>
                                                <p className="mt-0.5 truncate text-xs text-slate-500">{c.address}</p>
                                            </div>
                                            <StatusTag status={c.status} />
                                        </div>
                                        <div className="mt-2 flex items-center gap-4 text-xs">
                                            {typeof c.latitude === 'number' && typeof c.longitude === 'number' && c.latitude !== 0 ? (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFocusCoordinate({ lat: c.latitude!, lng: c.longitude! });
                                                        window.scrollTo({ top: 140, behavior: 'smooth' });
                                                    }}
                                                    className="inline-flex items-center gap-1 font-medium text-slate-600 transition-colors hover:text-green-deep"
                                                >
                                                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                                                    <span>Fokus di peta</span>
                                                </button>
                                            ) : (
                                                <span className="text-amber-700">GPS belum diatur</span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setSelectedCompany(c)}
                                                className="ml-auto inline-flex items-center gap-1 font-medium text-green-deep hover:underline"
                                            >
                                                <span>Detail</span>
                                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="px-4 py-10 text-center text-sm text-slate-500">Tidak ada mitra yang cocok</p>
                        )}
                    </section>
                </div>

                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-ink">Penjemputan {dateLabel}</h2>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                {filteredPickups.length} dari {pickups.length} penjemputan · {pickups.filter((p) => p.status === 'completed').length} selesai
                            </p>
                        </div>
                        {evidenceCount > 0 && (
                            <a href={route('admin.monitoring.evidence', { date })} className="adm-btn adm-btn-outline adm-btn-sm">
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Unduh bukti</span>
                                <span className="font-mono text-xs text-slate-500 tabular-nums">{evidenceCount}</span>
                            </a>
                        )}
                    </div>

                    {pickups.length > 0 && (
                        <div className="px-5 py-3 bg-paper/60 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="relative flex-1 max-w-md">
                                <label htmlFor="pickup-search" className="sr-only">Cari penjemputan</label>
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                                <input
                                    id="pickup-search"
                                    type="search"
                                    placeholder="Cari mitra, kru, plat, atau catatan"
                                    value={pickupSearch}
                                    onChange={(e) => setPickupSearch(e.target.value)}
                                    className="w-full h-9 pl-9 pr-9 text-xs sm:text-sm rounded-lg border border-slate-200 bg-white text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors"
                                />
                                {pickupSearch && (
                                    <button
                                        type="button"
                                        onClick={() => setPickupSearch('')}
                                        aria-label="Hapus pencarian penjemputan"
                                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-ink rounded"
                                    >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                )}
                            </div>

                            <div className="adm-seg" role="group" aria-label="Filter status penjemputan">
                                {(
                                    [
                                        ['all', 'Semua', pickups.length],
                                        ['completed', 'Selesai', pickups.filter((p) => p.status === 'completed').length],
                                        ['on_the_way', 'OTW', pickups.filter((p) => p.status === 'on_the_way').length],
                                        ['scheduled', 'Terjadwal', pickups.filter((p) => p.status === 'scheduled').length],
                                        ['failed', 'Gagal', pickups.filter((p) => p.status === 'failed').length],
                                        ['missed', 'Terlewat', pickups.filter((p) => p.status === 'missed').length],
                                    ] as const
                                ).map(([key, label, count]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setPickupStatusFilter(key)}
                                        aria-pressed={pickupStatusFilter === key}
                                        className="adm-seg-item"
                                    >
                                        {label} <span className="adm-seg-count">{count}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {pickups.length === 0 ? (
                        <p className="p-10 text-center text-sm text-slate-500">Tidak ada penjemputan pada tanggal ini</p>
                    ) : filteredPickups.length === 0 ? (
                        <div className="p-10 text-center space-y-2">
                            <p className="text-sm font-medium text-ink">Tidak ada penjemputan yang cocok</p>
                            <button
                                type="button"
                                onClick={() => {
                                    setPickupSearch('');
                                    setPickupStatusFilter('all');
                                }}
                                className="adm-btn adm-btn-outline adm-btn-sm"
                            >
                                Reset filter
                            </button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                                <thead>
                                    <tr className="bg-slate-50/80 border-b border-slate-100">
                                        <th className="px-5 py-3">Mitra</th>
                                        <th className="px-5 py-3">Status</th>
                                        <th className="px-5 py-3">Tim &amp; Armada</th>
                                        <th className="px-5 py-3 text-right">Berat</th>
                                        <th className="px-5 py-3">Jam</th>
                                        <th className="px-5 py-3">Bukti</th>
                                        <th className="px-5 py-3 text-right"><span className="sr-only">Tindakan</span></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredPickups.map((p) => {
                                        const company = companies.find((c) => c.id === p.company_id);
                                        return (
                                            <tr key={p.id} className="hover:bg-paper/50 transition-colors">
                                                <td className="px-5 py-3 min-w-[200px]">
                                                    <div className="font-semibold text-ink">
                                                        {canOpenCompany && p.company_name ? (
                                                            <Link href={route('admin.companies.show', p.company_id)} className="hover:text-green-deep hover:underline">
                                                                {p.company_name}
                                                            </Link>
                                                        ) : (
                                                            p.company_name ?? '—'
                                                        )}
                                                        {p.is_backup && <span className="ml-1.5 text-xs font-normal text-slate-500">· cadangan</span>}
                                                    </div>
                                                    <div className="text-xs text-slate-500 truncate max-w-[280px]">{p.address}</div>
                                                </td>
                                                <td className="px-5 py-3">
                                                    <StatusTag status={p.status} />
                                                    {p.note && <div className="text-xs text-slate-500 mt-1 max-w-[220px]">{p.note}</div>}
                                                </td>
                                                <td className="px-5 py-3 min-w-[160px]">
                                                    <div className="font-medium text-ink">{p.crew.length ? p.crew.join(', ') : '—'}</div>
                                                    {p.vehicle_plate && <div className="font-mono text-xs text-slate-500">{p.vehicle_plate}</div>}
                                                </td>
                                                <td className="px-5 py-3 text-right whitespace-nowrap font-semibold text-ink tabular-nums">
                                                    {p.status === 'completed' ? `${p.total_weight} kg` : '—'}
                                                </td>
                                                <td className="px-5 py-3 whitespace-nowrap text-slate-600 tabular-nums">{p.updated_time ?? '—'}</td>
                                                <td className="px-5 py-3">
                                                    {p.evidence_url ? (
                                                        <div className="flex items-center gap-2">
                                                            <a
                                                                href={p.evidence_url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="block h-10 w-10 overflow-hidden rounded-md border border-slate-200 hover:ring-2 hover:ring-lime"
                                                                aria-label={`Foto bukti penjemputan ${p.company_name ?? ''}`}
                                                            >
                                                                <img src={p.evidence_url} alt="" loading="lazy" className="w-full h-full object-cover" />
                                                            </a>
                                                            <a
                                                                href={p.evidence_url}
                                                                download
                                                                className="inline-flex items-center gap-1 text-xs font-medium text-green-deep hover:underline"
                                                            >
                                                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                                                <span>Unduh</span>
                                                            </a>
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-3 text-right whitespace-nowrap">
                                                    {company && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedCompany(company)}
                                                            className="adm-btn adm-btn-outline adm-btn-sm"
                                                        >
                                                            <span>Detail</span>
                                                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            {/* Modal Detail Data Mitra & Penjemputan */}
            <MonitoringCompanyDetailModal
                company={selectedCompany}
                onClose={() => setSelectedCompany(null)}
                onFocusMap={(lat, lng) => {
                    setFocusCoordinate({ lat, lng });
                    window.scrollTo({ top: 140, behavior: 'smooth' });
                }}
                onCoordinatesUpdated={(id, nLat, nLng) => {
                    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, latitude: nLat, longitude: nLng } : c)));
                    if (selectedCompany && selectedCompany.id === id) {
                        setSelectedCompany((prev) => (prev ? { ...prev, latitude: nLat, longitude: nLng } : null));
                    }
                }}
            />
        </AdminLayout>
    );
}
