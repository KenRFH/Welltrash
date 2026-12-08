import React from "react";
import { Check, ArrowUpRight } from "lucide-react";
import Navbar from "@/Components/Navbar";
import Footer from "@/Components/Footer";
import { Link } from "@inertiajs/react";
import SEO from "@/Components/SEO";
import videoDemo from "@/assets/img/mini_demo.mp4";

const WA = "https://wa.me/62819848706?text=";

const facts = [
    { value: "3 layanan", label: "Rutin, acara & produk retur" },
    { value: "Kabupaten Jember", label: "Seluruh wilayah" },
    { value: "WellTrash Farm", label: "Pemilahan & pengolahan sendiri" },
    { value: "MOU resmi", label: "Untuk kemitraan rutin" },
];

const services = [
    {
        id: "pengelolaan",
        no: "01",
        name: "Penjemputan & Pengelolaan Sampah",
        target: "Bisnis, instansi & kawasan hunian",
        description:
            "Penjemputan sampah terjadwal langsung dari lokasi Anda, lalu diolah di fasilitas WellTrash Farm agar sesedikit mungkin berakhir di TPA.",
        features: [
            "Jadwal penjemputan rutin sesuai kebutuhan",
            "Armada tertutup dan petugas berseragam",
            "Pemilahan & daur ulang di WellTrash Farm",
            "Laporan tonase berkala untuk audit & ESG",
            "Perjanjian kerja sama (MOU) resmi",
        ],
        waText: "Halo WellTrash, saya ingin konsultasi layanan Penjemputan & Pengelolaan Sampah",
        register: true,
    },
    {
        id: "acara",
        no: "02",
        name: "Penjemputan Sampah Acara",
        target: "Event, festival, pernikahan & kegiatan publik",
        description:
            "Penanganan sampah untuk acara Anda, dari persiapan sampai lokasi kembali bersih setelah acara selesai.",
        features: [
            "Penjemputan sesuai jadwal acara",
            "Armada & petugas disesuaikan skala acara",
            "Lokasi bersih setelah acara selesai",
            "Sampah dipilah & diolah, bukan sekadar dibuang",
        ],
        waText: "Halo WellTrash, saya ingin konsultasi layanan Penjemputan Sampah Acara",
        register: false,
    },
    {
        id: "retur",
        no: "03",
        name: "Pengelolaan Produk Retur",
        target: "Distributor, ritel, pabrik & gudang",
        description:
            "Penjemputan produk retur, rusak, atau kedaluwarsa dari gudang maupun toko Anda, lalu dipilah dan diolah di WellTrash Farm sehingga tidak kembali beredar di pasaran.",
        features: [
            "Penjemputan dari gudang, toko, atau pabrik",
            "Pembongkaran produk langsung di tempat",
            "Produk dipastikan tidak beredar kembali",
            "Kemasan & isi dipilah untuk daur ulang",
            "Dokumentasi foto & berat setiap penjemputan",
        ],
        waText: "Halo WellTrash, saya ingin konsultasi layanan Pengelolaan Produk Retur",
        register: false,
    },
];

const reasons = [
    { title: "Berat sampah tercatat", desc: "Setiap penjemputan ditimbang dan dicatat, siap dipakai untuk laporan audit dan ESG." },
    { title: "Tanpa ceceran", desc: "Armada tertutup dan wadah standar mencegah bau dan cairan tercecer di jalan." },
    { title: "Diolah, bukan dibuang", desc: "Sampah organik diolah lewat maggot BSF, sisanya dipilah untuk daur ulang." },
];

// Section bg matches the recording's #F7F9FA edge; the mask fades all four sides into it.
const FADE = "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent), linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent)";
const VIDEO_FADE: React.CSSProperties = {
    maskImage: FADE,
    WebkitMaskImage: FADE,
    maskComposite: "intersect",
    WebkitMaskComposite: "source-in",
};

const btnPrimary =
    "h-11 px-5 inline-flex items-center justify-center gap-2 rounded-sm font-sans text-sm font-medium transition-colors bg-green-forest dark:bg-emerald-600 text-white hover:bg-ink dark:hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-forest";
const btnSecondary =
    "h-11 px-5 inline-flex items-center justify-center rounded-sm font-sans text-sm font-medium transition-colors border border-black/15 dark:border-zinc-700 text-ink dark:text-zinc-200 hover:border-ink dark:hover:border-zinc-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-forest";

const Services = () => {
    return (
        <div className="bg-white dark:bg-zinc-950 min-h-screen font-sans text-ink dark:text-zinc-100 selection:bg-lime selection:text-ink">
            <SEO />
            <Navbar />

            {/* Hero */}
            <section className="pt-32 md:pt-40 pb-12 md:pb-16 px-6 lg:px-12">
                <div className="max-w-[1200px] mx-auto">
                    <p className="font-sans text-sm text-green-forest dark:text-emerald-400 mb-4">Layanan</p>
                    <h1 className="max-w-3xl text-3xl sm:text-4xl lg:text-5xl font-sans font-semibold tracking-tight leading-[1.15] text-ink dark:text-white">
                        Penjemputan dan pengelolaan sampah di Kabupaten Jember
                    </h1>
                    <p className="max-w-2xl mt-5 font-sans text-base sm:text-lg text-muted dark:text-zinc-400 leading-relaxed">
                        Kami melayani penjemputan rutin untuk bisnis, instansi, dan perumahan, penjemputan sampah untuk acara, serta pengelolaan produk retur. Seluruh sampah dipilah dan diolah di WellTrash Farm.
                    </p>

                    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 mt-12 pt-6 border-t border-black/10 dark:border-zinc-800">
                        {facts.map((f) => (
                            <div key={f.value} className="pr-6">
                                <dt className="font-sans text-base font-medium text-ink dark:text-white">{f.value}</dt>
                                <dd className="mt-1 font-sans text-sm text-muted dark:text-zinc-400">{f.label}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>

            {/* Daftar layanan */}
            <section className="pt-8 pb-20 md:pt-12 md:pb-24 px-6 lg:px-12">
                <div className="max-w-[1200px] mx-auto">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-12 mb-12">
                        <h2 className="lg:col-span-5 text-2xl sm:text-3xl font-sans font-semibold tracking-tight text-ink dark:text-white">
                            Layanan kami
                        </h2>
                        <p className="lg:col-span-7 font-sans text-base text-muted dark:text-zinc-400 leading-relaxed">
                            Setiap layanan diawali survei lokasi. Penawaran disusun sesuai volume sampah, frekuensi penjemputan, dan jarak lokasi Anda.
                        </p>
                    </div>

                    <div className="border-t border-black/10 dark:border-zinc-800">
                        {services.map((svc) => (
                            <article
                                key={svc.id}
                                className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 py-10 md:py-12 border-b border-black/10 dark:border-zinc-800"
                            >
                                <div className="lg:col-span-5">
                                    <span className="font-mono text-sm text-muted dark:text-zinc-500 tabular-nums">{svc.no}</span>
                                    <h3 className="mt-3 font-sans text-xl sm:text-2xl font-semibold tracking-tight text-ink dark:text-white">
                                        {svc.name}
                                    </h3>
                                    <p className="mt-2 font-sans text-sm text-muted dark:text-zinc-400">{svc.target}</p>
                                </div>

                                <div className="lg:col-span-7">
                                    <p className="font-sans text-base text-ink/80 dark:text-zinc-300 leading-relaxed">{svc.description}</p>

                                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 mt-6">
                                        {svc.features.map((feat) => (
                                            <li key={feat} className="flex items-start gap-2 font-sans text-sm text-ink/80 dark:text-zinc-300">
                                                <Check className="w-4 h-4 mt-0.5 shrink-0 text-muted dark:text-zinc-500" strokeWidth={1.5} aria-hidden />
                                                <span className="leading-snug">{feat}</span>
                                            </li>
                                        ))}
                                    </ul>

                                    <div className="flex flex-col sm:flex-row gap-3 mt-8">
                                        <a href={WA + encodeURIComponent(svc.waText)} target="_blank" rel="noreferrer" className={btnPrimary}>
                                            Konsultasi via WhatsApp
                                            <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} aria-hidden />
                                        </a>
                                        {svc.register && (
                                            <Link href={route("register")} className={btnSecondary}>
                                                Daftar kemitraan
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* Standar operasional & video */}
            <section className="bg-[#F7F9FA] dark:bg-zinc-900 border-t border-black/10 dark:border-zinc-800 py-20 md:py-24 px-6 lg:px-12">
                <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                    <div className="lg:col-span-5">
                        <h2 className="text-2xl sm:text-3xl font-sans font-semibold tracking-tight text-ink dark:text-white">
                            Standar operasional kami
                        </h2>
                        <p className="mt-4 font-sans text-base text-muted dark:text-zinc-400 leading-relaxed">
                            Setiap penjemputan dijalankan dengan SOP kebersihan, armada berizin resmi, dan pencatatan yang bisa Anda cek kapan saja.
                        </p>
                        <dl className="mt-8 border-t border-black/10 dark:border-zinc-800">
                            {reasons.map((item) => (
                                <div key={item.title} className="py-4 border-b border-black/10 dark:border-zinc-800">
                                    <dt className="font-sans text-sm font-semibold text-ink dark:text-white">{item.title}</dt>
                                    <dd className="mt-1 font-sans text-sm text-muted dark:text-zinc-400 leading-relaxed">{item.desc}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>

                    <div className="lg:col-span-7">
                        <video
                            autoPlay
                            muted
                            loop
                            playsInline
                            aria-label="Armada dan petugas WellTrash saat penjemputan"
                            className="w-full aspect-video object-cover"
                            style={VIDEO_FADE}
                            src={videoDemo}
                        />
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="bg-green-deep dark:bg-zinc-900 text-white py-16 md:py-20 px-6 lg:px-12 border-t border-white/10 dark:border-zinc-800">
                <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-7">
                        <h2 className="text-2xl sm:text-3xl font-sans font-semibold tracking-tight">
                            Jadwalkan survei lokasi
                        </h2>
                        <p className="mt-3 font-sans text-base text-white/75 dark:text-zinc-300 leading-relaxed">
                            Tim kami datang ke lokasi Anda, menghitung perkiraan volume sampah, lalu menyusun jadwal dan penawaran resmi.
                        </p>
                    </div>
                    <div className="lg:col-span-5 flex flex-col sm:flex-row lg:justify-end gap-3">
                        <a
                            href="https://wa.me/62819848706?text=Halo%20WellTrash,%20kami%20ingin%20jadwalkan%20survei%20lokasi"
                            target="_blank"
                            rel="noreferrer"
                            className="h-11 px-5 inline-flex items-center justify-center gap-2 rounded-sm font-sans text-sm font-medium transition-colors bg-lime text-ink hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                        >
                            Hubungi via WhatsApp
                            <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} aria-hidden />
                        </a>
                        <Link
                            href={route("register")}
                            className="h-11 px-5 inline-flex items-center justify-center rounded-sm font-sans text-sm font-medium transition-colors border border-white/25 text-white hover:border-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
                        >
                            Daftar kemitraan
                        </Link>
                    </div>
                </div>
            </section>

            <Footer />
        </div>
    );
};

export default Services;
