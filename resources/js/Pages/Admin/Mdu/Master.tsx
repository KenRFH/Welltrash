import React, { useState } from 'react';
import { useForm } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Edit2, Plus } from 'lucide-react';

interface Material { id: number; name: string; price_per_kg: number; is_active: boolean; stock_kg: number | null }
interface Buyer { id: number; name: string; phone: string | null; is_active: boolean }
interface Props { materials: Material[]; buyers: Buyer[] }

const field = 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white';
const kg = (n: number | null) => (n ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });

/**
 * One editable list (materials or buyers): a row turns into an inline form when edited,
 * and the bottom row adds a new entry.
 */
function MasterList<T extends { id: number; name: string; is_active: boolean }>({
    title, rows, routeName, blank, toForm, extraHead, extraCell, extraInput,
}: {
    title: string;
    rows: T[];
    routeName: string;
    blank: Record<string, any>;
    toForm: (row: T) => Record<string, any>;
    extraHead: string;
    extraCell: (row: T) => React.ReactNode;
    extraInput: (data: any, set: (k: string, v: any) => void, formId: string) => React.ReactNode;
}) {
    const [editing, setEditing] = useState<number | 'new' | null>(null);
    const form = useForm<Record<string, any>>(blank);
    const formId = `form-${routeName}`;

    const start = (row: T | null) => {
        form.clearErrors();
        form.setData(row ? toForm(row) : blank);
        setEditing(row ? row.id : 'new');
    };
    const save = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(route(routeName, editing === 'new' ? undefined : editing!), { preserveScroll: true, onSuccess: () => setEditing(null) });
    };

    const editRow = (
        <tr className="bg-paper/60">
            <td className="py-2 px-4">
                <input form={formId} aria-label="Nama" required autoFocus value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} className={field} />
                {form.errors.name && <p className="text-[11px] text-rose-500 mt-1">{form.errors.name}</p>}
            </td>
            <td className="py-2 px-4">{extraInput(form.data, form.setData, formId)}</td>
            <td className="py-2 px-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <input form={formId} type="checkbox" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} className="rounded border-slate-300 text-green-deep" /> Aktif
                </label>
            </td>
            <td className="py-2 px-4 text-right whitespace-nowrap">
                <button type="button" onClick={() => setEditing(null)} className="adm-btn adm-btn-outline adm-btn-sm mr-1">Batal</button>
                <button type="submit" form={formId} disabled={form.processing} className="adm-btn adm-btn-primary adm-btn-sm">Simpan</button>
            </td>
        </tr>
    );

    return (
        <section className="bg-white rounded-md border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <h2 className="text-sm font-bold text-ink">{title}</h2>
                {editing !== 'new' && (
                    <button onClick={() => start(null)} className="adm-btn adm-btn-outline adm-btn-sm"><Plus /> Tambah</button>
                )}
            </div>
            <form id={formId} onSubmit={save} />
            <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                    <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/75">
                            <th className="py-3 px-4">Nama</th>
                            <th className="py-3 px-4">{extraHead}</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4"><span className="sr-only">Aksi</span></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {rows.map((row) => editing === row.id ? <React.Fragment key={row.id}>{editRow}</React.Fragment> : (
                            <tr key={row.id} className={row.is_active ? '' : 'text-slate-400'}>
                                <td className="py-3 px-4 font-semibold">{row.name}</td>
                                <td className="py-3 px-4">{extraCell(row)}</td>
                                <td className="py-3 px-4">{row.is_active ? 'Aktif' : 'Nonaktif'}</td>
                                <td className="py-3 px-4 text-right">
                                    <button onClick={() => start(row)} aria-label={`Ubah ${row.name}`} className="p-1.5 text-slate-500 hover:text-green-deep"><Edit2 className="w-3.5 h-3.5" /></button>
                                </td>
                            </tr>
                        ))}
                        {editing === 'new' && editRow}
                        {rows.length === 0 && editing !== 'new' && (
                            <tr><td colSpan={4} className="py-6 text-center text-slate-400 font-semibold">Belum ada data</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

export default function Master({ materials, buyers }: Props) {
    return (
        <AdminLayout title="Material & Pembeli" subtitle="Daftar material daur ulang, harga acuan per kg, dan pembeli" activeTab="mdu-master">
            <div className="grid gap-6 xl:grid-cols-2 items-start">
                <MasterList<Material>
                    title="Material"
                    rows={materials}
                    routeName="admin.mdu.materials.save"
                    blank={{ name: '', price_per_kg: 0, is_active: true }}
                    toForm={(m) => ({ name: m.name, price_per_kg: m.price_per_kg, is_active: m.is_active })}
                    extraHead="Harga acuan/kg · stok"
                    extraCell={(m) => (
                        <span className="tabular-nums">
                            {m.price_per_kg ? `Rp${m.price_per_kg.toLocaleString('id-ID')}` : <span className="text-amber-600">Belum diisi</span>}
                            <span className="text-slate-400"> · {kg(m.stock_kg)} kg</span>
                        </span>
                    )}
                    extraInput={(d, set, formId) => (
                        <input form={formId} aria-label="Harga acuan per kg (Rp)" type="number" min={0} required value={d.price_per_kg} onChange={(e) => set('price_per_kg', Number(e.target.value))} className={field} />
                    )}
                />
                <MasterList<Buyer>
                    title="Pembeli"
                    rows={buyers}
                    routeName="admin.mdu.buyers.save"
                    blank={{ name: '', phone: '', is_active: true }}
                    toForm={(b) => ({ name: b.name, phone: b.phone ?? '', is_active: b.is_active })}
                    extraHead="Telepon"
                    extraCell={(b) => b.phone || '–'}
                    extraInput={(d, set, formId) => (
                        <input form={formId} aria-label="Telepon" value={d.phone} onChange={(e) => set('phone', e.target.value)} className={field} />
                    )}
                />
            </div>
        </AdminLayout>
    );
}
