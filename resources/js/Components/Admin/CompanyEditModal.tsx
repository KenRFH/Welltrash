import React, { useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { MapPin } from 'lucide-react';
import Modal from '@/Components/Modal';
import CompanyLocationPickerModal from '@/Components/CompanyLocationPickerModal';
import { compressImage } from '@/utils/compressImage';

export interface EditableCompany {
    id: number;
    company_name: string;
    legal_name?: string | null;
    representative_name?: string | null;
    representative_title?: string | null;
    pic_name: string;
    phone: string;
    business_category: string | null;
    address: string;
    latitude?: number | null;
    longitude?: number | null;
    subscription_plan: string;
    pickup_schedule: string[] | null;
    signed_mou_path: string | null;
    logo_path?: string | null;
    user?: { name: string; email: string } | null;
}

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const PLANS = ['Rumah Tangga (> 10km)', 'Reguler', 'Prime', 'Premium+'];
const maxDays = (plan: string) => (['Prime', 'Premium+'].includes(plan) ? 7 : 5);

/** Edit all details of one partner. Mount it only while open, so the form starts from the current data. */
export default function CompanyEditModal({ company, onClose }: { company: EditableCompany; onClose: () => void }) {
    const role = (usePage().props as any).auth?.user?.role;
    const canEditLogin = ['superadmin', 'director'].includes(role); // User::ACCOUNT_ROLES, enforced on the server
    const [picking, setPicking] = useState(false);
    const { data, setData, post, processing, errors } = useForm({
        company_name: company.company_name ?? '',
        legal_name: company.legal_name ?? '',
        representative_name: company.representative_name ?? '',
        representative_title: company.representative_title ?? '',
        pic_name: company.pic_name ?? '',
        phone: company.phone ?? '',
        email: company.user?.email ?? '',
        business_category: company.business_category ?? '',
        address: company.address ?? '',
        latitude: company.latitude ?? (null as number | null),
        longitude: company.longitude ?? (null as number | null),
        subscription_plan: company.subscription_plan ?? '',
        pickup_schedule: company.pickup_schedule ?? [],
        signed_mou: null as File | null,
        logo: null as File | null,
    });
    const err = errors as Record<string, string | undefined>;
    const scheduleError = Object.entries(err).find(([k]) => k.startsWith('pickup_schedule'))?.[1];

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('admin.companies.update', company.id), { forceFormData: true, preserveScroll: true, onSuccess: onClose });
    };

    const toggleDay = (day: string) =>
        setData('pickup_schedule', DAYS.filter((d) => (d === day) !== data.pickup_schedule.includes(d)));

    const input = 'mt-1 w-full rounded-md border-slate-300 text-sm focus:border-green-deep focus:ring-green-deep';
    const error = (key: string) => err[key] && <span className="block mt-1 text-xs text-rose-600">{err[key]}</span>;

    type TextKey = 'company_name' | 'legal_name' | 'representative_name' | 'representative_title' | 'pic_name' | 'phone' | 'email' | 'business_category';
    const text = (key: TextKey, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <label className="block">
            <span className="text-xs font-medium text-slate-600">{label}</span>
            <input className={input} maxLength={255} value={data[key]} onChange={(e) => setData(key, e.target.value)} {...props} />
            {error(key)}
        </label>
    );

    const file = (key: 'signed_mou' | 'logo', label: string, accept: string, current?: string | null) => (
        <label className="block">
            <span className="text-xs font-medium text-slate-600">{label}</span>
            <input
                type="file"
                accept={accept}
                className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-paper file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
                onChange={async (e) => {
                    const picked = e.target.files?.[0];
                    setData(key, picked ? await compressImage(picked, 1600, 1600, 0.8) : null);
                }}
            />
            <span className="block mt-1 text-xs text-slate-500">
                {data[key] ? `Dipilih: ${data[key]!.name}` : current ? 'Sudah ada. Kosongkan jika tidak diganti.' : 'Belum ada.'}
            </span>
            {error(key)}
        </label>
    );

    return (
        <>
            {/* hidden while the map picker is open: the dialog would treat clicks on the picker as "outside" and close */}
            <Modal show={!picking} onClose={onClose} maxWidth="2xl">
                {/* scrolls inside: the shared Modal centres its panel, which cuts off the top of anything taller than the screen */}
                <form onSubmit={submit} className="flex max-h-[85dvh] flex-col">
                    <h3 className="border-b border-slate-100 px-5 py-4 text-base font-semibold text-ink">Edit {company.company_name}</h3>

                    <div className="space-y-5 overflow-y-auto p-5">

                    <div className="grid gap-4 sm:grid-cols-2">
                        {text('company_name', 'Nama perusahaan', { required: true })}
                        {text('business_category', 'Kategori bisnis')}
                        {text('pic_name', 'Nama PIC', { required: true })}
                        {text('phone', 'Telepon / WhatsApp', { required: true, maxLength: 20 })}
                        {canEditLogin && (
                            <div className="sm:col-span-2">
                                {text('email', 'Email login dan laporan', { required: true, type: 'email' })}
                                {data.email !== (company.user?.email ?? '') && (
                                    <span className="block mt-1 text-xs text-amber-700">Mitra harus login dengan email baru ini. Password tetap sama.</span>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="space-y-3">
                        <label className="block">
                            <span className="text-xs font-medium text-slate-600">Alamat</span>
                            <textarea className={input} rows={2} maxLength={255} required value={data.address} onChange={(e) => setData('address', e.target.value)} />
                            {error('address')}
                        </label>
                        <div className="flex items-center justify-between gap-3 rounded-md bg-slate-50 border border-slate-200 px-3 py-2">
                            <span className="text-xs tabular-nums text-slate-600">
                                {data.latitude != null && data.longitude != null ? `${data.latitude}, ${data.longitude}` : 'Koordinat belum diatur'}
                            </span>
                            <button type="button" onClick={() => setPicking(true)} className="adm-btn adm-btn-outline adm-btn-sm">
                                <MapPin className="w-3.5 h-3.5 text-green-deep" aria-hidden="true" />
                                <span>Pilih di peta</span>
                            </button>
                        </div>
                        {error('latitude') || error('longitude')}
                    </div>

                    <div className="space-y-3">
                        <label className="block">
                            <span className="text-xs font-medium text-slate-600">Paket langganan</span>
                            <select className={input} required value={data.subscription_plan} onChange={(e) => setData('subscription_plan', e.target.value)}>
                                {!PLANS.includes(data.subscription_plan) && <option value={data.subscription_plan}>{data.subscription_plan || 'Pilih paket'}</option>}
                                {PLANS.map((plan) => <option key={plan} value={plan}>{plan} (maks. {maxDays(plan)} hari)</option>)}
                            </select>
                            {error('subscription_plan')}
                        </label>
                        <fieldset>
                            <legend className="text-xs font-medium text-slate-600">Hari penjemputan</legend>
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                                {DAYS.map((day) => (
                                    <label key={day} className="inline-flex items-center gap-2 text-sm text-ink">
                                        <input type="checkbox" className="rounded border-slate-300 text-green-deep focus:ring-green-deep" checked={data.pickup_schedule.includes(day)} onChange={() => toggleDay(day)} />
                                        {day}
                                    </label>
                                ))}
                            </div>
                            <p className="mt-2 text-xs text-slate-500">Jika hari diubah, penjemputan mulai hari ini yang belum dikerjakan disusun ulang.</p>
                            {scheduleError && <span className="block mt-1 text-xs text-rose-600">{scheduleError}</span>}
                        </fieldset>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">{text('legal_name', 'Nama badan hukum (untuk invoice)')}</div>
                        {text('representative_name', 'Nama penandatangan')}
                        {text('representative_title', 'Jabatan penandatangan')}
                        {file('signed_mou', 'File MoU (PDF/gambar, maks. 10 MB)', '.pdf,.jpg,.jpeg,.png', company.signed_mou_path)}
                        {file('logo', 'Logo (JPG/PNG/WEBP, maks. 2 MB)', '.jpg,.jpeg,.png,.webp', company.logo_path)}
                    </div>

                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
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
                companyName={data.company_name}
                initialLat={data.latitude}
                initialLng={data.longitude}
                onSaved={(lat, lng) => setData((d) => ({ ...d, latitude: lat, longitude: lng }))}
            />
        </>
    );
}
