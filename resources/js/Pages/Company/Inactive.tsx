import { Head, Link } from '@inertiajs/react';
import React from 'react';
import { Lock } from 'lucide-react';

export default function Inactive() {
    return (
        <div className="min-h-screen flex flex-col justify-center items-center bg-paper p-4 font-sans relative overflow-hidden">
            <Head title="Akun Dinonaktifkan" />
            
            <div className="max-w-md w-full bg-white shadow-[0_20px_60px_rgb(0,0,0,0.04)] rounded-lg p-10 text-center border border-gray-100">
                <div className="w-20 h-20 bg-gray-50 rounded-lg flex items-center justify-center mx-auto mb-6 border border-gray-200">
                    <Lock className="w-10 h-10 text-gray-500" aria-hidden="true" />
                </div>
                
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">Akun Dinonaktifkan</h2>
                <p className="text-gray-500 mb-8 leading-relaxed">
                    Mohon maaf, layanan kemitraan Anda saat ini sedang dinonaktifkan oleh tim admin kami. Silakan hubungi admin via WhatsApp untuk informasi lebih lanjut.
                </p>

                <div className="flex flex-col gap-3">
                    <a
                        href="https://wa.me/62819848706"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center px-6 py-4 bg-[#FE961C] text-white rounded-md font-medium text-sm shadow-md hover:shadow-lg transition-colors"
                    >
                        Hubungi Admin
                    </a>
                    <Link
                        href={route('logout')}
                        method="post"
                        as="button"
                        className="w-full inline-flex items-center justify-center px-6 py-4 bg-white border border-gray-200 rounded-md font-medium text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                        Keluar
                    </Link>
                </div>
            </div>
        </div>
    );
}
