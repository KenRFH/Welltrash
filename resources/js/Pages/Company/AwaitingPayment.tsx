import { Head, useForm, Link } from '@inertiajs/react';
import React from 'react';
import { compressImage } from '@/utils/compressImage';
import { CheckCircle2 } from 'lucide-react';

type Bank = { holder: string; bank: string; account: string };

interface Props {
    banks: Bank[];
    company: {
        subscription_plan: string;
    };
}

export default function AwaitingPayment({ company, banks }: Props) {
    const { data, setData, post, processing, errors } = useForm({
        payment_evidence: null as File | null,
    });

    const planPrices = {
        'Rumah Tangga (> 10km)': 'Rp 1.000.000',
        'Reguler': 'Rp 2.500.000',
        'Prime': 'Rp 3.200.000',
        'Premium+': 'Rp 5.200.000'
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('company.payment.store'));
    };

    return (
        <div className="min-h-screen flex flex-col justify-center items-center bg-paper p-4 font-sans relative overflow-hidden">
            <Head title="Unggah Pembayaran" />
            

            <div className="max-w-xl w-full">
                <div className="bg-white shadow-[0_20px_60px_rgb(0,0,0,0.04)] rounded-lg p-8 sm:p-12 border border-gray-100 text-center">
                    
                    <div className="w-20 h-20 bg-teal-50 rounded-lg flex items-center justify-center mx-auto mb-6 border border-teal-100">
                        <CheckCircle2 className="w-10 h-10 text-teal-600" aria-hidden="true" />
                    </div>
                    
                    <h2 className="text-2xl font-semibold text-gray-900 mb-2">Pendaftaran Disetujui!</h2>
                    <p className="text-gray-500 mb-8 leading-relaxed">
                        Pendaftaran kemitraan Anda telah disetujui. Langkah terakhir, silakan selesaikan pembayaran untuk mengaktifkan jadwal penjemputan Anda.
                    </p>

                    <div className="bg-teal-50 border border-teal-100 rounded-lg p-5 mb-8 text-left">
                        <h3 className="text-sm font-medium text-teal-800 mb-4">Informasi Tagihan</h3>
                        <div className="bg-white rounded-md p-5 border border-teal-100/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm">
                            <dl className="space-y-3">
                                {banks.map((b) => (
                                    <div key={b.account}>
                                        <dt className="text-xs text-gray-500 font-medium mb-1">{b.bank} · a.n {b.holder}</dt>
                                        <dd className="font-jakarta tabular-nums font-medium text-gray-900 text-lg select-all">{b.account}</dd>
                                    </div>
                                ))}
                            </dl>
                            <div className="text-left sm:text-right border-t sm:border-t-0 sm:border-l border-gray-100 pt-3 sm:pt-0 sm:pl-6">
                                <p className="text-xs text-gray-500 font-medium mb-1">Nominal ({company.subscription_plan})</p>
                                <p className="font-semibold text-teal-600 text-2xl">{planPrices[company.subscription_plan as keyof typeof planPrices] || 'Sesuai Tagihan'}</p>
                            </div>
                        </div>
                    </div>

                    <form onSubmit={submit} encType="multipart/form-data" className="text-left">
                        <div className="mb-8">
                            <label className="block text-sm font-medium text-gray-700 mb-2">Unggah Bukti Transfer</label>
                            <input
                                type="file"
                                accept="image/*,application/pdf"
                                onChange={async (e) => setData('payment_evidence', e.target.files?.[0] ? await compressImage(e.target.files[0], 1600, 1600, 0.8) : null)}
                                className="w-full bg-gray-50 border border-gray-200 rounded-md py-3 px-4 text-sm text-gray-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 transition-colors focus:ring-2 focus:ring-teal-500"
                                required
                            />
                            {errors.payment_evidence && <p className="text-xs text-red-500 mt-2 font-medium">{errors.payment_evidence}</p>}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4">
                            <button
                                type="submit"
                                disabled={processing || !data.payment_evidence}
                                className="flex-1 flex items-center justify-center px-6 py-4 bg-teal-600 text-white font-medium rounded-md hover:bg-teal-700 transition-colors disabled:opacity-50"
                            >
                                {processing ? 'Mengunggah...' : 'Kirim Bukti Pembayaran'}
                            </button>
                            <Link
                                href={route('logout')}
                                method="post"
                                as="button"
                                className="px-6 py-4 bg-white border border-gray-200 rounded-md font-medium text-sm text-gray-600 hover:bg-gray-50 transition-colors text-center"
                            >
                                Keluar Sementara
                            </Link>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
