import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import Modal from '@/Components/Modal';
import CompanyLocationPickerModal from '@/Components/CompanyLocationPickerModal';

export interface PickupPoint {
    id: number;
    name: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    is_active: boolean;
}

/** Admin list of a partner's pickup points. Each active point gets its own pickup on every scheduled day. */
export default function PickupPointsCard({ companyId, companyName, points }: { companyId: number; companyName: string; points: PickupPoint[] }) {
    const [editing, setEditing] = useState<PickupPoint | 'new' | null>(null);

    const remove = (p: PickupPoint) => {
        if (!confirm(`Hapus titik "${p.name}"? Jadwal mendatang titik ini ikut dihapus.`)) return;
        router.delete(route('admin.companies.points.destroy', [companyId, p.id]), { preserveScroll: true });
    };

    return (
        <section className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-green-deep shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-ink">Titik Penjemputan</h3>
                </div>
                <button type="button" onClick={() => setEditing('new')} className="adm-btn adm-btn-outline adm-btn-sm">
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tambah titik</span>
                </button>
            </div>

            {points.length === 0 ? (
                <p className="px-5 py-4 text-xs text-slate-500">
                    Belum ada titik tambahan. Penjemputan memakai alamat dan koordinat mitra di atas (satu penjemputan per hari).
                </p>
            ) : (
                <ul className="divide-y divide-slate-100">
                    {points.map((p) => (
                        <li key={p.id} className="px-5 py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-ink flex items-center gap-2">
                                    {p.name}
                                    {!p.is_active && (
                                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">Nonaktif</span>
                                    )}
                                </p>
                                <p className="text-xs text-slate-500">{p.address || 'Alamat belum diisi'}</p>
                                <p className="text-xs tabular-nums mt-0.5">
                                    {p.latitude != null && p.longitude != null ? (
                                        <a
                                            href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-green-deep hover:underline"
                                        >
                                            {p.latitude}, {p.longitude}
                                        </a>
                                    ) : (
                                        <span className="text-amber-700 font-medium">Koordinat belum diatur</span>
                                    )}
                                </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <button type="button" onClick={() => setEditing(p)} className="p-2 rounded-md text-slate-500 hover:bg-slate-100" aria-label={`Ubah ${p.name}`}>
                                    <Pencil className="w-4 h-4" />
                                </button>
                                <button type="button" onClick={() => remove(p)} className="p-2 rounded-md text-rose-600 hover:bg-rose-50" aria-label={`Hapus ${p.name}`}>
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {points.length > 0 && (
                <p className="px-5 py-3 border-t border-slate-100 text-[11px] text-slate-500">
                    Setiap titik aktif dijemput dan ditimbang terpisah pada hari jadwal mitra.
                </p>
            )}

            {editing && (
                <PointForm
                    key={editing === 'new' ? 'new' : editing.id}
                    companyId={companyId}
                    companyName={companyName}
                    point={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                />
            )}
        </section>
    );
}

function PointForm({ companyId, companyName, point, onClose }: { companyId: number; companyName: string; point: PickupPoint | null; onClose: () => void }) {
    const [picking, setPicking] = useState(false);
    const { data, setData, post, patch, processing, errors } = useForm({
        name: point?.name ?? '',
        address: point?.address ?? '',
        latitude: point?.latitude ?? (null as number | null),
        longitude: point?.longitude ?? (null as number | null),
        is_active: point?.is_active ?? true,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: onClose };
        if (point) patch(route('admin.companies.points.update', [companyId, point.id]), opts);
        else post(route('admin.companies.points.store', companyId), opts);
    };

    const input = 'w-full rounded-md border-slate-300 text-sm focus:border-green-deep focus:ring-green-deep';

    return (
        <>
            {/* hidden while the map picker is open: the dialog would treat clicks on the picker as "outside" and close */}
            <Modal show={!picking} onClose={onClose} maxWidth="md">
                <form onSubmit={submit} className="p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-ink">{point ? 'Ubah titik penjemputan' : 'Tambah titik penjemputan'}</h3>

                    <label className="block">
                        <span className="text-xs font-medium text-slate-600">Nama titik</span>
                        <input className={input} value={data.name} onChange={(e) => setData('name', e.target.value)} placeholder="Mis. Dapur utama" required />
                        {errors.name && <span className="text-xs text-rose-600">{errors.name}</span>}
                    </label>

                    <label className="block">
                        <span className="text-xs font-medium text-slate-600">Alamat</span>
                        <textarea className={input} rows={2} value={data.address} onChange={(e) => setData('address', e.target.value)} />
                        {errors.address && <span className="text-xs text-rose-600">{errors.address}</span>}
                    </label>

                    <div className="flex items-center justify-between gap-3 rounded-md bg-slate-50 border border-slate-200 px-3 py-2">
                        <span className="text-xs tabular-nums text-slate-600">
                            {data.latitude != null && data.longitude != null ? `${data.latitude.toFixed(6)}, ${data.longitude.toFixed(6)}` : 'Koordinat belum diatur'}
                        </span>
                        <button type="button" onClick={() => setPicking(true)} className="adm-btn adm-btn-outline adm-btn-sm">
                            <MapPin className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                            <span>Pilih di peta</span>
                        </button>
                    </div>
                    {(errors.latitude || errors.longitude) && <span className="text-xs text-rose-600">{errors.latitude || errors.longitude}</span>}

                    {point && (
                        <label className="flex items-center gap-2 text-xs text-slate-700">
                            <input type="checkbox" className="rounded border-slate-300 text-green-deep focus:ring-green-deep" checked={data.is_active} onChange={(e) => setData('is_active', e.target.checked)} />
                            Aktif (dijadwalkan setiap hari jemput)
                        </label>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={onClose} className="adm-btn adm-btn-outline">Batal</button>
                        <button type="submit" disabled={processing} className="adm-btn adm-btn-primary">
                            {processing ? 'Menyimpan…' : 'Simpan'}
                        </button>
                    </div>
                </form>
            </Modal>

            <CompanyLocationPickerModal
                isOpen={picking}
                onClose={() => setPicking(false)}
                companyName={`${companyName} — ${data.name || 'titik baru'}`}
                initialLat={data.latitude}
                initialLng={data.longitude}
                onSaved={(lat, lng) => {
                    setData((d) => ({ ...d, latitude: lat, longitude: lng }));
                }}
            />
        </>
    );
}
