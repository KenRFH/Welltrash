import { useForm } from '@inertiajs/react';
import React, { useState } from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Check, Eye, FileText, Loader2, MessageSquare, X } from 'lucide-react';

interface Company {
    id: number;
    company_name: string;
    pic_name: string;
    address: string;
    phone: string;
    business_category: string | null;
    pickup_schedule: string[] | null;
    subscription_plan: string;
    payment_evidence_path: string | null;
    signed_mou_path: string | null;
    user: {
        name: string;
        email: string;
    };
}

interface Props {
    companies: Company[];
}

const formatWaHref = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('62') ? digits : `62${digits}`;
    return `https://wa.me/${normalized}`;
};

export default function PendingCompanies({ companies }: Props) {
    const { patch, processing } = useForm();
    const rejectForm = useForm({
        rejection_reason: '',
    });

    const [rejectModalOpen, setRejectModalOpen] = useState(false);
    const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);

    const handleApprove = (e: React.FormEvent, id: number) => {
        e.preventDefault();
        patch(route('admin.companies.approve', id));
    };

    const openRejectModal = (id: number) => {
        setSelectedCompanyId(id);
        rejectForm.reset();
        setRejectModalOpen(true);
    };

    const closeRejectModal = () => {
        setRejectModalOpen(false);
        setSelectedCompanyId(null);
        rejectForm.reset();
    };

    const handleRejectSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedCompanyId) {
            rejectForm.post(route('admin.companies.reject', selectedCompanyId), {
                onSuccess: () => closeRejectModal(),
            });
        }
    };

    return (
        <AdminLayout
            title="Persetujuan Mitra"
            subtitle="Tinjau dan verifikasi pendaftaran mitra baru"
            activeTab="pending"
            headerAction={
                <span className="inline-flex h-8 items-center rounded-lg bg-amber-50 border border-amber-200/70 px-3 text-xs font-semibold text-amber-800 tabular-nums">
                    {companies.length} menunggu
                </span>
            }
        >
            <div className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                {companies.length === 0 ? (
                    <div className="p-16 flex flex-col items-center justify-center text-center">
                        <div className="w-14 h-14 bg-paper border border-slate-200/80 rounded-xl flex items-center justify-center mb-4 text-slate-400">
                            <FileText className="w-7 h-7" aria-hidden="true" />
                        </div>
                        <h2 className="text-base font-semibold text-ink mb-1">Tidak Ada Pendaftaran</h2>
                        <p className="text-sm text-slate-500">Saat ini tidak ada perusahaan yang menunggu persetujuan Anda.</p>
                    </div>
                ) : (
                    <ul role="list" className="divide-y divide-slate-100">
                        {companies.map((company) => (
                            <li key={company.id} className="hover:bg-paper/40 transition-colors">
                                <div className="px-6 py-6 flex flex-col lg:flex-row lg:items-center gap-6">
                                    <div className="flex-1 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2.5 mb-3">
                                                <h3 className="text-lg font-bold text-ink truncate">{company.company_name}</h3>
                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-green-deep text-lime">
                                                    Paket: {company.subscription_plan}
                                                </span>
                                            </div>
                                            <div className="text-sm text-slate-600 space-y-2 bg-paper p-4 rounded-md border border-slate-200/70">
                                                <p className="flex flex-wrap justify-between gap-2">
                                                    <span className="font-medium text-slate-500">PIC:</span>
                                                    <span className="text-right text-ink font-medium">{company.pic_name} ({company.phone})</span>
                                                </p>
                                                <p className="flex flex-wrap justify-between gap-2">
                                                    <span className="font-medium text-slate-500">Akun:</span>
                                                    <span className="text-right text-ink">{company.user.name} ({company.user.email})</span>
                                                </p>
                                                <p className="flex flex-wrap justify-between gap-2">
                                                    <span className="font-medium text-slate-500">Kategori:</span>
                                                    <span className="text-right text-ink">{company.business_category || '—'}</span>
                                                </p>
                                                <div className="pt-2 border-t border-slate-200/70">
                                                    <span className="font-medium text-slate-500 block mb-1">Alamat:</span>
                                                    <span className="text-ink leading-snug">{company.address}</span>
                                                </div>
                                                <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                    <span className="font-medium text-slate-500 shrink-0">Jadwal:</span>
                                                    <div className="flex flex-wrap gap-1.5 justify-end">
                                                        {company.pickup_schedule && company.pickup_schedule.length > 0 ? (
                                                            company.pickup_schedule.map((day, index) => (
                                                                <span
                                                                    key={index}
                                                                    className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-white text-ink border border-slate-200"
                                                                >
                                                                    {day}
                                                                </span>
                                                            ))
                                                        ) : (
                                                            <span className="text-xs text-slate-400">Belum diatur</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="shrink-0 bg-paper p-4 rounded-md border border-slate-200/70 lg:w-64">
                                            <h4 className="text-xs font-semibold text-slate-600 mb-3">Dokumen Terlampir</h4>
                                            <div className="flex flex-col gap-2.5 text-sm font-medium">
                                                {company.payment_evidence_path ? (
                                                    <a
                                                        href={`/storage/${company.payment_evidence_path}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="adm-btn adm-btn-outline adm-btn-sm justify-start"
                                                    >
                                                        <Eye className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                                        <span>Lihat Pembayaran</span>
                                                    </a>
                                                ) : (
                                                    <span className="flex items-center px-3 py-2 text-xs text-slate-400 bg-white border border-dashed border-slate-200 rounded-lg">
                                                        Belum Ada Pembayaran
                                                    </span>
                                                )}
                                                {company.signed_mou_path ? (
                                                    <a
                                                        href={`/storage/${company.signed_mou_path}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="adm-btn adm-btn-outline adm-btn-sm justify-start"
                                                    >
                                                        <FileText className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                                        <span>Lihat MOU</span>
                                                    </a>
                                                ) : (
                                                    <span className="flex items-center px-3 py-2 text-xs text-slate-400 bg-white border border-dashed border-slate-200 rounded-lg">
                                                        Belum Ada MOU
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="shrink-0 flex flex-wrap items-center gap-2.5 lg:border-l lg:border-slate-100 lg:pl-6">
                                        <a
                                            href={formatWaHref(company.phone)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="adm-btn adm-btn-outline w-full sm:w-auto"
                                            title="Hubungi PIC via WhatsApp"
                                        >
                                            <MessageSquare className="w-4 h-4 text-green-deep" aria-hidden="true" />
                                            <span>Hubungi PIC</span>
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => openRejectModal(company.id)}
                                            className="adm-btn border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 w-full sm:w-auto"
                                            title="Tolak Pendaftaran"
                                        >
                                            <X className="w-4 h-4" aria-hidden="true" />
                                            <span>Tolak</span>
                                        </button>
                                        <form onSubmit={(e) => handleApprove(e, company.id)} className="w-full sm:w-auto">
                                            <button
                                                type="submit"
                                                disabled={processing}
                                                className="adm-btn adm-btn-primary w-full sm:w-auto"
                                                title="Setujui Pendaftaran"
                                            >
                                                <Check className="w-4 h-4" aria-hidden="true" />
                                                <span>Setujui</span>
                                            </button>
                                        </form>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Modal Penolakan */}
            {rejectModalOpen && (
                <div className="fixed inset-0 z-50 overflow-y-auto">
                    <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:p-0">
                        <div className="fixed inset-0 transition-opacity bg-slate-900/60 backdrop-blur-sm" onClick={closeRejectModal} />

                        <div className="relative inline-block w-full max-w-lg p-6 sm:p-8 overflow-hidden text-left align-middle bg-white border border-slate-200 rounded-md sm:my-8">
                            <div className="flex items-center justify-between mb-5">
                                <h3 className="text-lg font-bold text-ink">Penolakan Mitra</h3>
                                <button
                                    type="button"
                                    onClick={closeRejectModal}
                                    aria-label="Tutup modal"
                                    className="p-1.5 text-slate-400 hover:text-ink hover:bg-paper rounded-lg transition-colors"
                                >
                                    <X className="w-5 h-5" aria-hidden="true" />
                                </button>
                            </div>

                            <form onSubmit={handleRejectSubmit}>
                                <div className="space-y-4">
                                    <div>
                                        <label htmlFor="rejection_reason" className="block text-xs font-semibold text-slate-600 mb-1.5">
                                            Alasan Penolakan
                                        </label>
                                        <textarea
                                            id="rejection_reason"
                                            value={rejectForm.data.rejection_reason}
                                            onChange={(e) => rejectForm.setData('rejection_reason', e.target.value)}
                                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 focus:outline-none text-sm text-ink"
                                            rows={3}
                                            placeholder="Tuliskan alasan penolakan secara spesifik..."
                                            required
                                        />
                                        {rejectForm.errors.rejection_reason && (
                                            <p className="mt-1.5 text-xs text-rose-600 font-medium">{rejectForm.errors.rejection_reason}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-6 flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                                    <button type="button" onClick={closeRejectModal} className="adm-btn adm-btn-outline adm-btn-sm">
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={rejectForm.processing}
                                        className="adm-btn adm-btn-sm border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
                                    >
                                        {rejectForm.processing && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                                        <span>Kirim Penolakan</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
