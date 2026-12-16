import { Head, Link, useForm } from '@inertiajs/react';
import React from 'react';
import { AlertTriangle, Eye, RefreshCw } from 'lucide-react';

interface Props {
    company: {
        company_name: string;
        rejection_reason: string;
        refund_evidence_path: string | null;
    };
}

export default function Rejected({ company }: Props) {
    const { post, processing } = useForm();

    const handleReRegister = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('company.reregister'));
    };

    return (
        <div className="min-h-screen flex flex-col justify-center items-center bg-paper p-4 font-sans relative overflow-hidden">
            <Head title="Pendaftaran Ditolak" />
            
            {/* Background elements to match theme */}

            <div className="max-w-2xl w-full">
                {/* Logo Area */}
                <div className="flex justify-center mb-8">
                    <Link href="/" className="inline-block">
                        <h1 className="text-3xl font-semibold tracking-tighter text-gray-900">
                            Well<span style={{ color: '#7CC13B' }}>trash.</span>
                        </h1>
                    </Link>
                </div>

                <div className="bg-white shadow-[0_20px_60px_rgb(0,0,0,0.04)] rounded-lg p-8 sm:p-12 border border-gray-100 relative overflow-hidden text-center">
                    
                    {/* Icon */}
                    <div className="w-24 h-24 rounded-lg flex items-center justify-center mx-auto mb-8 shadow-sm border" style={{ backgroundColor: '#FFF5F5', borderColor: '#FFE5E5' }}>
                        <AlertTriangle className="w-12 h-12 text-rose-500" aria-hidden="true" />
                    </div>
                    
                    <h2 className="text-3xl sm:text-4xl font-semibold text-gray-900 mb-4 tracking-tight leading-tight">Pendaftaran <span style={{ color: '#EF4444' }}>Ditolak</span></h2>
                    <p className="text-gray-500 mb-8 text-base sm:text-lg leading-relaxed max-w-lg mx-auto">
                        Mohon maaf, pengajuan kemitraan untuk <strong className="font-medium text-gray-900">{company.company_name}</strong> belum dapat kami setujui pada saat ini.
                    </p>

                    {/* Reason Box */}
                    <div className="bg-rose-50/60 border border-rose-100 rounded-lg p-5 sm:p-8 mb-10 text-left relative overflow-hidden">
                        <h3 className="text-sm font-medium text-gray-500 mb-3">Keterangan Admin</h3>
                        <p className="text-gray-900 font-medium leading-relaxed mb-6">
                            {company.rejection_reason || 'Tidak ada alasan spesifik yang diberikan oleh tim admin.'}
                        </p>

                        {company.refund_evidence_path && (
                            <div className="pt-6 border-t border-gray-200">
                                <h3 className="text-sm font-medium text-gray-500 mb-4">Dana Telah Dikembalikan</h3>
                                <a 
                                    href={`/storage/${company.refund_evidence_path}`} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="group inline-flex items-center px-5 py-3 bg-white text-gray-900 hover:text-[#FE961C] border border-gray-200 hover:border-[#FE961C] rounded-md font-medium text-sm transition-colors shadow-sm"
                                >
                                    <Eye className="w-5 h-5 mr-3 text-gray-500 group-hover:text-[#FE961C] transition-colors" aria-hidden="true" />
                                    Lihat Bukti Transfer Refund
                                </a>
                            </div>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col sm:flex-row gap-4">
                        <form onSubmit={handleReRegister} className="flex-1">
                            <button
                                type="submit"
                                disabled={processing}
                                className="w-full flex items-center justify-center px-8 py-4 text-white font-semibold rounded-lg shadow-lg transition-colors hover:shadow-xl disabled:opacity-50 disabled:"
                                style={{ backgroundColor: '#FE961C' }}
                            >
                                <RefreshCw className="w-5 h-5 mr-2" aria-hidden="true" />
                                Daftar Ulang
                            </button>
                        </form>

                        <div className="flex flex-1 gap-4">
                            <Link
                                href="/"
                                className="flex-1 inline-flex items-center justify-center px-6 py-4 bg-white border-2 border-gray-100 rounded-lg font-medium text-sm text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors"
                            >
                                Beranda
                            </Link>
                            <Link
                                href={route('logout')}
                                method="post"
                                as="button"
                                className="flex-1 inline-flex items-center justify-center px-6 py-4 bg-white border-2 border-gray-100 rounded-lg font-medium text-sm text-gray-600 hover:bg-red-50 hover:border-red-100 hover:text-red-600 transition-colors"
                            >
                                Keluar
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
