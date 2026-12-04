import { Link, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import React from 'react';
import Welltrash_logo from "../assets/img/logowelltrash.webp";
import {
    LayoutDashboard,
    Calendar,
    Store,
    Users,
    Layers,
    LogOut,
    X,
    Sparkles,
    ShieldCheck,
} from 'lucide-react';

interface Props {
    active: 'dashboard' | 'activities' | 'katalogs' | 'teams' | 'solutions';
    isMobileOpen?: boolean;
    onClose?: () => void;
}

export default function WebAdminSidebar({ active, isMobileOpen = false, onClose }: Props) {
    const role = usePage<PageProps>().props.auth.user.role;
    const isSuperadmin = role === 'superadmin';
    const isPr = role === 'web_admin';
    const navItem = (tab: 'dashboard' | 'activities' | 'katalogs' | 'teams' | 'solutions', href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
        const isActive = active === tab;
        return (
            <Link
                href={href}
                className={`group flex items-center px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                    isActive
                        ? 'bg-emerald-50 text-emerald-800 shadow-[inset_0_0_0_1px_rgba(5,150,105,0.2)]'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
            >
                <Icon
                    className={`w-4 h-4 mr-3 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                        isActive ? 'text-emerald-600' : 'text-slate-400 group-hover:text-emerald-600'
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

            <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200/80 flex flex-col shadow-2xl md:shadow-none flex-shrink-0 transition-transform duration-300 ease-in-out md:sticky md:top-0 md:h-screen md:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="flex-1 min-h-0 overflow-y-auto">
                    <div className="h-20 flex items-center justify-between px-5 border-b border-slate-100">
                        <Link href={route('webadmin.dashboard')} className="flex items-center gap-3">
                            <img src={Welltrash_logo} alt="WellTrash Logo" className="h-9 w-9 object-contain" />
                            <div>
                                <span className="font-extrabold text-sm text-slate-900 tracking-tight flex items-center gap-1">
                                    WellTrash <Sparkles className="w-3 h-3 text-emerald-600" />
                                </span>
                                <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest block -mt-0.5">
                                    Web Admin
                                </span>
                            </div>
                        </Link>
                        <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg md:hidden">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                
                    <nav className="mt-4 px-3 space-y-4 pb-6">
                        <div>
                            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">Konten Publik</div>
                            <div className="space-y-1">
                                {navItem('dashboard', route('webadmin.dashboard'), 'Beranda Admin', LayoutDashboard)}
                                {navItem('solutions', route('webadmin.solutions.index'), 'Solusi B2B', Layers)}
                                {navItem('activities', route('webadmin.activities.index'), 'Aktivitas Publik', Calendar)}
                                {navItem('katalogs', route('webadmin.katalogs.index'), 'Katalog Produk', Store)}
                                {navItem('teams', route('webadmin.teams.index'), 'Tim & Profil', Users)}
                            </div>
                        </div>

                        {(isSuperadmin || isPr) && (
                            <Link
                                href={isSuperadmin ? route('admin.dashboard') : route('admin.companies.index')}
                                className="group flex items-center px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100/70"
                            >
                                <ShieldCheck className="w-4 h-4 mr-3 shrink-0 text-slate-400 group-hover:text-emerald-600" />
                                <span className="truncate">{isSuperadmin ? 'Kembali ke Admin Console' : 'Data Mitra & Invoice'}</span>
                            </Link>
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
                                    className="group flex items-center w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200/80 hover:border-rose-600 transition-all duration-200 shadow-2xs"
                                >
                                    <LogOut className="w-4 h-4 mr-3 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5 text-rose-500 group-hover:text-white" />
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
