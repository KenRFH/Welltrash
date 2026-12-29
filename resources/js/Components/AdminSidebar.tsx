import { Link, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import React from 'react';
import Welltrash_logo from "../assets/img/logowelltrash.webp";
import {
    LayoutDashboard,
    Building2,
    Users,
    Clock,
    Ban,
    CalendarCheck2,
    Receipt,
    LogOut,
    X,
    Sparkles,
    MapPin,
    CarFront,
    Globe,
    Recycle,
    ListChecks,
    ListOrdered,
} from 'lucide-react';

export type AdminActiveTab = 'dashboard' | 'companies' | 'pending' | 'cancellations' | 'accounts' | 'attendance' | 'invoices' | 'map' | 'vehicles' | 'priorities' | 'website' | 'mdu' | 'mdu-master';

interface Props {
    active: AdminActiveTab;
    isMobileOpen?: boolean;
    onClose?: () => void;
}

// Mirrors User::OPS_ROLES / MITRA_ROLES / ACCOUNT_ROLES / MDU_ROLES on the server, which is what actually enforces access.
const OPS_ROLES = ['superadmin', 'director', 'manager', 'coordinator'];
export const MITRA_ROLES = ['superadmin', 'director', 'manager', 'web_admin'];
const ACCOUNT_ROLES = ['superadmin', 'director'];
const MDU_ROLES = ['superadmin', 'director', 'manager', 'mdu_coordinator'];

export default function AdminSidebar({ active, isMobileOpen = false, onClose }: Props) {
    const role = usePage<PageProps>().props.auth.user.role;
    const commercial = MITRA_ROLES.includes(role);
    const ops = OPS_ROLES.includes(role);
    const mdu = MDU_ROLES.includes(role);
    const home = ops ? route('admin.dashboard') : role === 'mdu_coordinator' ? route('admin.mdu.index') : route('admin.companies.index');
    const navItem = (tab: AdminActiveTab, href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
        const isActive = active === tab;
        return (
            <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex items-center px-3.5 py-2.5 rounded-md text-[13px] font-semibold transition-[background-color,color,transform] duration-200 active:scale-[.98] ${
                    isActive
                        ? 'bg-green-deep text-white shadow-[0_6px_14px_-10px_rgba(12,51,37,.8)]'
                        : 'text-slate-600 hover:text-ink hover:bg-paper'
                }`}
            >
                <Icon
                    className={`w-4 h-4 mr-3 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        isActive ? 'text-lime' : 'text-slate-400 group-hover:text-green-deep'
                    }`}
                />
                <span className="truncate">{label}</span>
            </Link>
        );
    };

    return (
        <>
            {/* Mobile Overlay */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-40 md:hidden transition-opacity"
                    onClick={onClose}
                />
            )}

            <aside
                className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200/80 flex flex-col shadow-2xl md:shadow-none flex-shrink-0 transition-transform duration-300 ease-in-out md:sticky md:top-0 md:h-screen md:translate-x-0 ${
                    isMobileOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="flex-1 min-h-0 overflow-y-auto">
                    {/* Brand Header */}
                    <div className="h-20 flex items-center justify-between px-5 border-b border-slate-100">
                        <Link href={home} className="flex items-center gap-3">
                            <img
                                src={Welltrash_logo}
                                alt="WellTrash Logo"
                                className="h-9 w-9 object-contain"
                            />
                            <div>
                                <span className="font-extrabold text-sm text-slate-900 tracking-tight flex items-center gap-1">
                                    WellTrash
                                </span>
                            </div>
                        </Link>

                        <button
                            onClick={onClose}
                            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg md:hidden"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Nav Categories */}
                    <nav className="mt-4 px-3 space-y-4 pb-6">
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                Menu Utama
                            </div>
                            <div className="space-y-1">
                                {ops && navItem('dashboard', route('admin.dashboard'), 'Dasbor Analitik', LayoutDashboard)}
                                {commercial && navItem('companies', route('admin.companies.index'), 'Semua Perusahaan', Building2)}
                            </div>
                        </div>

                        {commercial && (
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                Manajemen
                            </div>
                            <div className="space-y-1">
                                {ACCOUNT_ROLES.includes(role) && navItem('accounts', route('admin.accounts.index'), 'Kelola Akun', Users)}
                                {navItem('pending', route('admin.companies.pending'), 'Persetujuan Mitra', Clock)}
                                {navItem('cancellations', route('admin.companies.cancellations'), 'Permintaan Batal', Ban)}
                            </div>
                        </div>
                        )}

                        {(ops || role === 'web_admin') && (
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                Operasional
                            </div>
                            <div className="space-y-1">
                                {navItem('map', route('admin.monitoring.map'), 'Monitor Operasional', MapPin)}
                                {ops && navItem('vehicles', route('admin.vehicles.index'), 'Inventaris Armada', CarFront)}
                                {ops && navItem('priorities', route('admin.priorities.index'), 'Prioritas Mitra', ListOrdered)}
                                {ops && navItem('attendance', route('admin.attendance.index'), 'Absensi CleanUP', CalendarCheck2)}
                            </div>
                        </div>
                        )}

                        {mdu && (
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                Material Daur Ulang
                            </div>
                            <div className="space-y-1">
                                {navItem('mdu', route('admin.mdu.index'), 'Stok & Penjualan', Recycle)}
                                {navItem('mdu-master', route('admin.mdu.master'), 'Material & Pembeli', ListChecks)}
                            </div>
                        </div>
                        )}

                        {commercial && (
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                Keuangan
                            </div>
                            <div className="space-y-1">
                                {navItem('invoices', route('admin.invoices.index'), 'Invoice Mitra', Receipt)}
                            </div>
                        </div>
                        )}

                        {(role === 'superadmin' || role === 'web_admin') && (
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                {role === 'superadmin' ? 'Superadmin' : 'Website'}
                            </div>
                            <div className="space-y-1">
                                {navItem('website', route('webadmin.dashboard'), 'Panel Website (PR)', Globe)}
                            </div>
                        </div>
                        )}

                        {/* Akses & Sesi Sistem */}
                        <div className="pt-2">
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                Akses & Sesi
                            </div>
                            <div className="space-y-1.5">
                                <Link
                                    href={route('logout')}
                                    method="post"
                                    as="button"
                                    className="group flex items-center w-full px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors duration-200"
                                >
                                    <LogOut className="w-4 h-4 mr-3 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
                                    <span>Keluar Sistem</span>
                                </Link>
                            </div>
                        </div>
                    </nav>
                </div>
            </aside>
        </>
    );
}
