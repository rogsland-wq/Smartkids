import {
  Bell,
  Compass,
  Info,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Type,
  Volume2,
} from 'lucide-react';
import { canAccessPage } from '../core/rbac';
import { DEMO_STAGE_INFO } from '../demo/demoData';
import type { AppPage, UserAccountInfo, UserPreferences, UserRole } from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';

interface SettingsPageProps {
  role: UserRole;
  account: UserAccountInfo;
  preferences: UserPreferences;
  onTogglePreference: (key: keyof UserPreferences) => void;
  onNavigate: (page: AppPage) => void;
  onResetDemo: () => void;
  onLogout: () => void;
}

const ALL_PAGES_SHORTCUTS: { page: AppPage; label: string }[] = [
  { page: 'student-dashboard', label: 'Beranda Anak' },
  { page: 'learning-world', label: 'Materi Belajar' },
  { page: 'edu-games', label: 'Game Edukasi' },
  { page: 'quiz', label: 'Latihan & Evaluasi' },
  { page: 'student-progress', label: 'Analisis & Level' },
  { page: 'parent-dashboard', label: 'Pantau Anak' },
  { page: 'question-bank', label: 'Upload Soal' },
  { page: 'study-schedule', label: 'Jadwal Belajar' },
  { page: 'profile', label: 'Profil' },
  { page: 'settings', label: 'Pengaturan' },
];

export function SettingsPage({
  role,
  account,
  preferences,
  onTogglePreference,
  onNavigate,
  onResetDemo,
  onLogout,
}: SettingsPageProps) {
  const toggleRows: {
    key: keyof UserPreferences;
    title: string;
    desc: string;
    icon: typeof Volume2;
  }[] = [
    {
      key: 'soundEnabled',
      title: 'Efek Suara Game Edukasi',
      desc: 'Putar bunyi lembut saat menjawab kuis, mengklaim misi, atau berpindah kartu.',
      icon: Volume2,
    },
    {
      key: 'largeText',
      title: 'Ukuran Teks Ramah Anak (Lebih Besar)',
      desc: 'Memperbesar ukuran huruf agar makin nyaman dibaca siswa SD kelas 1–3.',
      icon: Type,
    },
    {
      key: 'reducedMotion',
      title: 'Kurangi Animasi Gerakan',
      desc: 'Meminimalkan animasi melayang dan transisi visual bagi mata sensitif.',
      icon: Sparkles,
    },
    {
      key: 'dailyReminder',
      title: 'Pengingat Misi Belajar Harian',
      desc: 'Aktifkan pengingat latihan harian untuk menjaga streak belajar.',
      icon: Bell,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-pop-in">
      {/* Preferences Toggles */}
      <GameCard tint="white" padding="lg" className="space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Pengaturan Aplikasi & Kenyamanan Belajar
          </h2>
          <p className="text-sm text-slate-600">
            Sesuaikan suara, keterbacaan teks, dan kenyamanan tampilan — otomatis tersimpan permanen di Cloud Firestore untuk semua perangkatmu.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {toggleRows.map((row) => {
            const Icon = row.icon;
            const checked = preferences[row.key];
            return (
              <div
                key={row.key}
                className="py-4 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-display font-bold text-base text-slate-900">{row.title}</p>
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{row.desc}</p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={row.title}
                  onClick={() => onTogglePreference(row.key)}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${
                    checked ? 'bg-blue-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      checked ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </GameCard>

      {/* Active Auth Session Info */}
      <GameCard tint="blue" padding="lg" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-blue-600" aria-hidden="true" />
              Sesi Autentikasi & Hak Akses Aktif
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Masuk sebagai <strong>{account.name}</strong> ({account.email}) · Peran:{' '}
              <strong className="uppercase">{role}</strong>
            </p>
          </div>
          <GameButton variant="danger" size="sm" onClick={onLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar untuk Ganti Akun
          </GameButton>
        </div>
        <p className="text-xs text-slate-600">
          Sesi dikelola langsung oleh Firebase Authentication dan tetap aktif saat aplikasi dibuka kembali selama token sesi masih valid.
        </p>
      </GameCard>

      {/* RBAC Route Protection Inspector */}
      <GameCard tint="white" padding="lg" className="space-y-4">
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
            <Compass className="h-5 w-5 text-purple-600" aria-hidden="true" />
            Uji Proteksi Halaman Berdasarkan Peran (RBAC)
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Halaman bertanda gembok berada di luar hak akses peranmu dan akan ditolak oleh penjaga rute.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {ALL_PAGES_SHORTCUTS.map((item) => {
            const allowed = canAccessPage(role, item.page, true);
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold text-left flex items-center justify-between gap-2 transition-colors ${
                  allowed
                    ? 'border-slate-200 bg-slate-50/70 hover:bg-blue-50 hover:border-blue-300 text-slate-800'
                    : 'border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 text-amber-900'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {!allowed && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </GameCard>

      {/* Stage Info + Reset */}
      <GameCard tint="white" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-slate-600 space-y-0.5">
            <p className="font-bold text-slate-800">{DEMO_STAGE_INFO.stageLabel}</p>
            <p>Kata sandi tidak pernah disimpan secara manual di Firestore — dikelola sepenuhnya oleh Firebase Authentication.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <GameButton variant="secondary" size="sm" onClick={onResetDemo}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset Data Progres
          </GameButton>
        </div>
      </GameCard>
    </div>
  );
}
