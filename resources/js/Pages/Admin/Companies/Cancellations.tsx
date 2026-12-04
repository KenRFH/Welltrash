import { useForm, Link } from '@inertiajs/react';
import React from 'react';
import AdminLayout from '@/Layouts/AdminLayout';
import { ArrowUpRight, Check, FileText } from 'lucide-react';

interface Company {
    id: number;
    company_name: string;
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

export default function Cancellations({ companies }: Props) {
    const { delete: destroy, processing } = useForm();

    const handleApproveCancellation = (e: React.FormEvent, id: number) => {
        e.preventDefault();
        if (confirm('Apakah Anda yakin ingin menyetujui pembatalan ini? Data perusahaan akan dihapus dari sistem.')) {
            destroy(route('admin.companies.cancellations.approve', id));
        }
    };

    return (
        <AdminLayout
            title="Permintaan Pembatalan"
            subtitle="Tinjau perusahaan yang ingin berhenti berlangganan"
            activeTab="cancellations"
            headerAction={
                <span className="inline-flex h-8 items-center rounded-lg bg-rose-50 border border-rose-200/70 px-3 text-xs font-semibold text-rose-700 tabular-nums">
                    {companies.length} permintaan
                </span>
            }
        >
            <div className="bg-white rounded-md border border-slate-200/80 overflow-hidden">
                {companies.length === 0 ? (
                    <div className="p-16 flex flex-col items-center justify-center text-center">
                        <div className="w-14 h-14 bg-paper border border-slate-200/80 rounded-xl flex items-center justify-center mb-4 text-slate-400">
                            <FileText className="w-7 h-7" aria-hidden="true" />
                        </div>
                        <h2 className="text-base font-semibold text-ink mb-1">Tidak Ada Permintaan Pembatalan</h2>
                        <p className="text-sm text-slate-500">Saat ini tidak ada perusahaan yang meminta untuk berhenti berlangganan.</p>
                    </div>
                ) : (
                    <ul role="list" className="divide-y divide-slate-100">
                        {companies.map((company) => (
                            <li key={company.id} className="hover:bg-paper/40 transition-colors">
                                <div className="px-6 py-6 flex flex-col lg:flex-row lg:items-center gap-4">
                                    <div className="flex-1 min-w-0">
                                        <h3 className="text-base font-bold text-ink">{company.company_name}</h3>
                                        <p className="text-sm text-slate-500 mt-1">
                                            Oleh: <span className="font-medium text-ink">{company.user.name}</span>{' '}
                                            <span className="text-slate-500">({company.user.email})</span>
                                        </p>
                                        <div className="mt-3">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80">
                                                Menunggu Pembatalan
                                            </span>
                                        </div>
                                    </div>
                                    <div className="shrink-0 flex flex-wrap items-center gap-2.5 lg:border-l lg:border-slate-100 lg:pl-6">
                                        <Link href={route('admin.companies.show', company.id)} className="adm-btn adm-btn-outline adm-btn-sm">
                                            <span>Detail</span>
                                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                        </Link>
                                        <form onSubmit={(e) => handleApproveCancellation(e, company.id)}>
                                            <button
                                                type="submit"
                                                disabled={processing}
                                                className="adm-btn adm-btn-sm border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
                                            >
                                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Setujui &amp; Hapus</span>
                                            </button>
                                        </form>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </AdminLayout>
    );
}
