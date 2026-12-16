import { Head, useForm } from '@inertiajs/react';
import React, { useState } from 'react';
import { ImagePlus, Info, Menu } from 'lucide-react';
import CompanySidebar from '@/Components/CompanySidebar';
import { compressImage } from '@/utils/compressImage';

type Bank = { holder: string; bank: string; account: string };

interface Props {
    banks: Bank[];
    company: {
        id: number;
        company_name: string;
        subscription_plan: string;
        subscription_status: string;
        subscription_end_date: string | null;
        payment_evidence_path: string | null;
    };
    auth: {
        user: { name: string }
    };
}

export default function Billing({ auth, company, banks }: Props) {
    const { data, setData, post, processing, errors } = useForm({
        payment_evidence: null as File | null,
    });
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            let file = e.target.files[0];
            
            if (file.type.startsWith('image/')) {
                file = await compressImage(file, 1600, 1600, 0.8);
            }

            if (file.size > 2 * 1024 * 1024) {
                alert('Ukuran file melebihi batas maksimal 2MB. Silakan pilih file yang lebih kecil atau kompres terlebih dahulu.');
                setData('payment_evidence', null);
                setPreviewUrl(null);
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
                return;
            }

            setData('payment_evidence', file);
            
            // Create preview if it's an image
            if (file.type.startsWith('image/')) {
                const url = URL.createObjectURL(file);
                setPreviewUrl(url);
            } else {
                setPreviewUrl(null);
            }
        }
    };

    const handleUpload = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('company.billing.pay'), {
            preserveScroll: true,
            onSuccess: () => {
                alert('Bukti pembayaran berhasil diunggah. Akun Anda akan diaktifkan setelah diverifikasi oleh admin.');
                setData('payment_evidence', null);
                setPreviewUrl(null);
            },
        });
    };

    return (
        <div className="flex h-screen bg-paper font-sans">
            <Head title="Tagihan" />

            <CompanySidebar 
                active="billing" 
                isMobileOpen={isSidebarOpen}
                onClose={() => setIsSidebarOpen(false)}
                plan={company.subscription_plan}
                isLocked={false}
            />

            <div className="flex-1 flex flex-col overflow-hidden relative">

                <header className="h-24 flex items-center justify-between px-6 sm:px-10 bg-white border-b border-slate-200 z-10 sticky top-0">
                    <div className="flex items-center gap-4 flex-1">
                        <button 
                            onClick={() => setIsSidebarOpen(true)}
                            className="p-2 -ml-2 text-gray-500 hover:text-green-600 md:hidden focus:outline-none"
                        >
                            <Menu className="w-6 h-6" />
                        </button>
                        <h1 className="text-2xl font-medium tracking-tight text-gray-900 hidden sm:block">Tagihan & Perpanjangan</h1>
                    </div>
                </header>

                <main className="flex-1 overflow-x-hidden overflow-y-auto px-6 py-8 sm:px-10">
                    <div className="max-w-4xl mx-auto space-y-6">
                        
                        {/* Payment Upload Card */}
                        <div className="bg-white rounded-lg p-8 shadow-sm border border-gray-100 relative z-10">
                            <h3 className="text-xl font-medium text-gray-900 mb-2">Aktivasi Kemitraan</h3>
                            <p className="text-gray-500 font-medium text-sm mb-6">Silakan unggah bukti pembayaran Anda di bawah ini untuk diverifikasi oleh admin.</p>
                            
                            <form onSubmit={handleUpload} className="space-y-6">
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">Bukti Pembayaran (JPG/PNG/PDF, Max 2MB)</label>
                                    
                                    <div className={`mt-2 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed rounded-lg transition-colors ${previewUrl ? 'border-green-300 bg-green-50/30' : 'border-gray-300 hover:border-green-400 hover:bg-green-50/10'}`}>
                                        <div className="space-y-1 text-center w-full">
                                            {previewUrl ? (
                                                <div className="mb-4">
                                                    <img src={previewUrl} alt="Preview" className="mx-auto h-32 object-contain rounded-md shadow-sm" />
                                                </div>
                                            ) : (
                                                <ImagePlus className="mx-auto h-12 w-12 text-gray-500 mb-3" strokeWidth={1.5} />
                                            )}
                                            
                                            <div className="flex text-sm text-gray-600 justify-center">
                                                <button 
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="relative cursor-pointer bg-white rounded-md font-medium text-green-600 hover:text-green-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 transition-colors"
                                                >
                                                    {data.payment_evidence ? 'Ganti file' : 'Unggah file'}
                                                </button>
                                                <input 
                                                    ref={fileInputRef}
                                                    type="file" 
                                                    className="hidden" 
                                                    accept=".jpeg,.png,.jpg,.pdf"
                                                    onChange={handleFileChange}
                                                />
                                                {!data.payment_evidence && <p className="pl-1">atau seret dan lepas</p>}
                                            </div>
                                            {data.payment_evidence && (
                                                <p className="text-xs text-gray-500 mt-2 font-medium">Terpilih: {data.payment_evidence.name}</p>
                                            )}
                                        </div>
                                    </div>
                                    {errors.payment_evidence && <p className="text-red-500 text-sm">{errors.payment_evidence}</p>}
                                </div>

                                <button 
                                    type="submit" 
                                    disabled={processing || !data.payment_evidence}
                                    className="w-full flex justify-center py-3.5 px-4 border border-transparent rounded-md text-sm font-medium text-white bg-green-deep hover:bg-green-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-green-deep disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    {processing ? 'Mengunggah...' : 'Kirim Bukti Pembayaran'}
                                </button>
                            </form>

                        </div>

                        {/* Payment Info Card */}
                        <div className="md:col-span-3 bg-paper rounded-lg p-5 sm:p-8 border border-slate-200 flex items-start gap-4">
                            <div className="flex-shrink-0 w-10 h-10 bg-white border border-slate-200 rounded-md flex items-center justify-center">
                                <Info className="w-5 h-5 text-slate-500" />
                            </div>
                            <div>
                                <h4 className="text-base font-semibold text-ink">Rekening pembayaran</h4>
                                <p className="text-slate-600 mt-1 mb-3 text-sm">Transfer sesuai paket langganan Anda ke rekening resmi berikut</p>
                                <dl className="space-y-2 text-sm">
                                    {banks.map((b) => (
                                        <div key={b.account} className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-md border border-slate-200">
                                            <dt className="text-slate-600">{b.bank} · a.n {b.holder}</dt>
                                            <dd className="font-jakarta tabular-nums font-medium text-ink select-all">{b.account}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        </div>

                    </div>
                </main>
            </div>
        </div>
    );
}
