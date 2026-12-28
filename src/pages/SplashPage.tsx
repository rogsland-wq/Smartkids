import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutGrid,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AppPage, UserRole } from '../types/app';

interface SplashPageProps {
  onNavigate: (page: AppPage) => void;
  onQuickEnterRole: (role: UserRole) => void;
}

type InfoSection = 'fitur' | 'tentang' | 'bantuan' | null;

const INFO_CONTENT: Record<
  Exclude<InfoSection, null>,
  { title: string; subtitle: string; items: { heading: string; text: string }[] }
> = {
  fitur: {
    title: 'Fitur Smart Kids Academy',
    subtitle: 'Fitur lengkap yang dirancang khusus untuk Anak SD Kelas 1–6 dan Orang Tua.',
    items: [
      {
        heading: 'Untuk Anak (Siswa SD)',
        text: 'Materi Belajar sesuai kurikulum SD kelas 1–6, Game Edukasi interaktif, Latihan & Evaluasi otomatis, Analisis Belajar, serta Level & Pencapaian.',
      },
      {
        heading: 'Untuk Orang Tua',
        text: 'Upload Soal secara mandiri, Pantau Anak secara real-time, serta atur Jadwal Belajar harian agar belajar lebih terstruktur.',
      },
    ],
  },
  tentang: {
    title: 'Tentang Smart Kids Academy',
    subtitle: 'Platform Edukasi Interaktif SD Kelas 1–6 untuk Anak dan Orang Tua',
    items: [
      {
        heading: 'Belajar Seru untuk Anak',
        text: 'Menghadirkan materi kurikulum SD, game edukasi, latihan soal otomatis, serta sistem level dan badge prestasi.',
      },
      {
        heading: 'Pendampingan Lengkap untuk Orang Tua',
        text: 'Orang tua dapat memantau progres belajar anak secara real-time, mengunggah soal mandiri, dan menyusun jadwal belajar harian.',
      },
      {
        heading: 'Tersinkron Lintas Perangkat',
        text: 'Progres, nilai, jadwal belajar, dan bank soal tersimpan rapi sehingga bisa dilanjutkan kapan saja.',
      },
    ],
  },
  bantuan: {
    title: 'Pusat Bantuan',
    subtitle: 'Panduan singkat memulai belajar di Smart Kids Academy.',
    items: [
      {
        heading: 'Cara Masuk Anak (Siswa)',
        text: 'Klik tombol Masuk sebagai Anak, lalu masuk menggunakan Google atau email dan kata sandi yang sudah terdaftar.',
      },
      {
        heading: 'Menghubungkan Akun Orang Tua',
        text: 'Saat mendaftar sebagai Orang Tua, masukkan kode penghubung anak dari halaman Profil Anak (contoh: SKA-BIMA-04).',
      },
      {
        heading: 'Upload Soal & Jadwal Belajar',
        text: 'Dari Portal Orang Tua, buka menu Upload Soal untuk mengunggah file soal (PDF/Word/Excel/Gambar) dan menu Jadwal Belajar untuk mengatur rutinitas harian anak.',
      },
    ],
  },
};

export function SplashPage({ onNavigate, onQuickEnterRole }: SplashPageProps) {
  const [activeInfo, setActiveInfo] = useState<InfoSection>(null);

  useEffect(() => {
    if (!activeInfo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveInfo(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeInfo]);

  const handleNavClick = (section: 'beranda' | Exclude<InfoSection, null>) => {
    if (section === 'beranda') {
      setActiveInfo(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveInfo(section);
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-gradient-to-b from-[#F5F2FF] via-[#F7F5FF] to-[#FFFFFF] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 w-full bg-white/90 backdrop-blur-md border-b border-purple-100/80 shadow-[0_4px_20px_-14px_rgba(91,33,182,0.22)]">
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-[62px] flex items-center justify-center lg:grid lg:grid-cols-[1fr_auto_1fr] gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleNavClick('beranda')}
            className="flex items-center gap-2.5 shrink-0 text-left lg:justify-self-start focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200 rounded-xl"
          >
            <GraduationCap className="h-7 w-7 text-[#7C3AED] shrink-0" aria-hidden="true" />
            <span className="font-display text-lg sm:text-xl font-bold text-[#1E1B4B] whitespace-nowrap">
              Smart Kids Academy
            </span>
          </button>

          {/* Center Symmetrical Navigation */}
          <nav
            aria-label="Tautan utama"
            className="hidden lg:inline-flex items-center gap-2 text-sm font-bold text-[#1E1B4B] justify-self-center"
          >
            <button
              type="button"
              onClick={() => handleNavClick('beranda')}
              className={`inline-flex items-center justify-center gap-1.5 h-10 min-w-[112px] px-3 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-200 ${
                activeInfo === null
                  ? 'border-[#7C3AED] text-[#6D28D9]'
                  : 'border-transparent hover:text-[#6D28D9]'
              }`}
            >
              <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Beranda</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('fitur')}
              className={`inline-flex items-center justify-center gap-1.5 h-10 min-w-[112px] px-3 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-200 ${
                activeInfo === 'fitur'
                  ? 'border-[#7C3AED] text-[#6D28D9]'
                  : 'border-transparent hover:text-[#6D28D9]'
              }`}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Fitur</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('tentang')}
              className={`inline-flex items-center justify-center gap-1.5 h-10 min-w-[112px] px-3 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-200 ${
                activeInfo === 'tentang'
                  ? 'border-[#7C3AED] text-[#6D28D9]'
                  : 'border-transparent hover:text-[#6D28D9]'
              }`}
            >
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Tentang</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('bantuan')}
              className={`inline-flex items-center justify-center gap-1.5 h-10 min-w-[112px] px-3 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-200 ${
                activeInfo === 'bantuan'
                  ? 'border-[#7C3AED] text-[#6D28D9]'
                  : 'border-transparent hover:text-[#6D28D9]'
              }`}
            >
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Bantuan</span>
            </button>
          </nav>

          {/* Symmetrical right spacer on desktop so nav remains dead-center */}
          <div className="hidden lg:block" aria-hidden="true" />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {/* Bright Sky-to-Cloud Hero Banner */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#B8ECFF] via-[#92DCFF] to-[#CBE9FF]">
          {/* Soft ambient cloud shapes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-[22%] h-24 w-64 rounded-full bg-white/55 blur-xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-10 left-[44%] h-14 w-36 rounded-full bg-white/70 blur-md"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#F7F5FF] via-[#F3EEFF]/80 to-transparent"
          />

          {/* Decorative corner leaves */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="pointer-events-none select-none hidden md:block absolute bottom-0 left-0 w-20 lg:w-24 h-auto opacity-90 z-10"
          >
            <path d="M-10 190 C5 115 45 85 100 92 C78 142 52 176 -10 190 Z" fill="#5FC424" />
            <path d="M-12 190 C0 148 20 132 58 136 C44 162 24 182 -12 190 Z" fill="#89DE44" />
            <path d="M32 190 C52 140 90 116 140 124 C116 160 84 182 32 190 Z" fill="#4BAE1B" />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="pointer-events-none select-none hidden md:block absolute bottom-0 right-0 w-20 lg:w-24 h-auto opacity-90 -scale-x-100 z-10"
          >
            <path d="M-10 190 C5 115 45 85 100 92 C78 142 52 176 -10 190 Z" fill="#5FC424" />
            <path d="M-12 190 C0 148 20 132 58 136 C44 162 24 182 -12 190 Z" fill="#89DE44" />
            <path d="M32 190 C52 140 90 116 140 124 C116 160 84 182 32 190 Z" fill="#4BAE1B" />
          </svg>

          <div className="relative z-10 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-6">
            <div className="grid grid-cols-1 lg:grid-cols-[1.18fr_0.78fr_1.18fr] gap-5 items-center">
              {/* Left Copy + CTA */}
              <div className="space-y-3.5 min-w-0">
                <p className="inline-flex items-center gap-2 rounded-full bg-white/85 backdrop-blur-sm border border-white px-3.5 py-1 text-xs font-bold text-[#4C1D95] shadow-sm">
                  <Gamepad2 className="h-3.5 w-3.5 text-[#7C3AED] shrink-0" aria-hidden="true" />
                  <span>Platform Belajar SD Kelas 1–6 · Anak &amp; Orang Tua</span>
                </p>

                <h1 className="font-display text-3xl sm:text-4xl xl:text-[42px] font-bold leading-[1.06] tracking-tight text-[#0F172A]">
                  Belajar Seru Seperti{' '}
                  <span className="block text-[#7C3AED]">Petualangan</span>
                  <span className="relative inline-block text-[#7C3AED]">
                    Pulau Ilmu
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 220 14"
                      fill="none"
                      className="absolute left-0 right-0 -bottom-2 w-full h-2.5 sm:h-3"
                    >
                      <path
                        d="M4 10 C 60 2, 160 2, 216 7"
                        stroke="#FACC15"
                        strokeWidth="6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h1>

                <p className="text-[13.5px] sm:text-[14px] font-medium text-[#1E1B4B]/90 leading-[1.52] pt-1">
                  Smart Kids Academy membantu anak SD kelas 1 sampai 6 belajar materi kurikulum, bermain game edukasi, mengerjakan latihan &amp; evaluasi otomatis, serta memudahkan orang tua memantau progres, mengunggah soal mandiri, dan mengatur jadwal belajar harian.
                </p>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onQuickEnterRole('student')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 xl:px-5 py-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] hover:from-[#7C3AED] hover:to-[#5B21B6] text-white font-display font-bold text-[13px] xl:text-sm shadow-[0_4px_0_0_#4C1D95] active:translate-y-[2px] active:shadow-[0_2px_0_0_#4C1D95] transition-[transform,background-color,box-shadow] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                  >
                    <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Mulai Petualangan</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 xl:px-5 py-2 rounded-full bg-white/95 hover:bg-white border-2 border-[#C4B5FD] text-[#1E1B4B] font-display font-bold text-[13px] xl:text-sm shadow-[0_4px_0_0_#DDD6FE] active:translate-y-[2px] active:shadow-[0_2px_0_0_#DDD6FE] transition-[transform,background-color,box-shadow] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                  >
                    <UserPlus className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                    <span>Daftar Akun Baru</span>
                  </button>
                </div>
              </div>

              {/* Center Joyful Kids Illustration */}
              <div className="flex items-end justify-center self-end">
                <img
                  src="/assets/splash/hero-kids.png"
                  alt="Dua siswa SD ceria belajar bersama dengan laptop"
                  className="w-full max-w-[260px] lg:max-w-[292px] h-auto rounded-[32px] border border-white/60 shadow-[0_16px_32px_-16px_rgba(30,64,175,0.24)] object-contain select-none"
                />
              </div>

              {/* Right 3D Island Frame + Bima Speech Card */}
              <div className="flex flex-col gap-2.5 min-w-0">
                <div className="rounded-[24px] overflow-hidden border-[3px] border-white bg-sky-200 shadow-[0_16px_34px_-14px_rgba(30,64,175,0.28)] aspect-[16/8.2]">
                  <img
                    src="/assets/splash/hero-island.png"
                    alt="Peta 3D Kepulauan Belajar Smart Kids Academy"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="rounded-[22px] bg-white/95 border border-white shadow-[0_10px_26px_-12px_rgba(91,33,182,0.2)] px-4 py-2.5 flex items-center gap-3">
                  <img
                    src="/assets/splash/hero-bima.png"
                    alt="Avatar Bima teman petualang belajar"
                    className="h-14 w-14 sm:h-[62px] sm:w-[62px] rounded-full object-cover shrink-0 border-2 border-[#DDD6FE] bg-sky-100"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-display text-[15px] sm:text-base font-bold text-[#4C1D95] leading-snug">
                      Hai! Aku Bima, teman petualang belajarmu.
                    </p>
                    <p className="text-xs sm:text-[12.5px] font-medium text-[#1E1B4B]/80 leading-relaxed">
                      Masuk atau daftar akun agar seluruh progres belajarmu, game edukasi, jadwal harian, dan badge prestasi tersimpan rapi lintas perangkat.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2-Role Selector Section (ONLY Anak / Siswa & Orang Tua) */}
        <section
          aria-labelledby="pilih-tampilan-heading"
          className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 space-y-5 flex-1 flex flex-col justify-center"
        >
          <div className="flex items-center justify-center gap-4">
            <span className="h-[3px] w-10 sm:w-16 rounded-full bg-[#A78BFA]" aria-hidden="true" />
            <h2
              id="pilih-tampilan-heading"
              className="font-display text-xl sm:text-2xl lg:text-[26px] font-bold text-[#0F172A] text-center"
            >
              Pilih Peran Pengguna
            </h2>
            <span className="h-[3px] w-10 sm:w-16 rounded-full bg-[#A78BFA]" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {/* Card 1: Anak (Siswa) */}
            <article className="rounded-[26px] bg-gradient-to-br from-[#DFF1FF] via-[#EFF8FF] to-[#DBEAFE] border-2 border-[#93C5FD]/80 shadow-[0_12px_26px_-14px_rgba(37,99,235,0.28)] overflow-hidden px-5 pt-5 pb-5 flex items-end gap-4">
              <img
                src="/assets/splash/role-siswa.png"
                alt="Anak SD memegang tablet belajar"
                className="w-[108px] sm:w-[120px] h-auto rounded-2xl object-contain shrink-0 self-end select-none"
              />
              <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-[0_3px_0_0_#1E40AF]">
                      <GraduationCap className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#0F172A]">
                      Anak (Siswa)
                    </h3>
                  </div>
                  <p className="text-xs sm:text-[13px] font-medium text-[#1E293B] leading-relaxed">
                    Akses materi belajar SD kelas 1–6, mainkan game edukasi interaktif, kerjakan latihan &amp; evaluasi, ikuti jadwal harian, dan raih level serta badge prestasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickEnterRole('student')}
                  className="w-full min-h-[42px] px-4 py-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white font-display font-bold text-xs sm:text-[13.5px] shadow-[0_4px_0_0_#1E3A8A] active:translate-y-[2px] active:shadow-[0_2px_0_0_#1E3A8A] transition-[transform,background-color,box-shadow] inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
                >
                  <span>Masuk sebagai Anak</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </article>

            {/* Card 2: Orang Tua */}
            <article className="rounded-[26px] bg-gradient-to-br from-[#DCFCE7] via-[#F0FDF4] to-[#D1FAE5] border-2 border-[#86EFAC]/80 shadow-[0_12px_26px_-14px_rgba(5,150,105,0.28)] overflow-hidden px-5 pt-5 pb-5 flex items-end gap-4">
              <img
                src="/assets/splash/role-orangtua.png"
                alt="Keluarga orang tua mendampingi anak belajar"
                className="w-[108px] sm:w-[120px] h-auto rounded-2xl object-contain shrink-0 self-end select-none"
              />
              <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-[0_3px_0_0_#065F46]">
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#0F172A]">
                      Orang Tua
                    </h3>
                  </div>
                  <p className="text-xs sm:text-[13px] font-medium text-[#1E293B] leading-relaxed">
                    Pantau perkembangan &amp; analisis belajar anak secara real-time, unggah dan kelola soal secara mandiri, serta atur jadwal belajar harian yang terstruktur.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickEnterRole('parent')}
                  className="w-full min-h-[42px] px-4 py-2 rounded-full bg-gradient-to-r from-[#059669] to-[#047857] hover:from-[#047857] hover:to-[#065F46] text-white font-display font-bold text-xs sm:text-[13.5px] shadow-[0_4px_0_0_#064E3B] active:translate-y-[2px] active:shadow-[0_2px_0_0_#064E3B] transition-[transform,background-color,box-shadow] inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
                >
                  <span>Masuk sebagai Orang Tua</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </article>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-purple-100 bg-white/90">
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-medium text-slate-600">
          <span>© 2026 Smart Kids Academy · Platform Belajar Anak &amp; Orang Tua</span>
          <span>Sinkronisasi Permanen Lintas Perangkat</span>
        </div>
      </footer>

      {/* Lightweight Info Modal for Kurikulum / Tentang / Bantuan */}
      {activeInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="splash-info-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setActiveInfo(null)}
        >
          <div
            className="w-full max-w-lg rounded-[28px] bg-white border border-purple-100 shadow-2xl p-6 space-y-5 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 id="splash-info-title" className="font-display text-2xl font-bold text-[#0F172A]">
                  {INFO_CONTENT[activeInfo].title}
                </h2>
                <p className="text-sm text-slate-600">{INFO_CONTENT[activeInfo].subtitle}</p>
              </div>
              <button
                type="button"
                aria-label="Tutup jendela informasi"
                onClick={() => setActiveInfo(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 hover:bg-purple-100 text-slate-600 hover:text-[#6D28D9] transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              {INFO_CONTENT[activeInfo].items.map((item) => (
                <div
                  key={item.heading}
                  className="rounded-2xl bg-[#F7F5FF] border border-purple-100 px-4 py-3 space-y-1"
                >
                  <p className="font-display text-sm font-bold text-[#4C1D95]">{item.heading}</p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setActiveInfo(null)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-sm font-bold text-slate-700 transition-colors"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveInfo(null);
                  onQuickEnterRole('student');
                }}
                className="min-h-[40px] px-5 py-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6D28D9] text-white text-sm font-display font-bold shadow-[0_3px_0_0_#4C1D95] transition-transform active:translate-y-[1px]"
              >
                Masuk Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
