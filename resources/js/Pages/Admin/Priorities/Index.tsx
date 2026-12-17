import React, { useEffect, useMemo, useState } from 'react';
import { router } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Search, Star, Truck } from 'lucide-react';

interface Vehicle { id: number; name: string; license_plate: string }
interface Company { id: number; company_name: string; address: string | null }

interface Props {
    date: string;
    vehicles: Vehicle[];
    priorities: Record<number, number[]>; // vehicle_id -> company ids for this date
    companies: Company[];
    scheduledCompanyIds: number[];
}

export default function PrioritiesIndex({ date, vehicles, priorities, companies, scheduledCompanyIds }: Props) {
    const [vehicleId, setVehicleId] = useState<number | null>(vehicles[0]?.id ?? null);
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [query, setQuery] = useState('');
    const [saving, setSaving] = useState(false);

    // Switching vehicle or date (or a save coming back) loads that vehicle's saved list.
    useEffect(() => {
        setSelected(new Set(vehicleId ? priorities[vehicleId] ?? [] : []));
    }, [vehicleId, priorities]);

    const saved = new Set(vehicleId ? priorities[vehicleId] ?? [] : []);
    const dirty = selected.size !== saved.size || [...selected].some(id => !saved.has(id));

    const scheduled = useMemo(() => new Set(scheduledCompanyIds), [scheduledCompanyIds]);
    // Scheduled that day first (only those reach the crew's list), then A–Z as the server sent them.
    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return companies
            .filter(c => !q || c.company_name.toLowerCase().includes(q) || (c.address ?? '').toLowerCase().includes(q))
            .sort((a, b) => Number(scheduled.has(b.id)) - Number(scheduled.has(a.id)));
    }, [companies, query, scheduled]);

    const toggle = (id: number) => setSelected(prev => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
    });

    const changeDate = (d: string) => router.get(route('admin.priorities.index'), { date: d }, { preserveState: true });

    const save = () => {
        if (!vehicleId) return;
        router.put(route('admin.priorities.update'), { date, vehicle_id: vehicleId, company_ids: [...selected] }, {
            preserveScroll: true,
            preserveState: true,
            onStart: () => setSaving(true),
            onFinish: () => setSaving(false),
        });
    };

    const byId = useMemo(() => new Map(companies.map(c => [c.id, c])), [companies]);

    return (
        <AdminLayout title="Prioritas Mitra" activeTab="priorities" subtitle="Atur mitra yang dijemput lebih dulu oleh tiap kendaraan, per tanggal operasional">
            <div className="space-y-4">
                <div className="bg-white rounded-md border border-slate-200/80 p-4 shadow-2xs flex flex-wrap items-center gap-3">
                    <label htmlFor="priority-date" className="text-xs font-semibold text-slate-500">Tanggal</label>
                    <input
                        id="priority-date"
                        type="date"
                        value={date}
                        onChange={e => e.target.value && changeDate(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                    />
                    {vehicles.length > 0 && (
                        <div className="adm-seg" role="group" aria-label="Kendaraan">
                            {vehicles.map(v => (
                                <button key={v.id} type="button" onClick={() => setVehicleId(v.id)} aria-pressed={vehicleId === v.id} className="adm-seg-item" title={v.name}>
                                    {v.license_plate} <span className="adm-seg-count">{priorities[v.id]?.length ?? 0}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {!vehicleId ? (
                    <div className="bg-white rounded-md border border-slate-200/80 p-10 text-center text-sm text-slate-500">
                        Belum ada kendaraan aktif.
                    </div>
                ) : (
                    <div className="bg-white rounded-md border border-slate-200/80 shadow-2xs overflow-hidden">
                        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <h2 className="text-sm font-bold text-slate-900">
                                    {selected.size} mitra prioritas &middot; {vehicles.find(v => v.id === vehicleId)?.license_plate}
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5 truncate">
                                    {selected.size === 0
                                        ? 'Belum ada. Semua mitra tampil sebagai mitra umum di aplikasi kru.'
                                        : [...selected].map(id => byId.get(id)?.company_name).filter(Boolean).join(', ')}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                {selected.size > 0 && (
                                    <button type="button" onClick={() => setSelected(new Set())} className="adm-btn adm-btn-outline adm-btn-sm">Kosongkan</button>
                                )}
                                <button type="button" onClick={save} disabled={!dirty || saving} className="adm-btn adm-btn-primary adm-btn-sm disabled:opacity-50">
                                    {saving ? 'Menyimpan…' : 'Simpan Prioritas'}
                                </button>
                            </div>
                        </div>

                        <div className="px-5 py-3 border-b border-slate-100">
                            <div className="relative">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
                                <input
                                    type="search"
                                    value={query}
                                    onChange={e => setQuery(e.target.value)}
                                    placeholder="Cari mitra atau alamat"
                                    aria-label="Cari mitra"
                                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                                />
                            </div>
                        </div>

                        <ul className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
                            {shown.map(c => {
                                const on = selected.has(c.id);
                                // Saved plans of the other vehicles that date, so one mitra isn't sent two trucks by accident.
                                const plannedElsewhere = vehicles.filter(v => v.id !== vehicleId && priorities[v.id]?.includes(c.id)).map(v => v.license_plate);
                                return (
                                    <li key={c.id}>
                                        <label className={`flex items-center gap-3 px-5 py-2.5 cursor-pointer transition-colors ${on ? 'bg-amber-50' : 'hover:bg-slate-50'}`}>
                                            <input type="checkbox" checked={on} onChange={() => toggle(c.id)} className="rounded border-slate-300 text-amber-600 focus:ring-amber-500" />
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                                                    {on && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden />}
                                                    {c.company_name}
                                                </span>
                                                {c.address && <span className="block text-xs text-slate-500 truncate">{c.address}</span>}
                                                {plannedElsewhere.length > 0 && (
                                                    <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-sky-700">
                                                        <Truck className="w-3.5 h-3.5" aria-hidden />
                                                        Sudah diplan untuk {plannedElsewhere.join(', ')}
                                                    </span>
                                                )}
                                            </span>
                                            {scheduled.has(c.id)
                                                ? <span className="shrink-0 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">Ada jadwal</span>
                                                : <span className="shrink-0 text-[11px] text-slate-400">Tidak ada jadwal</span>}
                                        </label>
                                    </li>
                                );
                            })}
                            {shown.length === 0 && <li className="px-5 py-10 text-center text-sm text-slate-500">Tidak ada mitra yang cocok.</li>}
                        </ul>
                    </div>
                )}
            </div>
        </AdminLayout>
    );
}
