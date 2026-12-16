import { Link } from '@inertiajs/react';
import React from 'react';
import Welltrash_logo from "../assets/img/logowelltrash.webp";
import {
    LayoutDashboard,
    History,
    CalendarDays,
    Camera,
    ReceiptText,
    Building2,
    LogOut,
    X,
} from 'lucide-react';

export type CompanyActiveTab = 'dashboard' | 'history' | 'schedule' | 'billing' | 'mitra' | 'kegiatan' | 'invoices';

interface Props {
    active: CompanyActiveTab;
    isLocked?: boolean;
    isMobileOpen?: boolean;
    onClose?: () => void;
    plan?: string;
}

export default function CompanySidebar({ active, isLocked = false, isMobileOpen = false, onClose, plan }: Props) {
    const navItem = (tab: CompanyActiveTab, href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
        const isActive = active === tab || (tab === 'invoices' && active === 'billing');
        return (
            <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={`flex h-8 items-center gap-2.5 px-2.5 rounded-md text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-deep/40 ${
                    isActive
                        ? 'bg-green-deep text-white font-medium'
                        : 'text-slate-600 hover:text-ink hover:bg-slate-100'
                }`}
            >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-lime' : 'text-slate-500'}`} />
                <span className="truncate">{label}</span>
            </Link>
        );
    };

    const groupLabel = (text: string) => (
        <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500">{text}</div>
    );

    return (
        <>
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-slate-950/40 z-40 md:hidden"
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}

            <aside
                className={`fixed inset-y-0 left-0 z-50 w-60 bg-white border-r border-slate-200 flex flex-col shadow-xl md:shadow-none flex-shrink-0 transition-transform duration-300 ease-out md:sticky md:top-0 md:h-screen md:translate-x-0 ${
                    isMobileOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="flex-1 min-h-0 overflow-y-auto">
                    <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200">
                        <Link href={route('company.dashboard')} className="flex items-center gap-2.5">
                            <img src={Welltrash_logo} alt="" className="h-8 w-8 object-contain" />
                            <div className="leading-tight">
                                <span className="block text-sm font-semibold text-ink">WellTrash</span>
                                <span className="block text-xs text-slate-500">Portal mitra</span>
                            </div>
                        </Link>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup menu"
                            className="p-2 text-slate-500 hover:text-ink hover:bg-slate-100 rounded-md md:hidden"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {plan && (
                        <div className="mx-3 mt-3 px-3 py-2 rounded-md border border-slate-200 bg-paper">
                            <p className="text-xs text-slate-500">Paket langganan</p>
                            <p className="text-sm font-medium text-ink truncate">{plan}</p>
                        </div>
                    )}

                    <nav className="mt-5 px-3 space-y-5 pb-6" aria-label="Menu portal mitra">
                        {!isLocked && (
                            <div>
                                {groupLabel('Operasional')}
                                <div className="space-y-1">
                                    {navItem('dashboard', route('company.dashboard'), 'Dasbor', LayoutDashboard)}
                                    {navItem('history', route('company.history'), 'Riwayat sampah', History)}
                                    {navItem('schedule', route('company.schedule'), 'Jadwal', CalendarDays)}
                                    {navItem('kegiatan', route('company.kegiatan'), 'Kegiatan & bukti', Camera)}
                                </div>
                            </div>
                        )}

                        <div>
                            {groupLabel('Administrasi')}
                            <div className="space-y-1">
                                {navItem('invoices', route('company.invoices.index'), 'Invoice & tagihan', ReceiptText)}
                                {navItem('mitra', route('company.mitra'), 'Profil & kemitraan', Building2)}
                            </div>
                        </div>

                        <div>
                            <Link
                                href={route('logout')}
                                method="post"
                                as="button"
                                className="flex h-8 items-center gap-2.5 w-full px-2.5 rounded-md text-[13px] text-rose-700 hover:bg-rose-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600/40"
                            >
                                <LogOut className="w-4 h-4 shrink-0" />
                                <span>Keluar</span>
                            </Link>
                        </div>
                    </nav>
                </div>
            </aside>
        </>
    );
}
