import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  CloudUpload,
  Eye,
  EyeOff,
  Gamepad2,
  GraduationCap,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import {
  validateLoginEmailPassword,
  validatePasswordResetEmail,
} from '../core/rbac';
import { authService } from '../services/authService';
import type { AppPage, UserAccountInfo } from '../types/app';

export type LoginPortal = 'student' | 'parent';
export type RegistrationTab = 'student' | 'parent';

interface PortalFeature {
  icon: LucideIcon;
  label: string;
}

interface PortalDefinition {
  portalName: string;
  titleHighlight: string;
  leftDescription: string;
  artworkSrc: string;
  artworkAlt: string;
  features: [PortalFeature, PortalFeature, PortalFeature];
  rightHeadingHighlight: string;
  rightSubtitle: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordPlaceholder: string;
  footerPrompt: string;
  footerActionLabel: string;
  registerTab: RegistrationTab;
  securityNote: string;
}

const PORTAL_CONFIG: Record<LoginPortal, PortalDefinition> = {
  student: {
    portalName: 'Portal Anak (Siswa) Smart Kids Academy',
    titleHighlight: 'Anak',
    leftDescription:
      'Tempat belajar yang seru dengan materi kurikulum SD, game edukasi interaktif, latihan otomatis, dan badge prestasi.',
    artworkSrc: '/assets/portals/portal-siswa-art.png',
    artworkAlt: 'Dua siswa SD belajar bersama menggunakan laptop dengan ceria',
    features: [
      { icon: Gamepad2, label: 'Materi & Game Edukasi' },
      { icon: Trophy, label: 'Level & Badge Prestasi' },
      { icon: TrendingUp, label: 'Analisis & Jadwal Belajar' },
    ],
    rightHeadingHighlight: 'Anak',
    rightSubtitle: 'Akses materi SD, game edukasi, latihan soal, dan jadwal belajarmu.',
    emailLabel: 'Email Anak',
    emailPlaceholder: 'Masukkan email anak',
    passwordPlaceholder: 'Masukkan kata sandi',
    footerPrompt: 'Belum punya akun?',
    footerActionLabel: 'Daftar akun Anak',
    registerTab: 'student',
    securityNote: 'Akunmu aman dan data belajar terlindungi.',
  },
  parent: {
    portalName: 'Portal Orang Tua Smart Kids Academy',
    titleHighlight: 'Orang Tua',
    leftDescription:
      'Pantau perkembangan belajar anak secara real-time, unggah soal secara mandiri, dan atur jadwal belajar harian.',
    artworkSrc: '/assets/portals/portal-orangtua-art.png',
    artworkAlt: 'Orang tua mendampingi anak belajar menggunakan laptop bersama di rumah',
    features: [
      { icon: BarChart3, label: 'Pantau Anak Real-Time' },
      { icon: CloudUpload, label: 'Upload & Kelola Soal' },
      { icon: CalendarCheck, label: 'Atur Jadwal Belajar' },
    ],
    rightHeadingHighlight: 'Orang Tua',
    rightSubtitle:
      'Pantau nilai, analisis belajar, unggah soal mandiri, dan susun jadwal belajar anak Anda.',
    emailLabel: 'Email Orang Tua',
    emailPlaceholder: 'Masukkan email Anda',
    passwordPlaceholder: 'Masukkan kata sandi Anda',
    footerPrompt: 'Belum punya akun?',
    footerActionLabel: 'Daftar sebagai Orang Tua',
    registerTab: 'parent',
    securityNote: 'Akun Anda aman dan data anak terlindungi.',
  },
};

interface LoginPageProps {
  initialMode?: 'login' | 'reset';
  portal?: LoginPortal;
  onChangePortal?: (portal: LoginPortal) => void;
  onNavigate: (page: AppPage, registerTab?: RegistrationTab) => void;
  onAuthSuccess: (user: UserAccountInfo) => void;
}

export function LoginPage({
  initialMode = 'login',
  portal = 'student',
  onChangePortal,
  onNavigate,
  onAuthSuccess,
}: LoginPageProps) {
  const [activePortal, setActivePortal] = useState<LoginPortal>(portal);
  const currentPortal: LoginPortal = onChangePortal ? portal : activePortal;
  const config = PORTAL_CONFIG[currentPortal];

  const [mode, setMode] = useState<'login' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handlePortalSwitch = (next: LoginPortal) => {
    setActivePortal(next);
    onChangePortal?.(next);
    setServerError('');
    setSuccessMessage('');
  };

  const handleGoogleSignIn = async () => {
    setServerError('');
    setSuccessMessage('');
    setSubmitting(true);
    try {
      const result = await authService.signInWithGoogle({
        role: currentPortal,
      });
      if (!result.ok || !result.user) {
        setServerError(result.message ?? 'Gagal masuk menggunakan akun Google.');
        return;
      }
      onAuthSuccess(result.user);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError('');
    setSuccessMessage('');

    const validation = validateLoginEmailPassword(email, password);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await authService.signInWithEmailPassword(email, password);
      if (!result.ok || !result.user) {
        setServerError(
          result.message ??
            'Alamat email belum terdaftar. Mohon periksa kembali penulisan email Anda, atau silakan Daftar terlebih dahulu.'
        );
        return;
      }
      onAuthSuccess(result.user);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError('');
    setSuccessMessage('');

    const validation = validatePasswordResetEmail(email);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await authService.sendPasswordReset(email);
      if (!result.ok) {
        setServerError(result.message ?? 'Gagal mengirim tautan reset kata sandi.');
        return;
      }
      setSuccessMessage(
        result.message ?? 'Instruksi atur ulang kata sandi telah dikirim ke emailmu.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#EFEAFF] via-[#E5DFFE] to-[#F3EEFF] flex flex-col justify-center py-6 px-4 sm:px-6 lg:px-8">
      {/* Decorative corner leaves */}
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="pointer-events-none select-none hidden sm:block fixed bottom-0 left-0 w-28 lg:w-36 h-auto opacity-85"
      >
        <path d="M-10 190 C5 120 40 90 95 95 C75 140 50 175 -10 190 Z" fill="#65C92A" />
        <path d="M-12 190 C-2 150 18 135 55 138 C42 162 24 182 -12 190 Z" fill="#8BE046" />
        <path d="M35 190 C50 140 85 115 135 122 C112 158 82 182 35 190 Z" fill="#52B71E" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="pointer-events-none select-none hidden sm:block fixed bottom-0 right-0 w-28 lg:w-36 h-auto opacity-85 -scale-x-100"
      >
        <path d="M-10 190 C5 120 40 90 95 95 C75 140 50 175 -10 190 Z" fill="#65C92A" />
        <path d="M-12 190 C-2 150 18 135 55 138 C42 162 24 182 -12 190 Z" fill="#8BE046" />
        <path d="M35 190 C50 140 85 115 135 122 C112 158 82 182 35 190 Z" fill="#52B71E" />
      </svg>

      <div className="relative z-10 w-full max-w-[1140px] mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('splash')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#3B2A7A] hover:text-[#6D28D9] transition-colors min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Beranda Awal
          </button>

          {/* 2-Role Portal Switcher (Anak & Orang Tua ONLY) */}
          <div
            role="group"
            aria-label="Pilih portal masuk"
            className="inline-flex items-center rounded-full bg-white/90 border border-purple-200 p-1 shadow-xs"
          >
            <button
              type="button"
              onClick={() => handlePortalSwitch('student')}
              aria-pressed={currentPortal === 'student'}
              className={`min-h-[34px] px-4 rounded-full text-xs font-display font-bold transition-colors ${
                currentPortal === 'student'
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-[#3B2A7A] hover:bg-purple-50'
              }`}
            >
              Portal Anak
            </button>
            <button
              type="button"
              onClick={() => handlePortalSwitch('parent')}
              aria-pressed={currentPortal === 'parent'}
              className={`min-h-[34px] px-4 rounded-full text-xs font-display font-bold transition-colors ${
                currentPortal === 'parent'
                  ? 'bg-[#059669] text-white shadow-xs'
                  : 'text-[#3B2A7A] hover:bg-emerald-50'
              }`}
            >
              Portal Orang Tua
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-stretch">
          {/* Left Showcase Card */}
          <section
            aria-label={config.portalName}
            className="lg:col-span-6 rounded-[32px] bg-gradient-to-b from-[#FAF8FF] via-[#F6F3FF] to-[#EFEAFF] border border-white shadow-[0_18px_45px_-16px_rgba(91,33,182,0.22)] px-5 sm:px-8 pt-6 pb-5 sm:pt-7 sm:pb-6 flex flex-col justify-between gap-4 overflow-hidden"
          >
            <div className="text-center space-y-2.5">
              <div className="flex items-center justify-center gap-3">
                <span className="h-[1.5px] w-10 sm:w-14 bg-[#A78BFA]/70 rounded-full" aria-hidden="true" />
                <div className="inline-flex items-center gap-2 text-[#6D28D9] font-display font-bold text-base sm:text-lg whitespace-nowrap">
                  <GraduationCap className="h-5 w-5 sm:h-6 sm:w-6 shrink-0" aria-hidden="true" />
                  <span>Smart Kids Academy</span>
                </div>
                <span className="h-[1.5px] w-10 sm:w-14 bg-[#A78BFA]/70 rounded-full" aria-hidden="true" />
              </div>

              <h1 className="font-display text-3xl sm:text-[42px] font-bold text-[#0F172A] leading-tight tracking-tight">
                Portal{' '}
                <span className="relative inline-block text-[#7C3AED]">
                  {config.titleHighlight}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 180 14"
                    fill="none"
                    className="absolute left-0 right-0 -bottom-2.5 w-full h-2.5 sm:h-3"
                  >
                    <path
                      d="M4 10 C 48 2, 128 2, 176 7"
                      stroke="#FACC15"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="text-sm sm:text-[15px] font-medium text-[#1E1B4B]/85 leading-relaxed max-w-md mx-auto pt-1">
                {config.leftDescription}
              </p>
            </div>

            <div className="relative flex-1 flex items-end justify-center min-h-[220px] sm:min-h-[260px] -mx-3 sm:-mx-5 overflow-hidden">
              <div className="relative w-full max-w-[500px]">
                <img
                  src={config.artworkSrc}
                  alt={config.artworkAlt}
                  className="w-full h-auto object-contain rounded-2xl select-none"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-[#F5F1FF] to-transparent"
                />
              </div>
            </div>

            <div className="rounded-[24px] bg-white border border-purple-100/90 shadow-[0_8px_24px_-12px_rgba(91,33,182,0.18)] grid grid-cols-3 divide-x divide-purple-100 px-2 py-3.5 sm:py-4">
              {config.features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.label}
                    className="flex flex-col items-center justify-start text-center gap-1.5 px-1.5 sm:px-2.5"
                  >
                    <Icon className="h-6 w-6 sm:h-7 sm:w-7 text-[#7C3AED] shrink-0" aria-hidden="true" />
                    <span className="text-[11px] sm:text-xs font-bold text-[#0F172A] leading-tight">
                      {feature.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Authentication Card */}
          <section
            aria-label={`Formulir masuk ${config.portalName}`}
            className="relative lg:col-span-6 rounded-[32px] bg-white border border-white shadow-[0_18px_45px_-16px_rgba(91,33,182,0.22)] px-6 sm:px-9 py-7 sm:py-9 flex flex-col justify-center overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-[#EDE9FE]/80 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-12 -right-8 h-32 w-32 rounded-full bg-[#EDE9FE]/70 blur-2xl"
            />

            <div className="relative z-10 w-full max-w-[420px] mx-auto space-y-5">
              {serverError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800 break-words overflow-hidden"
                >
                  {serverError}
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-start gap-2.5"
                >
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{successMessage}</span>
                </div>
              )}

              {mode === 'login' && (
                <>
                  <div className="text-center space-y-1.5">
                    <h2 className="font-display text-2xl sm:text-[34px] font-bold text-[#0F172A] leading-tight">
                      Masuk sebagai{' '}
                      <span className="text-[#7C3AED]">{config.rightHeadingHighlight}</span>
                    </h2>
                    <p className="text-sm sm:text-[15px] font-medium text-[#1E1B4B]/80 leading-relaxed max-w-sm mx-auto">
                      {config.rightSubtitle}
                    </p>
                  </div>

                  {/* Google Sign-In */}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[50px] px-5 py-2.5 rounded-full bg-white border-2 border-[#DDD6FE] hover:border-[#A78BFA] hover:bg-[#FAF8FF] text-[#0F172A] font-display font-bold text-sm sm:text-base shadow-[0_3px_0_0_#E9D5FF] active:translate-y-[1px] active:shadow-[0_2px_0_0_#E9D5FF] transition-[transform,background-color,border-color,box-shadow] flex items-center justify-center gap-3 disabled:opacity-60 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                  >
                    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>{submitting ? 'Menghubungkan Google...' : 'Masuk dengan Google'}</span>
                  </button>

                  <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>atau masuk dengan email &amp; kata sandi</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="login-email"
                        className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] mb-1.5"
                      >
                        <Mail className="h-4 w-4 text-[#1E1B4B] shrink-0" aria-hidden="true" />
                        <span>{config.emailLabel}</span>
                      </label>
                      <div className="relative">
                        <Mail
                          className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                          }}
                          placeholder={config.emailPlaceholder}
                          className={`w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-purple-200 ${
                            errors.email ? 'border-rose-400' : 'border-[#CBD5E1]'
                          }`}
                        />
                      </div>
                      {errors.email && (
                        <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="login-password"
                          className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A]"
                        >
                          <Lock className="h-4 w-4 text-[#1E1B4B] shrink-0" aria-hidden="true" />
                          <span>Kata Sandi</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrors({});
                            setServerError('');
                            setSuccessMessage('');
                          }}
                          className="text-xs font-bold text-[#7C3AED] hover:underline"
                        >
                          Lupa kata sandi?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock
                          className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                          }}
                          placeholder={config.passwordPlaceholder}
                          className={`w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border bg-[#F8FAFC] text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-purple-200 ${
                            errors.password ? 'border-rose-400' : 'border-[#CBD5E1]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-[#6D28D9] hover:bg-purple-50 transition-colors"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {errors.password && (
                        <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                          {errors.password}
                        </p>
                      )}
                    </div>

                    <div className="pt-1">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[52px] px-6 py-3 rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#7C3AED] to-[#6D28D9] hover:from-[#7C3AED] hover:to-[#5B21B6] text-white font-display font-bold text-base sm:text-lg shadow-[0_5px_0_0_#4C1D95] active:translate-y-[2px] active:shadow-[0_3px_0_0_#4C1D95] transition-[transform,background-color,box-shadow] flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                      >
                        <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span>{submitting ? 'Memeriksa Akun...' : 'Masuk'}</span>
                      </button>
                    </div>
                  </form>

                  <p className="text-sm text-center font-medium text-[#1E1B4B]">
                    {config.footerPrompt}{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('register', config.registerTab)}
                      className="font-bold text-[#7C3AED] hover:underline"
                    >
                      {config.footerActionLabel}
                    </button>
                  </p>

                  <div className="rounded-full bg-[#EFEAFF] px-4 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-[#3B2A7A]">
                    <ShieldCheck className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                    <span>{config.securityNote}</span>
                  </div>
                </>
              )}

              {mode === 'reset' && (
                <div className="space-y-5">
                  <div className="text-center space-y-1.5">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                      Reset <span className="text-[#7C3AED]">Kata Sandi</span>
                    </h2>
                    <p className="text-sm text-[#1E1B4B]/80 leading-relaxed">
                      Masukkan email akunmu dan kami akan mengirimkan tautan pemulihan kata sandi ke kotak masuk emailmu.
                    </p>
                  </div>

                  <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
                    <div>
                      <label
                        htmlFor="reset-email"
                        className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] mb-1.5"
                      >
                        <Mail className="h-4 w-4 text-[#1E1B4B] shrink-0" aria-hidden="true" />
                        <span>Alamat Email Terdaftar</span>
                      </label>
                      <div className="relative">
                        <Mail
                          className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          id="reset-email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (errors.email) setErrors({});
                          }}
                          placeholder={config.emailPlaceholder}
                          className={`w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border bg-[#F8FAFC] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:ring-4 focus:ring-purple-200 ${
                            errors.email ? 'border-rose-400' : 'border-[#CBD5E1]'
                          }`}
                        />
                      </div>
                      {errors.email && (
                        <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-600">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[52px] px-6 py-3 rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#7C3AED] to-[#6D28D9] hover:from-[#7C3AED] hover:to-[#5B21B6] text-white font-display font-bold text-base shadow-[0_5px_0_0_#4C1D95] active:translate-y-[2px] active:shadow-[0_3px_0_0_#4C1D95] transition-[transform,background-color,box-shadow] flex items-center justify-center gap-2 disabled:opacity-60 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>{submitting ? 'Mengirim Tautan...' : 'Kirim Tautan Reset Kata Sandi'}</span>
                    </button>
                  </form>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrors({});
                        setServerError('');
                        setSuccessMessage('');
                      }}
                      className="text-sm font-bold text-[#7C3AED] hover:underline"
                    >
                      Kembali ke {config.portalName}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
