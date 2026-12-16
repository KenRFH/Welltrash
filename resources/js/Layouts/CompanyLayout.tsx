import React, { useState } from 'react';
import { Head } from '@inertiajs/react';
import CompanySidebar, { CompanyActiveTab } from '@/Components/CompanySidebar';
import { Menu } from 'lucide-react';

interface Props {
    children: React.ReactNode;
    title: string;
    activeTab: CompanyActiveTab;
    subtitle?: string;
    company: {
        id?: number;
        company_name: string;
        subscription_plan?: string;
        subscription_status?: string;
        logo_path?: string | null;
    };
    userName?: string;
    headerAction?: React.ReactNode;
}

export default function CompanyLayout({
    children,
    title,
    activeTab,
    subtitle,
    company,
    userName,
    headerAction,
}: Props) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const currentDateStr = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(new Date());

    const initials = company?.company_name
        ? company.company_name.split(' ').map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
        : 'WT';

    return (
        <div className="flex min-h-screen bg-paper font-sans text-ink antialiased">
            <Head title={`${title} | Portal Mitra WellTrash`} />

            <CompanySidebar
                active={activeTab}
                isMobileOpen={isSidebarOpen}
                onClose={() => setIsSidebarOpen(false)}
                plan={company?.subscription_plan}
            />

            <div className="flex-1 flex flex-col min-w-0">
                <header className="h-14 flex items-center justify-between gap-4 px-4 sm:px-8 sticky top-0 z-30 bg-white border-b border-slate-200">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setIsSidebarOpen(true)}
                            className="p-2 -ml-2 text-slate-600 hover:text-ink hover:bg-slate-100 rounded-md md:hidden"
                            aria-label="Buka menu"
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                        <div className="min-w-0">
                            <h1 className="text-[15px] sm:text-base font-semibold text-ink truncate">{title}</h1>
                            {subtitle && (
                                <p className="hidden sm:block text-xs text-slate-500 truncate">{subtitle}</p>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden lg:block text-xs text-slate-500">{currentDateStr}</span>

                        {headerAction}

                        <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
                            {company?.logo_path ? (
                                <img src={`/storage/${company.logo_path}`} alt="" className="w-8 h-8 rounded-md object-cover border border-slate-200" />
                            ) : (
                                <div className="w-8 h-8 rounded-md bg-green-deep text-lime font-medium text-xs flex items-center justify-center" aria-hidden="true">
                                    {initials}
                                </div>
                            )}
                            <div className="hidden sm:flex flex-col leading-tight">
                                <span className="text-xs font-medium text-ink truncate max-w-[160px]">
                                    {company?.company_name || 'Mitra'}
                                </span>
                                <span className="text-xs text-slate-500 truncate max-w-[160px]">
                                    {userName || company?.subscription_plan || 'Mitra bisnis'}
                                </span>
                            </div>
                        </div>
                    </div>
                </header>

                <main className="flex-1 p-4 sm:p-6">
                    <div className="max-w-[1440px] mx-auto space-y-4">
                        {children}
                    </div>
                </main>

                <footer className="px-6 py-3 text-center text-xs text-slate-500 border-t border-slate-200">
                    &copy; {new Date().getFullYear()} WellTrash
                </footer>
            </div>
        </div>
    );
}
