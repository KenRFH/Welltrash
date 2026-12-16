import React, { useState } from 'react';
import { Head, useForm, Link, router, usePage } from '@inertiajs/react';
import CompanyLocationPickerModal from '@/Components/CompanyLocationPickerModal';
import CompanyLayout from '@/Layouts/CompanyLayout';
import LottieAnim from '@/Components/LottieAnim';
import {
    User,
    Phone,
    MapPin,
    CheckCircle2,
    Check,
    AlertTriangle,
    Mail,
    Camera,
    Navigation,
} from 'lucide-react';

interface Props {
    company: {
        id: number;
        company_name: string;
        pic_name: string;
        business_category: string;
        subscription_plan: string;
        subscription_status: string;
        subscription_end_date: string | null;
        address: string;
        phone: string;
        logo_path?: string | null;
        latitude?: number | null;
        longitude?: number | null;
    };
    email: string;
    pickup_points?: { id: number; name: string; address: string | null; latitude: number | null; longitude: number | null }[];
    auth: {
        user: { name: string };
    };
}

const PLANS = [
    {
        name: 'Rumah Tangga (> 10km)',
        tagline: 'Residensial & Komunitas',
        days: 'Hingga 5 Hari/Minggu',
        features: ['Ritase berkala CleanUP', 'Laporan rekap bulanan', 'Pakan larva BSF'],
    },
    {
        name: 'Reguler',
        tagline: 'Usaha Kecil & Kafe',
        days: 'Hingga 5 Hari/Minggu',
        features: ['Ritase rutin terjadwal', 'Dashboard & analitik fraksi', 'Unduh laporan PDF'],
    },
    {
        name: 'Prime',
        tagline: 'Restoran & Swalayan',
        days: 'Hingga 7 Hari/Minggu',
        features: ['Prioritas armada setiap hari', 'Log kegiatan & foto verifikasi', 'Sertifikat sirkuler ESG'],
    },
    {
        name: 'Premium+',
        tagline: 'Hotel, Mall & Industri',
        days: 'Setiap Hari (Fleksibel)',
        features: ['Armada dedicated harian', 'Konsultasi zero-waste', 'Laporan ESG audit-ready'],
    },
];

export default function Mitra({ auth, company, email, pickup_points = [] }: Props) {
    const { errors: pageErrors } = usePage().props as { errors: Record<string, string> };
    const [uploading, setUploading] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [savingPoint, setSavingPoint] = useState(false);

    const hasPoint = typeof company.latitude === 'number' && typeof company.longitude === 'number' && company.latitude !== 0;
    const initials = (company.company_name || 'WT').split(' ').map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

    const handleLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setUploading(true);
        router.post(route('company.mitra.logo'), { logo: file }, {
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => setUploading(false),
        });
    };

    const savePoint = (lat: number, lng: number) => {
        setSavingPoint(true);
        router.patch(route('company.mitra.coordinates'), { latitude: lat, longitude: lng }, {
            preserveScroll: true,
            onFinish: () => setSavingPoint(false),
        });
    };

    const { data, setData, post, processing, errors } = useForm({
        subscription_plan: company.subscription_plan,
    });

    const { post: postUnsub, processing: unsubProcessing } = useForm({});

    const handleUpgrade = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('company.mitra.upgrade'), {
            preserveScroll: true,
            onSuccess: () => alert('Permintaan upgrade layanan berhasil diajukan ke sistem WellTrash.'),
        });
    };

    const handleUnsubscribe = () => {
        if (
            confirm(
                'Apakah Anda yakin ingin membatalkan berlangganan? Akun Anda akan dinonaktifkan dan kehilangan akses dashboard.'
            )
        ) {
            postUnsub(route('company.unsubscribe'));
        }
    };

    return (
        <CompanyLayout
            activeTab="mitra"
            title="Profil & Kemitraan Bisnis"
            subtitle="Detail entitas terdaftar, tingkat paket layanan kemitraan, dan konfigurasi profil."
            company={company}
            userName={auth.user?.name}
        >
            <section className="bg-white rounded-lg border border-slate-200">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 sm:p-5 border-b border-slate-100">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="relative shrink-0">
                            {company.logo_path ? (
                                <img src={`/storage/${company.logo_path}`} alt={`Logo ${company.company_name}`} className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg object-cover border border-slate-200" />
                            ) : (
                                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-green-deep text-lime font-medium text-xl flex items-center justify-center" aria-hidden="true">{initials}</div>
                            )}
                            <label className={`absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-md bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 hover:text-ink focus-within:ring-2 focus-within:ring-green-deep/40 ${uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'}`}>
                                <Camera className="w-3.5 h-3.5" />
                                <span className="sr-only">Ganti foto profil</span>
                                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleLogo} disabled={uploading} />
                            </label>
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-base sm:text-lg font-semibold text-ink">{company.company_name}</h2>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Mitra terverifikasi
                                </span>
                            </div>
                            <p className="text-xs sm:text-[13px] text-slate-500">
                                {company.business_category || 'Kategori bisnis belum ditentukan'} · Paket {company.subscription_plan}
                            </p>
                            {uploading && <p className="text-xs text-slate-500 mt-1">Mengunggah foto…</p>}
                            {pageErrors?.logo && <p className="text-xs text-rose-700 mt-1" role="alert">{pageErrors.logo}</p>}
                        </div>
                    </div>
                </div>

                <dl className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-100">
                    {[
                        { icon: User, label: 'Penanggung jawab (PIC)', value: company.pic_name },
                        { icon: Phone, label: 'Telepon', value: company.phone },
                        { icon: Mail, label: 'Email login', value: email },
                        { icon: MapPin, label: 'Alamat penjemputan', value: company.address },
                    ].map(({ icon: Icon, label, value }, i) => (
                        <div key={label} className={`flex items-start gap-2.5 px-4 sm:px-5 py-3 sm:py-3.5 min-w-0 border-slate-100 ${i < 3 ? 'border-b lg:border-b-0' : ''} ${i === 0 ? 'border-r' : ''} ${i >= 2 ? 'col-span-2 lg:col-span-1' : ''} ${i > 0 && i < 3 ? 'lg:border-r' : ''}`}>
                            <Icon className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                            <div className="min-w-0">
                                <dt className="text-[11px] sm:text-xs text-slate-500">{label}</dt>
                                <dd className="text-[13px] font-medium text-ink break-words">{value || '-'}</dd>
                            </div>
                        </div>
                    ))}
                </dl>

                <div className="grid grid-cols-1 lg:grid-cols-5">
                    <div className="lg:col-span-3 h-44 sm:h-56 bg-paper border-b lg:border-b-0 lg:border-r border-slate-100 overflow-hidden lg:rounded-bl-lg">
                        {hasPoint ? (
                            <iframe
                                title="Peta titik penjemputan"
                                className="w-full h-full"
                                loading="lazy"
                                src={`https://www.openstreetmap.org/export/embed.html?bbox=${company.longitude! - 0.004},${company.latitude! - 0.0025},${company.longitude! + 0.004},${company.latitude! + 0.0025}&layer=mapnik&marker=${company.latitude},${company.longitude}`}
                            />
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-[13px] text-slate-500 px-6 text-center">
                                <LottieAnim name="map-pin" className="w-28 h-28 sm:w-36 sm:h-36" />
                                Titik penjemputan belum ditentukan
                            </div>
                        )}
                    </div>
                    <div className="lg:col-span-2 p-4 sm:p-5 flex flex-col justify-between gap-4">
                        <div>
                            <h3 className="text-sm font-semibold text-ink">Titik koordinat penjemputan</h3>
                            <p className="text-xs text-slate-500 mt-0.5">Armada CleanUP menuju titik ini saat menjemput</p>
                            <p className="mt-3 font-jakarta tabular-nums text-[15px] text-ink select-all">
                                {hasPoint ? `${company.latitude!.toFixed(6)}, ${company.longitude!.toFixed(6)}` : '—'}
                            </p>
                            {pageErrors?.latitude && <p className="text-xs text-rose-700 mt-1" role="alert">{pageErrors.latitude}</p>}
                        </div>
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => setPickerOpen(true)}
                                disabled={savingPoint}
                                className="inline-flex h-10 sm:h-9 items-center justify-center gap-2 px-3.5 rounded-md bg-green-deep text-white text-[13px] font-medium hover:bg-green-forest transition-colors disabled:opacity-50"
                            >
                                <MapPin className="w-4 h-4 text-lime" />
                                {savingPoint ? 'Menyimpan…' : hasPoint ? 'Ubah titik' : 'Tentukan titik'}
                            </button>
                            {hasPoint && (
                                <a
                                    href={`https://www.google.com/maps?q=${company.latitude},${company.longitude}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-10 sm:h-9 items-center justify-center gap-2 px-3.5 rounded-md border border-slate-200 text-[13px] text-ink hover:bg-slate-50 transition-colors"
                                >
                                    <Navigation className="w-4 h-4 text-slate-500" />
                                    <span className="sm:hidden">Google Maps</span>
                                    <span className="hidden sm:inline">Buka di Google Maps</span>
                                </a>
                            )}
                        </div>
                    </div>
                </div>
                {pickup_points.length > 0 && (
                    <div className="border-t border-slate-100">
                        <div className="px-4 sm:px-5 pt-4 pb-2 flex items-baseline justify-between gap-2">
                            <h3 className="text-sm font-semibold text-ink">Titik penjemputan ({pickup_points.length})</h3>
                            <p className="text-[11px] text-slate-500">Diatur oleh admin WellTrash</p>
                        </div>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-slate-100 border-t border-slate-100">
                            {pickup_points.map((pt) => (
                                <li key={pt.id} className="bg-white px-4 sm:px-5 py-3 flex items-start gap-2.5 min-w-0">
                                    <MapPin className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[13px] font-medium text-ink">{pt.name}</p>
                                        <p className="text-xs text-slate-500 break-words">{pt.address || '—'}</p>
                                    </div>
                                    {pt.latitude != null && pt.longitude != null && (
                                        <a
                                            href={`https://www.google.com/maps?q=${pt.latitude},${pt.longitude}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            aria-label={`Buka ${pt.name} di Google Maps`}
                                            className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
                                        >
                                            <Navigation className="w-4 h-4" />
                                        </a>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>

            <CompanyLocationPickerModal
                isOpen={pickerOpen}
                onClose={() => setPickerOpen(false)}
                companyName={company.company_name}
                initialLat={company.latitude ?? null}
                initialLng={company.longitude ?? null}
                onSaved={savePoint}
            />

            {/* 2. PLAN TIERS COMPARISON & UPGRADE MATRIX */}
            <section className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200/80 shadow-2xs mt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Paket layanan</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Pilih paket sesuai volume sampah dan frekuensi penjemputan
                            <span className="sm:hidden"> · geser untuk melihat semua</span>
                        </p>
                    </div>
                </div>

                <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory scroll-px-4 pb-1">
                    {PLANS.map((plan) => {
                        const isCurrent = plan.name === company.subscription_plan;
                        const isSelected = plan.name === data.subscription_plan;

                        return (
                            <div
                                key={plan.name}
                                onClick={() => setData('subscription_plan', plan.name)}
                                className={`snap-start shrink-0 w-[78%] sm:w-auto rounded-lg p-4 border transition-colors cursor-pointer flex flex-col justify-between ${
                                    isCurrent
                                        ? 'bg-paper border-green-deep'
                                        : isSelected
                                        ? 'bg-white border-green-deep ring-1 ring-green-deep'
                                        : 'bg-white border-slate-200 hover:border-slate-300'
                                }`}
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-sm font-semibold text-slate-900">{plan.name}</span>
                                        {isCurrent && (
                                            <span className="text-[11px] font-medium text-green-deep bg-lime/60 px-2 py-0.5 rounded-md">
                                                Aktif
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-500">{plan.tagline}</p>
                                    <p className="text-xs font-medium text-ink mt-2 mb-3">{plan.days}</p>

                                    <ul className="space-y-2 text-[11px] text-slate-600 mb-4">
                                        {plan.features.map((feat, i) => (
                                            <li key={i} className="flex items-start gap-1.5">
                                                <Check className="w-3.5 h-3.5 text-green-deep shrink-0 mt-0.5" aria-hidden />
                                                <span>{feat}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setData('subscription_plan', plan.name)}
                                    aria-pressed={isSelected}
                                    className={`w-full h-9 rounded-md text-xs font-medium transition-colors text-center ${
                                        isCurrent
                                            ? 'bg-green-deep text-white cursor-default'
                                            : isSelected
                                            ? 'bg-green-deep text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    {isCurrent ? 'Paket aktif' : isSelected ? 'Dipilih' : 'Pilih paket'}
                                </button>
                            </div>
                        );
                    })}
                </div>

                <form onSubmit={handleUpgrade} className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <p className="text-xs text-slate-600">
                            Paket yang diajukan: <strong className="text-ink font-medium">{data.subscription_plan}</strong>
                        </p>
                        <p className="text-[11px] text-slate-500">
                            Tagihan periode berikutnya menyesuaikan paket baru
                        </p>
                    </div>

                    <button
                        type="submit"
                        disabled={processing || data.subscription_plan === company.subscription_plan}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-10 px-5 rounded-md bg-green-deep hover:bg-green-forest text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                        <span>{processing ? 'Memproses…' : 'Ajukan perubahan paket'}</span>
                    </button>
                </form>
            </section>

            {/* 4. DANGER ZONE: UNSUBSCRIBE */}
            <div className="bg-white rounded-lg p-4 sm:p-5 border border-rose-200 shadow-2xs mt-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 text-rose-600">
                            <AlertTriangle className="w-4 h-4" />
                            <h4 className="text-xs font-semibold">Berhenti berlangganan</h4>
                        </div>
                        <p className="text-xs text-slate-500 max-w-xl">
                            Jika Anda membatalkan kemitraan, penjemputan berkala akan dihentikan dan akun Anda akan dinonaktifkan.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleUnsubscribe}
                        disabled={unsubProcessing}
                        className="w-full sm:w-auto h-10 sm:h-9 px-4 rounded-md text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {unsubProcessing ? 'Memproses…' : 'Berhenti berlangganan'}
                    </button>
                </div>
            </div>
        </CompanyLayout>
    );
}

