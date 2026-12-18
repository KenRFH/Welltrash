import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import AdminLayout from '@/Layouts/AdminLayout';
import LiveTrackingMap, { MapMarker } from '@/Components/LiveTrackingMap';
import MonitoringCompanyDetailModal from './MonitoringCompanyDetailModal';
import {
    AlertCircle,
    ArrowUpRight,
    Check,
    CheckCircle2,
    Clock,
    Download,
    MapPin,
    Navigation,
    Radio,
    RefreshCw,
    Search,
    Truck,
    X,
} from 'lucide-react';

interface Driver {
    id: number;
    name: string;
    current_lat: number | null;
    current_lng: number | null;
    last_location_at: string | null;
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

const PICKUP_STATUS: Record<PickupRow['status'], { label: string; cls: string }> = {
    on_the_way: { label: 'OTW', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    scheduled: { label: 'Terjadwal', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    completed: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    failed: { label: 'Gagal', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
    missed: { label: 'Terlewat', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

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
            <div style="font-weight: 700; font-size: 13px; color: #10271d; line-height: 1.25; margin-bottom: 4px;">${esc(c.company_name)}</div>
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
                <button onclick="window.__openMonitoringCompanyDetail && window.__openMonitoringCompanyDetail(${c.id})" style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; color: #0c3325; background: none; border: none; padding: 0; cursor: pointer;">
                    Lihat Data Penjemputan &rarr;
                </button>
            </div>
        </div>
    `;
};

export default function MonitoringMap() {
    const [companies, setCompanies] = useState<CompanyLocation[]>([]);
    const [drivers, setDrivers] = useState<Driver[]>([]);
    const [pickups, setPickups] = useState<PickupRow[]>([]);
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
            })
            .catch(() => {})
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        fetchData();
        const timer = setInterval(fetchData, 20000);
        return () => clearInterval(timer);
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
            // One marker per vehicle (crew without a vehicle get their own), crew listed in the popup.
            const groups = new Map<string, Driver[]>();
            drivers.forEach((d) => {
                const key = d.vehicle ? `vehicle-${d.vehicle.id}` : `driver-${d.id}`;
                groups.set(key, [...(groups.get(key) || []), d]);
            });
            groups.forEach((crew, key) => {
                const located = crew.filter((d) => typeof d.current_lat === 'number' && typeof d.current_lng === 'number');
                const pos = located.find((d) => d.is_online) || located[0];
                if (!pos) return;
                const v = crew[0].vehicle;
                const task = crew.find((d) => d.active_task?.status === 'on_the_way')?.active_task || crew.find((d) => d.active_task)?.active_task;
                const crewRows = crew
                    .map((d) => `
                        <div style="display: flex; align-items: center; gap: 6px; padding: 3px 0;">
                            <span style="width: 7px; height: 7px; border-radius: 9999px; background: ${d.is_online ? '#10b981' : '#cbd5e1'}; flex-shrink: 0;"></span>
                            <span style="font-weight: 600; color: #10271d;">${esc(d.name)}</span>
                            <span style="margin-left: auto; color: #94a3b8; font-size: 10px;">${esc(d.last_location_at || '-')}</span>
                        </div>`)
                    .join('');
                list.push({
                    id: key,
                    lat: pos.current_lat as number,
                    lng: pos.current_lng as number,
                    title: v ? `${v.name} (${v.license_plate})` : crew[0].name,
                    type: 'truck',
                    isOnline: crew.some((d) => d.is_online),
                    popupHtml: `
                        <div style="font-family: inherit; font-size: 12px; min-width: 220px; max-width: 290px; padding: 2px;">
                            <div style="font-weight: 700; font-size: 13px; color: #10271d;">${v ? esc(v.name) : 'Tanpa Kendaraan'}</div>
                            ${v ? `<div style="font-size: 11px; color: #5f756a; margin-bottom: 6px;">${esc(v.license_plate)}</div>` : ''}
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
                        <span>Perbarui Data</span>
                    </button>
                </div>
            }
        >
            <div className="space-y-6">
                {/* 1. Metric Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="bg-white rounded-md p-4 border border-slate-200/80">
                        <div className="text-xs font-medium text-slate-500">Total Mitra</div>
                        <div className="text-2xl font-bold text-ink tabular-nums mt-1">{companies.length}</div>
                        <div className="text-xs text-slate-500 mt-0.5">Titik lokasi</div>
                    </div>
                    <div className="bg-white rounded-md p-4 border border-slate-200/80">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Selesai</span>
                        </div>
                        <div className="text-2xl font-bold text-emerald-800 tabular-nums mt-1">{completedCount}</div>
                        <div className="text-xs text-emerald-700 mt-0.5">Sudah diambil</div>
                    </div>
                    <div className="bg-white rounded-md p-4 border border-slate-200/80">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>OTW</span>
                        </div>
                        <div className="text-2xl font-bold text-amber-800 tabular-nums mt-1">{otwCount}</div>
                        <div className="text-xs text-amber-700 mt-0.5">Menuju lokasi</div>
                    </div>
                    <div className="bg-white rounded-md p-4 border border-slate-200/80">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-sky-700">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Terjadwal</span>
                        </div>
                        <div className="text-2xl font-bold text-sky-800 tabular-nums mt-1">{scheduledCount}</div>
                        <div className="text-xs text-sky-700 mt-0.5">{isToday ? 'Hari ini' : dateLabel}</div>
                    </div>
                    <div className="bg-white rounded-md p-4 border border-slate-200/80 col-span-2 sm:col-span-1">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Armada Online</span>
                        </div>
                        <div className="text-2xl font-bold text-ink tabular-nums mt-1">{activeDrivers} Driver</div>
                        <div className="text-xs text-slate-500 mt-0.5">{isToday ? 'GPS terhubung' : 'Posisi kru hari ini'}</div>
                    </div>
                </div>

                {/* 2. Map Search & Filter Bar */}
                <search className="bg-white rounded-md p-4 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <label htmlFor="map-company-search" className="sr-only">Cari mitra di peta</label>
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                            id="map-company-search"
                            type="search"
                            placeholder="Cari nama mitra, PIC, atau alamat di peta..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 pl-9 pr-9 text-sm rounded-lg border border-slate-200 bg-slate-50 text-ink placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-lime/60 focus:border-green-deep transition-colors"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Hapus pencarian peta"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-ink rounded"
                            >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        )}
                    </div>
                    <div className="adm-seg" role="group" aria-label="Filter status peta">
                        {(
                            [
                                ['all', 'Semua', companies.length],
                                ['today', 'Berjadwal', companies.filter((c) => c.status !== 'none').length],
                                ['completed', 'Selesai', completedCount],
                                ['on_the_way', 'OTW', otwCount],
                                ['scheduled', 'Belum', scheduledCount],
                                ['none', 'Tanpa Jadwal', companies.filter((c) => c.status === 'none').length],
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

                {/* 3. Map & Partner List Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-8 bg-white rounded-md p-4 border border-slate-200/80 space-y-3">
                        <div className="flex items-center justify-between px-1">
                            <span className="text-sm font-semibold text-ink flex items-center gap-2">
                                <MapPin className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                <span>Peta Kru &amp; Mitra Kabupaten Jember</span>
                            </span>
                            <span className="text-xs text-slate-500">Klik titik untuk detail penjemputan</span>
                        </div>
                        <div className="rounded-md overflow-hidden border border-slate-200">
                            <LiveTrackingMap markers={markers} height="540px" focusCoordinate={focusCoordinate} />
                        </div>
                    </div>

                    <div className="lg:col-span-4 bg-white rounded-md p-5 border border-slate-200/80 space-y-3">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <span className="text-sm font-semibold text-ink">Daftar Titik Mitra</span>
                            <span className="px-2 py-0.5 rounded-md bg-paper border border-slate-200/70 text-ink text-xs font-semibold tabular-nums">
                                {filteredCompanies.length}
                            </span>
                        </div>
                        <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                            {filteredCompanies.length > 0 ? (
                                filteredCompanies.map((c) => (
                                    <div
                                        key={c.id}
                                        className="p-3 rounded-md border border-slate-200/70 bg-paper/50 hover:bg-paper text-xs space-y-2 transition-colors"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="font-semibold text-ink truncate">{c.company_name}</div>
                                                <div className="text-xs text-slate-500 truncate flex items-center gap-1 mt-0.5">
                                                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                                                    <span className="truncate">{c.address}</span>
                                                </div>
                                            </div>
                                            <span
                                                className={`shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md border ${
                                                    c.status === 'completed'
                                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                                        : c.status === 'on_the_way'
                                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                        : c.status === 'scheduled'
                                                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                                }`}
                                            >
                                                {c.status === 'completed' && <Check className="w-3 h-3" aria-hidden="true" />}
                                                <span>
                                                    {c.status === 'completed'
                                                        ? 'Selesai'
                                                        : c.status === 'on_the_way'
                                                        ? 'OTW'
                                                        : c.status === 'scheduled'
                                                        ? 'Terjadwal'
                                                        : 'Tanpa Jadwal'}
                                                </span>
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60">
                                            {typeof c.latitude === 'number' && typeof c.longitude === 'number' && c.latitude !== 0 ? (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFocusCoordinate({ lat: c.latitude!, lng: c.longitude! });
                                                        window.scrollTo({ top: 140, behavior: 'smooth' });
                                                    }}
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-green-deep"
                                                >
                                                    <Navigation className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                                    <span>Fokus di Peta</span>
                                                </button>
                                            ) : (
                                                <span className="text-xs text-amber-700 font-medium">GPS Belum Diatur</span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setSelectedCompany(c)}
                                                className="inline-flex items-center gap-1 text-xs font-semibold text-green-deep hover:underline"
                                            >
                                                <span>Detail Data</span>
                                                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="p-6 text-center text-xs text-slate-500 bg-paper rounded-md border border-slate-200/70">
                                    Tidak ada mitra ditemukan
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 4. Pickups on the chosen date — with search & status filter */}
                <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-ink">Penjemputan {dateLabel}</h2>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                Menampilkan {filteredPickups.length} dari {pickups.length} penjemputan · {pickups.filter((p) => p.status === 'completed').length} selesai
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {evidenceCount > 0 && (
                                <a
                                    href={route('admin.monitoring.evidence', { date })}
                                    className="adm-btn adm-btn-outline adm-btn-sm"
                                >
                                    <Download className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                    <span>Unduh Bukti ({evidenceCount})</span>
                                </a>
                            )}
                        </div>
                    </div>

                    {/* Pickup Search & Status Filter Toolbar */}
                    {pickups.length > 0 && (
                        <div className="px-5 py-3 bg-paper/60 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="relative flex-1 max-w-md">
                                <label htmlFor="pickup-search" className="sr-only">Cari penjemputan</label>
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                                <input
                                    id="pickup-search"
                                    type="search"
                                    placeholder="Cari penjemputan (mitra, alamat, kru, plat nomor, catatan)..."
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
                        <div className="p-10 text-center text-sm text-slate-500">Tidak ada penjemputan pada tanggal ini.</div>
                    ) : filteredPickups.length === 0 ? (
                        <div className="p-10 text-center space-y-2">
                            <p className="text-sm font-medium text-ink">Tidak ada penjemputan yang cocok dengan pencarian.</p>
                            <button
                                type="button"
                                onClick={() => {
                                    setPickupSearch('');
                                    setPickupStatusFilter('all');
                                }}
                                className="adm-btn adm-btn-outline adm-btn-sm"
                            >
                                Reset Filter Penjemputan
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
                                        const st = PICKUP_STATUS[p.status] ?? PICKUP_STATUS.missed;
                                        const company = companies.find((c) => c.id === p.company_id);
                                        return (
                                            <tr key={p.id} className="hover:bg-paper/50 transition-colors">
                                                <td className="px-5 py-3.5 min-w-[200px]">
                                                    <div className="font-semibold text-ink">
                                                        {p.company_name ?? '—'}
                                                        {p.is_backup && (
                                                            <span className="ml-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                                                Cadangan
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-slate-500 truncate max-w-[280px]">{p.address}</div>
                                                </td>
                                                <td className="px-5 py-3.5">
                                                    <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md border ${st.cls}`}>
                                                        {st.label}
                                                    </span>
                                                    {p.note && <div className="text-xs text-slate-500 mt-1 max-w-[220px]">{p.note}</div>}
                                                </td>
                                                <td className="px-5 py-3.5 min-w-[160px]">
                                                    <div className="font-medium text-ink">{p.crew.length ? p.crew.join(', ') : '—'}</div>
                                                    {p.vehicle_plate && <div className="text-xs text-slate-500 tabular-nums">{p.vehicle_plate}</div>}
                                                </td>
                                                <td className="px-5 py-3.5 text-right whitespace-nowrap font-semibold text-ink tabular-nums">
                                                    {p.status === 'completed' ? `${p.total_weight} kg` : '—'}
                                                </td>
                                                <td className="px-5 py-3.5 whitespace-nowrap text-slate-600 tabular-nums">{p.updated_time ?? '—'}</td>
                                                <td className="px-5 py-3.5">
                                                    {p.evidence_url ? (
                                                        <div className="flex items-center gap-2">
                                                            <a
                                                                href={p.evidence_url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="block w-11 h-11 rounded-md overflow-hidden border border-slate-200 hover:ring-2 hover:ring-lime"
                                                                aria-label={`Foto bukti penjemputan ${p.company_name ?? ''}`}
                                                            >
                                                                <img src={p.evidence_url} alt="" loading="lazy" className="w-full h-full object-cover" />
                                                            </a>
                                                            <a
                                                                href={p.evidence_url}
                                                                download
                                                                className="inline-flex items-center gap-1 text-xs font-semibold text-green-deep hover:underline"
                                                            >
                                                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                                                <span>Unduh</span>
                                                            </a>
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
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
