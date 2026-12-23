import React, { useState } from 'react';
import { Link, router, useForm } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import StatCard from '@/Components/Admin/StatCard';
import { Banknote, Boxes, Download, PackageCheck, Plus, Recycle, Trash2, X } from 'lucide-react';

interface Material { id: number; name: string; price_per_kg: number; is_active: boolean; stock_kg: number | null }
interface Named { id: number; name: string }
type MovementType = 'sort' | 'sale' | 'adjust';
interface Movement {
    id: number; date: string; type: MovementType; kg: number; price_per_kg: number | null; note: string | null; photo_url: string | null;
    material: Named | null; buyer: Named | null; user: Named | null;
    finance_synced_at: string | null; finance_error: string | null;
}
interface PageLink { url: string | null; label: string; active: boolean }
interface Props {
    materials: Material[];
    buyers: Named[];
    totals: { anorganic_in_kg: number; sorted_kg: number; sold_kg: number; revenue: number; recovery_pct: number | null };
    movements: { data: Movement[]; links: PageLink[]; current_page: number; last_page: number; total: number };
    filters: { month: string; type: '' | MovementType; material: number | '' };
    canAdjust: boolean;
    financeEnabled: boolean;
}

const TYPE_LABEL: Record<MovementType, string> = { sort: 'Pilah', sale: 'Jual', adjust: 'Koreksi' };
const TYPE_TONE: Record<MovementType, string> = {
    sort: 'bg-emerald-50 text-emerald-700', sale: 'bg-sky-50 text-sky-700', adjust: 'bg-amber-50 text-amber-700',
};
const kg = (n: number | null) => (n ?? 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
const rp = (n: number) => 'Rp' + n.toLocaleString('id-ID');
const field = 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white';
const today = () => new Date().toLocaleDateString('en-CA');

export default function Index({ materials, buyers, totals, movements, filters, canAdjust, financeEnabled }: Props) {
    const [open, setOpen] = useState(false);
    const form = useForm({
        type: 'sort' as MovementType, mdu_material_id: '', kg: '', mdu_buyer_id: '', price_per_kg: '',
        date: today(), note: '', photo: null as File | null,
    });
    const active = materials.filter((m) => m.is_active);

    const setFilter = (key: keyof Props['filters'], value: string) =>
        router.get(route('admin.mdu.index'), { ...filters, [key]: value }, { preserveState: true, preserveScroll: true, replace: true });

    const pickMaterial = (id: string) => {
        form.setData((d) => ({ ...d, mdu_material_id: id, price_per_kg: String(materials.find((m) => String(m.id) === id)?.price_per_kg || '') }));
    };

    const openForm = (type: MovementType) => {
        form.reset();
        form.clearErrors();
        form.setData((d) => ({ ...d, type, date: today() }));
        setOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(route('admin.mdu.movements.store'), { forceFormData: true, preserveScroll: true, onSuccess: () => setOpen(false) });
    };

    const remove = (m: Movement) => {
        if (confirm(`Hapus catatan ${TYPE_LABEL[m.type].toLowerCase()} ${m.material?.name} ${kg(Math.abs(m.kg))} kg (${m.date})?`)) {
            router.delete(route('admin.mdu.movements.destroy', m.id), { preserveScroll: true });
        }
    };

    const selected = materials.find((m) => String(m.id) === form.data.mdu_material_id);

    return (
        <AdminLayout
            title="Stok & Penjualan MDU"
            subtitle="Material daur ulang: hasil pilah, stok gudang, dan penjualan ke pembeli"
            activeTab="mdu"
            headerAction={
                <div className="flex gap-2">
                    <a href={route('admin.mdu.export', filters)} className="adm-btn adm-btn-outline">
                        <Download /> <span className="hidden sm:inline">Export CSV</span>
                    </a>
                    <button onClick={() => openForm('sort')} className="adm-btn adm-btn-primary">
                        <Plus /> <span>Catat</span>
                    </button>
                </div>
            }
        >
            <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard index={0} tone="brand" icon={Banknote} label="Pendapatan bulan ini" value={rp(totals.revenue)} />
                    <StatCard index={1} tone="ok" icon={Recycle} label="Terpilah" value={kg(totals.sorted_kg)} unit="kg" />
                    <StatCard index={2} tone="info" icon={PackageCheck} label="Terjual" value={kg(totals.sold_kg)} unit="kg" />
                    <StatCard
                        index={3}
                        tone="neutral"
                        icon={Boxes}
                        label="Recovery rate"
                        value={totals.recovery_pct === null ? '–' : kg(totals.recovery_pct)}
                        unit={totals.recovery_pct === null ? undefined : '%'}
                        note={`terjual dari ${kg(totals.anorganic_in_kg)} kg anorganik dijemput`}
                    />
                </div>

                <section className="bg-white rounded-md border border-slate-200/80 shadow-2xs">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                        <h2 className="text-sm font-bold text-ink">Stok gudang sekarang</h2>
                        <Link href={route('admin.mdu.master')} className="text-xs font-semibold text-green-deep hover:underline">Atur material & harga</Link>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">
                        {materials.map((m) => (
                            <div key={m.id} className="px-4 py-3 border-b border-r border-slate-100">
                                <p className="text-xs font-semibold text-slate-500 truncate">{m.name}{!m.is_active && ' (nonaktif)'}</p>
                                <p className="text-lg font-bold tabular-nums text-ink">{kg(m.stock_kg)} <span className="text-xs font-semibold text-slate-400">kg</span></p>
                                <p className="text-[11px] text-slate-400">{m.price_per_kg ? `${rp(m.price_per_kg)}/kg` : 'Harga belum diisi'}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="bg-white rounded-md border border-slate-200/80 shadow-2xs overflow-hidden">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
                        <h2 className="text-sm font-bold text-ink">Buku stok <span className="font-medium text-slate-400">· {movements.total} catatan</span></h2>
                        <div className="flex flex-wrap items-center gap-2">
                            <input type="month" aria-label="Bulan" value={filters.month} onChange={(e) => e.target.value && setFilter('month', e.target.value)} className={`${field} !w-auto`} />
                            <select aria-label="Material" value={filters.material} onChange={(e) => setFilter('material', e.target.value)} className={`${field} !w-auto pr-8`}>
                                <option value="">Semua material</option>
                                {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </select>
                            <div className="adm-seg" role="group" aria-label="Filter jenis">
                                {([['', 'Semua'], ['sort', 'Pilah'], ['sale', 'Jual'], ['adjust', 'Koreksi']] as const).map(([key, label]) => (
                                    <button key={key} type="button" onClick={() => setFilter('type', key)} aria-pressed={filters.type === key} className="adm-seg-item">{label}</button>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-700">
                            <thead>
                                <tr className="border-b border-slate-100 bg-slate-50/75">
                                    <th className="py-3 px-4">Tanggal</th>
                                    <th className="py-3 px-4">Jenis</th>
                                    <th className="py-3 px-4">Material</th>
                                    <th className="py-3 px-4 text-right">Kg</th>
                                    <th className="py-3 px-4 text-right">Total</th>
                                    <th className="py-3 px-4">Pembeli / catatan</th>
                                    <th className="py-3 px-4">Oleh</th>
                                    {canAdjust && <th className="py-3 px-4"><span className="sr-only">Aksi</span></th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {movements.data.length === 0 ? (
                                    <tr><td colSpan={8} className="py-8 text-center text-slate-400 font-semibold">Belum ada catatan di bulan ini</td></tr>
                                ) : movements.data.map((m) => (
                                    <tr key={m.id} className="hover:bg-slate-50/60">
                                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">{new Date(m.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</td>
                                        <td className="py-3 px-4"><span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${TYPE_TONE[m.type]}`}>{TYPE_LABEL[m.type]}</span></td>
                                        <td className="py-3 px-4 font-semibold text-ink">{m.material?.name}</td>
                                        <td className={`py-3 px-4 text-right tabular-nums font-semibold ${m.kg < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{m.kg > 0 ? '+' : ''}{kg(m.kg)}</td>
                                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                                            {m.type === 'sale' && m.price_per_kg ? (
                                                <>
                                                    <div className="font-semibold">{rp(Math.round(-m.kg * m.price_per_kg))}</div>
                                                    <div className="text-[11px] text-slate-400">@{rp(m.price_per_kg)}</div>
                                                    {financeEnabled && (
                                                        <div className={`text-[11px] font-semibold whitespace-normal max-w-[180px] ml-auto ${m.finance_synced_at ? 'text-emerald-700' : m.finance_error ? 'text-rose-600' : 'text-slate-400'}`}>
                                                            {m.finance_synced_at ? 'Masuk Finance' : m.finance_error ?? 'Menunggu Finance'}
                                                        </div>
                                                    )}
                                                </>
                                            ) : '–'}
                                        </td>
                                        <td className="py-3 px-4 max-w-[260px]">
                                            {m.buyer && <div className="font-semibold">{m.buyer.name}</div>}
                                            {m.note && <div className="text-slate-500 truncate" title={m.note}>{m.note}</div>}
                                            {m.photo_url && <a href={m.photo_url} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-green-deep hover:underline">Lihat foto</a>}
                                        </td>
                                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{m.user?.name ?? '–'}</td>
                                        {canAdjust && (
                                            <td className="py-3 px-4 text-right">
                                                <button onClick={() => remove(m)} aria-label="Hapus catatan" className="p-1.5 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {movements.last_page > 1 && (
                        <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-slate-400 font-medium">Halaman {movements.current_page} dari {movements.last_page}</p>
                            <div className="flex flex-wrap gap-1">
                                {movements.links.map((link, i) => link.url ? (
                                    <Link key={i} href={link.url} preserveScroll className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${link.active ? 'bg-green-deep text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`} dangerouslySetInnerHTML={{ __html: link.label }} />
                                ) : (
                                    <span key={i} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-50" dangerouslySetInnerHTML={{ __html: link.label }} />
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs" role="dialog" aria-modal="true" aria-labelledby="mdu-form-title">
                    <div className="bg-white rounded-md max-w-md w-full p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <h3 id="mdu-form-title" className="text-base font-bold text-ink">Catat {TYPE_LABEL[form.data.type].toLowerCase()}</h3>
                            <button onClick={() => setOpen(false)} aria-label="Tutup" className="p-1.5 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
                        </div>
                        <form onSubmit={submit} className="mt-4 space-y-3">
                            <div className="adm-seg w-full" role="group" aria-label="Jenis catatan">
                                {(['sort', 'sale', ...(canAdjust ? ['adjust'] : [])] as MovementType[]).map((t) => (
                                    <button key={t} type="button" onClick={() => form.setData('type', t)} aria-pressed={form.data.type === t} className="adm-seg-item flex-1 justify-center">{TYPE_LABEL[t]}</button>
                                ))}
                            </div>

                            <div>
                                <label htmlFor="mdu-material" className="block text-xs font-bold text-slate-700 mb-1">Material *</label>
                                <select id="mdu-material" required value={form.data.mdu_material_id} onChange={(e) => pickMaterial(e.target.value)} className={field}>
                                    <option value="">Pilih material</option>
                                    {active.map((m) => <option key={m.id} value={m.id}>{m.name} · stok {kg(m.stock_kg)} kg</option>)}
                                </select>
                                {form.errors.mdu_material_id && <p className="text-[11px] text-rose-500 mt-1">{form.errors.mdu_material_id}</p>}
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label htmlFor="mdu-kg" className="block text-xs font-bold text-slate-700 mb-1">Berat (kg) *</label>
                                    <input id="mdu-kg" type="number" required step="0.01" min={form.data.type === 'adjust' ? undefined : 0.01} value={form.data.kg} onChange={(e) => form.setData('kg', e.target.value)} className={field} />
                                    {form.data.type === 'adjust' && <p className="text-[10px] text-slate-400 mt-1">Negatif untuk mengurangi stok.</p>}
                                    {form.errors.kg && <p className="text-[11px] text-rose-500 mt-1">{form.errors.kg}</p>}
                                </div>
                                <div>
                                    <label htmlFor="mdu-date" className="block text-xs font-bold text-slate-700 mb-1">Tanggal *</label>
                                    <input id="mdu-date" type="date" required max={today()} value={form.data.date} onChange={(e) => form.setData('date', e.target.value)} className={field} />
                                    {form.errors.date && <p className="text-[11px] text-rose-500 mt-1">{form.errors.date}</p>}
                                </div>
                            </div>

                            {form.data.type === 'sale' && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label htmlFor="mdu-buyer" className="block text-xs font-bold text-slate-700 mb-1">Pembeli *</label>
                                        <select id="mdu-buyer" required value={form.data.mdu_buyer_id} onChange={(e) => form.setData('mdu_buyer_id', e.target.value)} className={field}>
                                            <option value="">Pilih pembeli</option>
                                            {buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                                        </select>
                                        {buyers.length === 0 && <Link href={route('admin.mdu.master')} className="text-[11px] font-semibold text-green-deep hover:underline">Tambah pembeli dulu</Link>}
                                        {form.errors.mdu_buyer_id && <p className="text-[11px] text-rose-500 mt-1">{form.errors.mdu_buyer_id}</p>}
                                    </div>
                                    <div>
                                        <label htmlFor="mdu-price" className="block text-xs font-bold text-slate-700 mb-1">Harga/kg (Rp) *</label>
                                        <input id="mdu-price" type="number" required min={1} value={form.data.price_per_kg} onChange={(e) => form.setData('price_per_kg', e.target.value)} className={field} />
                                        {form.errors.price_per_kg && <p className="text-[11px] text-rose-500 mt-1">{form.errors.price_per_kg}</p>}
                                    </div>
                                </div>
                            )}
                            {form.data.type === 'sale' && Number(form.data.kg) > 0 && Number(form.data.price_per_kg) > 0 && (
                                <p className="text-xs font-semibold text-slate-600">Total: {rp(Math.round(Number(form.data.kg) * Number(form.data.price_per_kg)))}</p>
                            )}

                            <div>
                                <label htmlFor="mdu-note" className="block text-xs font-bold text-slate-700 mb-1">Catatan{form.data.type === 'adjust' && ' *'}</label>
                                <textarea id="mdu-note" rows={2} required={form.data.type === 'adjust'} value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} placeholder={form.data.type === 'adjust' ? 'Alasan koreksi, mis. stok awal / hasil timbang ulang' : ''} className={field} />
                                {form.errors.note && <p className="text-[11px] text-rose-500 mt-1">{form.errors.note}</p>}
                            </div>

                            <div>
                                <label htmlFor="mdu-photo" className="block text-xs font-bold text-slate-700 mb-1">Foto {form.data.type === 'sale' ? 'nota' : 'timbangan'}</label>
                                <input id="mdu-photo" type="file" accept="image/*" onChange={(e) => form.setData('photo', e.target.files?.[0] ?? null)} className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold" />
                                {form.errors.photo && <p className="text-[11px] text-rose-500 mt-1">{form.errors.photo}</p>}
                            </div>

                            {selected && form.data.type !== 'sort' && (
                                <p className="text-[11px] text-slate-500">Stok {selected.name} sekarang {kg(selected.stock_kg)} kg.</p>
                            )}

                            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setOpen(false)} className="adm-btn adm-btn-outline adm-btn-sm">Batal</button>
                                <button type="submit" disabled={form.processing} className="adm-btn adm-btn-primary adm-btn-sm">{form.processing ? 'Menyimpan…' : 'Simpan'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
