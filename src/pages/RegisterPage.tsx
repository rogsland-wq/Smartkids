import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  Layers,
  Lock,
  Mail,
  Phone,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  validateParentRegistration,
  validateStudentRegistration,
} from '../core/rbac';
import { authService } from '../services/authService';
import type { AppPage, AvatarId, ParentChildSummary, UserAccountInfo } from '../types/app';

type RegistrationTab = 'student' | 'parent';

interface RegisterPageProps {
  availableChildren: ParentChildSummary[];
  initialTab?: RegistrationTab;
  onNavigate: (page: AppPage) => void;
  onRegisterSuccess: (
    user: UserAccountInfo,
    createdChild?: ParentChildSummary,
    noticeMessage?: string
  ) => void;
}

const STUDENT_HIGHLIGHTS = [
  'Belajar lebih seru & interaktif',
  'Materi sesuai kurikulum',
  'Game edukasi yang menyenangkan',
  'Pantau perkembangan belajar',
];

const PARENT_HIGHLIGHTS = [
  'Dampingi belajar anak dengan mudah',
  'Pantau perkembangan belajar',
  'Lihat nilai dan hasil evaluasi',
  'Dukungan pembelajaran yang terarah',
];

function GoogleLogoSvg() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.29a12 12 0 0 0 0 10.78l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.29 6.61l3.99 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

function ParentProfileClipboardSvg() {
  return (
    <svg
      viewBox="0 0 116 96"
      fill="none"
      className="h-[72px] w-[88px] shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Yellow sparkles */}
      <path d="M90 22 L100 13" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M96 31 L108 28" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M95 40 L105 42" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />

      {/* Clipboard body tilted gently */}
      <g transform="rotate(6 46 48)">
        <rect x="12" y="12" width="66" height="76" rx="12" fill="#7C3AED" />
        <rect x="16" y="16" width="58" height="68" rx="9" fill="#F6F3FF" />
        {/* Top clip */}
        <rect x="33" y="7" width="24" height="12" rx="6" fill="#6D28D9" />
        <circle cx="45" cy="12" r="2.5" fill="#DDD6FE" />

        {/* Row 1 mini profile */}
        <rect x="22" y="27" width="16" height="16" rx="5" fill="#DDD6FE" />
        <circle cx="30" cy="33" r="3.2" fill="#6D28D9" />
        <path d="M25.2 40.5 C25.8 37.8 34.2 37.8 34.8 40.5" fill="#6D28D9" />
        <rect x="42" y="30" width="24" height="4" rx="2" fill="#A78BFA" />
        <rect x="42" y="37" width="17" height="3.5" rx="1.75" fill="#C4B5FD" />

        {/* Row 2 mini profile */}
        <rect x="22" y="51" width="16" height="16" rx="5" fill="#BFDBFE" />
        <circle cx="30" cy="57" r="3.2" fill="#2563EB" />
        <path d="M25.2 64.5 C25.8 61.8 34.2 61.8 34.8 64.5" fill="#2563EB" />
        <rect x="42" y="54" width="21" height="4" rx="2" fill="#93C5FD" />
        <rect x="42" y="61" width="14" height="3.5" rx="1.75" fill="#CBD5E1" />
      </g>

      {/* Bright green + circle badge */}
      <circle cx="74" cy="64" r="16" fill="#16A34A" />
      <circle cx="74" cy="62" r="14.5" fill="#22C55E" />
      <path d="M74 55.5 V68.5 M67.5 62 H80.5" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function SmartKidsCrestLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center select-none ${compact ? 'scale-90' : ''}`}>
      {/* 3D Purple Graduation Cap over Open Golden Book */}
      <svg
        viewBox="0 0 220 108"
        fill="none"
        className={compact ? 'w-[138px] h-auto' : 'w-[172px] xl:w-[184px] h-auto'}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skaCapTop" x1="65" y1="8" x2="155" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A63DFF" />
            <stop offset="55%" stopColor="#8522F2" />
            <stop offset="100%" stopColor="#6914D4" />
          </linearGradient>
          <linearGradient id="skaCapBase" x1="80" y1="44" x2="140" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C1EEB" />
            <stop offset="100%" stopColor="#4F0DA8" />
          </linearGradient>
          <linearGradient id="skaGoldUpper" x1="34" y1="54" x2="186" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
          <linearGradient id="skaGoldLower" x1="26" y1="68" x2="194" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#FDE047" />
          </linearGradient>
          <linearGradient id="skaBookCover" x1="20" y1="84" x2="200" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7A22EC" />
            <stop offset="50%" stopColor="#4E0CA8" />
            <stop offset="100%" stopColor="#7A22EC" />
          </linearGradient>
          <linearGradient id="skaTassel" x1="112" y1="28" x2="156" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#EA8C00" />
          </linearGradient>
        </defs>

        {/* Open Book — Upper Golden Fanning Pages */}
        <path
          d="M 41 64 C 66 68, 92 77, 110 91 C 128 77, 154 68, 179 64"
          stroke="url(#skaGoldUpper)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Open Book — Lower Bright Yellow Fanning Pages */}
        <path
          d="M 32 76 C 60 77, 90 83, 110 95 C 130 83, 160 77, 188 76"
          stroke="url(#skaGoldLower)"
          strokeWidth="10.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Open Book — Deep Purple Cover Spine */}
        <path
          d="M 24 89 C 56 87, 88 90, 110 101 C 132 90, 164 87, 196 89"
          stroke="url(#skaBookCover)"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Subtle highlight along top edge of purple cover */}
        <path
          d="M 28 86.5 C 58 85, 89 88.5, 110 98.5 C 131 88.5, 162 85, 192 86.5"
          stroke="#9D4DFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Graduation Cap — Crown Base */}
        <path
          d="M 78 46 L 142 46 L 142 66 C 142 71, 124 78, 110 85 C 96 78, 78 71, 78 66 Z"
          fill="url(#skaCapBase)"
        />
        {/* Deep cast shadow under mortarboard on crown */}
        <path
          d="M 78 46 L 110 61 L 142 46 L 142 54 L 110 68 L 78 54 Z"
          fill="#3B0782"
          opacity="0.45"
        />

        {/* Graduation Cap — 3D Mortarboard Bevel (bottom thickness) */}
        <path
          d="M 52 34 L 110 59 L 168 34 L 168 38.5 C 168 40, 166.5 41.2, 164.8 42 L 112.5 64.5 C 110.9 65.2, 109.1 65.2, 107.5 64.5 L 55.2 42 C 53.5 41.2, 52 40, 52 38.5 Z"
          fill="#5B12C2"
        />

        {/* Graduation Cap — Top Glossy Diamond Mortarboard */}
        <path
          d="M 107.2 8.8 C 109 8, 111 8, 112.8 8.8 L 166.2 31.8 C 169 33, 169 36.2, 166.2 37.4 L 112.8 60.4 C 111 61.2, 109 61.2, 107.2 60.4 L 53.8 37.4 C 51 36.2, 51 33, 53.8 31.8 Z"
          fill="url(#skaCapTop)"
        />
        {/* Soft specular top edge highlight */}
        <path
          d="M 58 34 L 110 11.8 L 162 34"
          stroke="#C084FC"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.55"
        />

        {/* Golden Tassel Cord & Teardrop */}
        <path
          d="M 111 32 L 148 39 C 151 39.6, 152.5 41.5, 152.5 44.5 L 152.5 68"
          stroke="url(#skaTassel)"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="110.5" cy="32" r="3" fill="#FEF08A" />
        {/* Tassel Bulb */}
        <path
          d="M 152.5 60 C 156 66, 157.5 72, 156 77.5 C 155 80.5, 150 80.5, 149 77.5 C 147.5 72, 149 66, 152.5 60 Z"
          fill="url(#skaTassel)"
        />
      </svg>

      {/* Bold Deep-Indigo Smart Kids Title */}
      <span
        className={`font-display font-extrabold tracking-tight text-[#170958] leading-none -mt-0.5 whitespace-nowrap ${
          compact ? 'text-[26px]' : 'text-[32px] xl:text-[35px]'
        }`}
      >
        Smart Kids
      </span>

      {/* Royal Purple Rounded Pill for Academy */}
      <span
        className={`mt-1.5 inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#7B1FE8] to-[#560BBF] font-display font-bold text-white leading-none shadow-[0_6px_14px_-6px_rgba(86,11,191,0.65)] ${
          compact ? 'px-4 py-1 text-[16px]' : 'px-6 py-1.5 text-[19px] xl:text-[21px]'
        }`}
      >
        Academy
      </span>
    </div>
  );
}

export function RegisterPage({
  availableChildren,
  initialTab = 'student',
  onNavigate,
  onRegisterSuccess,
}: RegisterPageProps) {
  const [tab, setTab] = useState<RegistrationTab>(initialTab);

  // Shared fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Student-only fields
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('2016-05-12');
  const [grade, setGrade] = useState<number>(4);
  const avatarId: AvatarId = 'explorer';

  // Parent-only fields
  const [whatsappNumber, setWhatsappNumber] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const highlights = tab === 'student' ? STUDENT_HIGHLIGHTS : PARENT_HIGHLIGHTS;

  const handleSwitchTab = (nextTab: RegistrationTab) => {
    setTab(nextTab);
    setErrors({});
    setServerError('');
    setConfirmationMessage('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError('');
    setConfirmationMessage('');

    if (tab === 'student') {
      const payload = {
        fullName,
        username,
        email,
        password,
        birthDate,
        grade,
        avatarId,
      };
      const validation = validateStudentRegistration(payload);
      if (!validation.valid) {
        setErrors(validation.errors);
        return;
      }

      setErrors({});
      setSubmitting(true);
      try {
        const res = await authService.registerStudent(payload);
        if (!res.ok) {
          setServerError(res.message ?? 'Pendaftaran anak gagal. Silakan coba lagi.');
          return;
        }
        if (res.needsEmailConfirmation) {
          if (res.user) {
            onRegisterSuccess(res.user, res.createdChildRecord, res.message);
            return;
          }
          setConfirmationMessage(res.message ?? 'Silakan verifikasi email sebelum masuk.');
          return;
        }
        if (res.user) {
          onRegisterSuccess(res.user, res.createdChildRecord);
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Parent tab
    const payload = {
      fullName,
      whatsappNumber,
      email,
      password,
    };
    const validation = validateParentRegistration(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await authService.registerParent(payload, availableChildren);
      if (!res.ok) {
        setServerError(res.message ?? 'Pendaftaran orang tua gagal.');
        return;
      }
      if (res.needsEmailConfirmation) {
        if (res.user) {
          onRegisterSuccess(res.user, undefined, res.message);
          return;
        }
        setConfirmationMessage(res.message ?? 'Silakan verifikasi email sebelum masuk.');
        return;
      }
      if (res.user) {
        onRegisterSuccess(res.user);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleRegister = async () => {
    setServerError('');
    setConfirmationMessage('');
    setErrors({});

    setSubmitting(true);
    try {
      const res = await authService.signInWithGoogle({
        role: tab,
        fullName: fullName.trim() || undefined,
        username: tab === 'student' ? username.trim() || undefined : undefined,
        birthDate: tab === 'student' ? birthDate : undefined,
        grade: tab === 'student' ? grade : undefined,
        avatarId: tab === 'student' ? avatarId : undefined,
      });
      if (!res.ok || !res.user) {
        setServerError(res.message ?? 'Pendaftaran dengan Google gagal. Silakan coba lagi.');
        return;
      }
      onRegisterSuccess(res.user, res.createdChildRecord);
    } finally {
      setSubmitting(false);
    }
  };

  const inputBaseClass = (hasError: boolean) =>
    `w-full min-h-[46px] px-4 py-2.5 rounded-2xl border bg-[#F5F6FA] text-sm font-medium text-[#16124A] placeholder:text-[#7C849B] focus:bg-white focus:border-[#7C3AED] focus:outline-none focus:ring-4 focus:ring-purple-100 transition-colors ${
      hasError ? 'border-rose-400 bg-rose-50/40' : 'border-[#E2E6F2]'
    }`;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-gradient-to-b from-[#9AD8FF] via-[#C3EBFF] to-[#EEF4FF] flex flex-col justify-center py-5 px-4 sm:px-6 lg:px-8">
      {/* Ambient Soft Clouds */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-4 left-[54%] h-14 w-36 rounded-full bg-white/75 blur-md"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-28 left-[16%] h-12 w-32 rounded-full bg-white/65 blur-md"
      />

      {/* Decorative Lush Corner Leaves */}
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="pointer-events-none select-none hidden md:block fixed bottom-0 left-0 w-24 lg:w-28 h-auto opacity-95 z-0"
      >
        <path d="M-10 190 C5 115 45 85 100 92 C78 142 52 176 -10 190 Z" fill="#5FC424" />
        <path d="M-12 190 C0 148 20 132 58 136 C44 162 24 182 -12 190 Z" fill="#89DE44" />
        <path d="M32 190 C52 140 90 116 140 124 C116 160 84 182 32 190 Z" fill="#4BAE1B" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="pointer-events-none select-none hidden md:block fixed bottom-0 right-0 w-24 lg:w-28 h-auto opacity-95 -scale-x-100 z-0"
      >
        <path d="M-10 190 C5 115 45 85 100 92 C78 142 52 176 -10 190 Z" fill="#5FC424" />
        <path d="M-12 190 C0 148 20 132 58 136 C44 162 24 182 -12 190 Z" fill="#89DE44" />
        <path d="M32 190 C52 140 90 116 140 124 C116 160 84 182 32 190 Z" fill="#4BAE1B" />
      </svg>

      <div className="relative z-10 w-full max-w-[1160px] mx-auto space-y-3">
        {/* Top Back Link */}
        <div>
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="inline-flex items-center gap-2 text-sm font-display font-bold text-[#16124A] hover:text-[#6D28D9] transition-colors min-h-[40px] rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Kembali ke Halaman Masuk</span>
          </button>
        </div>

        {/* Main 2-Column Composition */}
        <div className="flex flex-col lg:flex-row items-stretch gap-6 lg:gap-7">
          {/* Left Visual Column */}
          <aside className="hidden lg:flex lg:w-[295px] xl:w-[315px] shrink-0 flex-col items-center justify-between pt-2">
            {/* Brand Crest Logo (Cap + Open Book + Smart Kids Academy) */}
            <div className="w-full flex items-center justify-center pt-0.5 pb-1">
              <SmartKidsCrestLogo />
            </div>

            {/* Kids Illustration + Curved Purple Highlights Card */}
            <div className="w-full flex flex-col items-center mt-4">
              {/* Cheerful Kids Image with Yellow Spark Accents */}
              <div className="relative w-full flex justify-center -mb-7 z-10">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 42 42"
                  className="absolute left-3 top-2 h-8 w-8 text-[#FACC15]"
                >
                  <path d="M10 26 L4 18" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                  <path d="M18 19 L14 8" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                  <path d="M27 17 L27 7" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                </svg>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 42 42"
                  className="absolute right-4 top-10 h-7 w-7 text-[#FACC15]"
                >
                  <path d="M10 18 L14 8" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                  <path d="M18 22 L27 14" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                  <path d="M21 29 L32 27" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
                </svg>
                <img
                  src="/assets/splash/hero-kids.png"
                  alt="Dua anak SD ceria belajar bersama dengan Smart Kids Academy"
                  className="w-[228px] xl:w-[244px] h-auto rounded-[28px] border-2 border-white/80 shadow-[0_14px_28px_-14px_rgba(30,64,175,0.28)] object-contain select-none"
                />
              </div>

              {/* Curved Purple Benefits Card */}
              <div className="relative w-full">
                {/* Soft Lavender Skirt Below */}
                <div
                  aria-hidden="true"
                  className="absolute -bottom-3 inset-x-3 h-10 rounded-[28px] bg-[#D8C7FF]/70 blur-[1px]"
                />
                <div className="relative rounded-[28px] rounded-tl-[46px] bg-gradient-to-br from-[#8B42F5] via-[#762AE8] to-[#5E1AD1] px-5 pt-11 pb-6 text-white shadow-[0_20px_38px_-16px_rgba(94,26,209,0.55)]">
                  <h2 className="font-display text-[21px] font-extrabold tracking-tight text-white mb-3.5">
                    Buat Akun Sekarang!
                  </h2>
                  <ul className="space-y-2.5">
                    {highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-[13.5px] font-medium leading-snug text-white/95">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-white shadow-xs">
                          <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Main Registration White Card */}
          <main className="flex-1 min-w-0 rounded-[32px] bg-white shadow-[0_24px_60px_-20px_rgba(37,99,235,0.22)] border border-white/90 p-5 sm:p-8 lg:p-9 flex flex-col justify-between">
            <div className="space-y-5">
              {/* Mobile Brand Row */}
              <div className="flex lg:hidden items-center justify-center pb-1">
                <SmartKidsCrestLogo compact />
              </div>

              {/* Card Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E1F8E8] px-3.5 py-1 text-xs font-bold text-[#157A3C]">
                    <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Pendaftaran Akun</span>
                  </span>
                  <h1 className="font-display text-2xl sm:text-[34px] font-extrabold tracking-tight text-[#16124A] leading-tight mt-2">
                    {tab === 'student' ? 'Buat Akun Anak' : 'Buat Akun Orang Tua'}
                  </h1>
                  {/* Curved Golden Underline */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 220 12"
                    fill="none"
                    className="w-44 sm:w-56 h-2.5 mt-0.5"
                  >
                    <path
                      d="M3 8 C 65 2, 155 2, 216 7"
                      stroke="#FACC15"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                {/* Daftar dengan Google Pill */}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleRegister}
                  className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 py-2.5 rounded-full bg-white hover:bg-slate-50 border border-[#E2E6F2] shadow-[0_8px_20px_-12px_rgba(15,23,42,0.28)] text-sm font-display font-bold text-[#16124A] transition-[transform,background-color,box-shadow] active:translate-y-[1px] disabled:opacity-60 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200"
                >
                  <GoogleLogoSvg />
                  <span>Daftar dengan Google</span>
                </button>
              </div>

              {/* Error / Confirmation Alerts */}
              {serverError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800"
                >
                  {serverError}
                </div>
              )}

              {confirmationMessage && (
                <div
                  role="status"
                  className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3.5 text-sm font-semibold text-emerald-900 flex items-start gap-2.5"
                >
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-2">
                    <p>{confirmationMessage}</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('login')}
                      className="inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-display font-bold transition-colors"
                    >
                      Ke Halaman Masuk
                    </button>
                  </div>
                </div>
              )}

              {/* Registration Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {/* 1. Pilih Peran Pengguna */}
                <div className="space-y-2.5">
                  <span className="block font-display text-[15px] font-bold text-[#16124A]">
                    1. Pilih Peran Pengguna
                  </span>
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
                    role="group"
                    aria-label="Pilih peran pengguna"
                  >
                    <button
                      type="button"
                      onClick={() => handleSwitchTab('student')}
                      aria-pressed={tab === 'student'}
                      className={`relative min-h-[54px] px-5 py-3 rounded-2xl font-display font-bold text-base inline-flex items-center justify-center gap-2.5 transition-[transform,background-color,border-color,box-shadow] active:translate-y-[1px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200 ${
                        tab === 'student'
                          ? 'bg-gradient-to-r from-[#8B42F5] to-[#6820E4] text-white border-2 border-[#6820E4] shadow-[0_12px_24px_-12px_rgba(104,32,228,0.7)]'
                          : 'bg-[#F7F6FE] hover:bg-[#F1EDFF] text-[#16124A] border-[1.5px] border-[#DBD4FA] hover:border-[#A78BFA]'
                      }`}
                    >
                      <GraduationCap
                        className={`h-5 w-5 shrink-0 ${tab === 'student' ? 'text-white' : 'text-[#6D28D9]'}`}
                        aria-hidden="true"
                      />
                      <span>Anak (Siswa)</span>
                      {tab === 'student' && (
                        <span className="absolute right-3.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#6820E4]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSwitchTab('parent')}
                      aria-pressed={tab === 'parent'}
                      className={`relative min-h-[54px] px-5 py-3 rounded-2xl font-display font-bold text-base inline-flex items-center justify-center gap-2.5 transition-[transform,background-color,border-color,box-shadow] active:translate-y-[1px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-200 ${
                        tab === 'parent'
                          ? 'bg-gradient-to-r from-[#8B42F5] to-[#6820E4] text-white border-2 border-[#6820E4] shadow-[0_12px_24px_-12px_rgba(104,32,228,0.7)]'
                          : 'bg-[#F7F6FE] hover:bg-[#F1EDFF] text-[#16124A] border-[1.5px] border-[#DBD4FA] hover:border-[#A78BFA]'
                      }`}
                    >
                      <Users
                        className={`h-5 w-5 shrink-0 ${tab === 'parent' ? 'text-white' : 'text-[#6D28D9]'}`}
                        aria-hidden="true"
                      />
                      <span>Orang Tua</span>
                      {tab === 'parent' && (
                        <span className="absolute right-3.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#6820E4]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* 2. Role-Specific Input Grid */}
                {tab === 'student' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                    {/* Nama Lengkap */}
                    <div>
                      <label
                        htmlFor="reg-name"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <User className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Nama Lengkap</span>
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
                        }}
                        placeholder="Contoh: Raka Aditya"
                        className={inputBaseClass(Boolean(errors.fullName))}
                      />
                      {errors.fullName && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.fullName}
                        </p>
                      )}
                    </div>

                    {/* Username */}
                    <div>
                      <label
                        htmlFor="reg-username"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <AtSign className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Username</span>
                      </label>
                      <input
                        id="reg-username"
                        type="text"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (errors.username) setErrors((prev) => ({ ...prev, username: '' }));
                        }}
                        placeholder="Contoh: raka_hebat4"
                        className={inputBaseClass(Boolean(errors.username))}
                      />
                      {errors.username && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.username}
                        </p>
                      )}
                    </div>

                    {/* Alamat Email */}
                    <div>
                      <label
                        htmlFor="reg-email"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Mail className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Alamat Email</span>
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                        }}
                        placeholder="Contoh: nama@smartkids.id"
                        className={inputBaseClass(Boolean(errors.email))}
                      />
                      {errors.email && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    {/* Kata Sandi */}
                    <div>
                      <label
                        htmlFor="reg-password"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Lock className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Kata Sandi (min. 8 karakter)</span>
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                          }}
                          placeholder="Buat kata sandi yang kuat"
                          className={`${inputBaseClass(Boolean(errors.password))} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-[#4C4775] hover:text-[#6D28D9] hover:bg-purple-50 transition-colors"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {errors.password && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.password}
                        </p>
                      )}
                    </div>

                    {/* Tanggal Lahir */}
                    <div>
                      <label
                        htmlFor="reg-birthdate"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Calendar className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Tanggal Lahir</span>
                      </label>
                      <input
                        id="reg-birthdate"
                        type="date"
                        value={birthDate}
                        onChange={(e) => {
                          setBirthDate(e.target.value);
                          if (errors.birthDate) setErrors((prev) => ({ ...prev, birthDate: '' }));
                        }}
                        className={inputBaseClass(Boolean(errors.birthDate))}
                      />
                      {errors.birthDate && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.birthDate}
                        </p>
                      )}
                    </div>

                    {/* Jenjang Kelas */}
                    <div>
                      <label
                        htmlFor="reg-grade"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Layers className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Jenjang Kelas</span>
                      </label>
                      <div className="relative">
                        <select
                          id="reg-grade"
                          value={grade}
                          onChange={(e) => setGrade(Number(e.target.value))}
                          className={`${inputBaseClass(false)} appearance-none pr-10 font-semibold`}
                        >
                          {[1, 2, 3, 4, 5, 6].map((g) => (
                            <option key={g} value={g}>
                              Kelas {g}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none h-4 w-4 text-[#16124A] absolute right-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                    {/* Nama Lengkap Orang Tua */}
                    <div>
                      <label
                        htmlFor="reg-parent-name"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <User className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Nama Lengkap Orang Tua</span>
                      </label>
                      <input
                        id="reg-parent-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
                        }}
                        placeholder="Contoh: Budi Santoso"
                        className={inputBaseClass(Boolean(errors.fullName))}
                      />
                      {errors.fullName && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.fullName}
                        </p>
                      )}
                    </div>

                    {/* Nomor WhatsApp */}
                    <div>
                      <label
                        htmlFor="reg-parent-wa"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Phone className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Nomor WhatsApp</span>
                      </label>
                      <input
                        id="reg-parent-wa"
                        type="tel"
                        inputMode="tel"
                        value={whatsappNumber}
                        onChange={(e) => {
                          setWhatsappNumber(e.target.value);
                          if (errors.whatsappNumber) {
                            setErrors((prev) => ({ ...prev, whatsappNumber: '' }));
                          }
                        }}
                        placeholder="Contoh: 0812 3456 7890"
                        className={inputBaseClass(Boolean(errors.whatsappNumber))}
                      />
                      {errors.whatsappNumber && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.whatsappNumber}
                        </p>
                      )}
                    </div>

                    {/* Alamat Email */}
                    <div>
                      <label
                        htmlFor="reg-parent-email"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Mail className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Alamat Email</span>
                      </label>
                      <input
                        id="reg-parent-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                        }}
                        placeholder="Contoh: budi@email.com"
                        className={inputBaseClass(Boolean(errors.email))}
                      />
                      {errors.email && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.email}
                        </p>
                      )}
                    </div>

                    {/* Kata Sandi */}
                    <div>
                      <label
                        htmlFor="reg-parent-password"
                        className="flex items-center gap-2 text-[13.5px] font-bold text-[#16124A] mb-1.5"
                      >
                        <Lock className="h-4 w-4 text-[#6D28D9] shrink-0" aria-hidden="true" />
                        <span>Kata Sandi (min. 8 karakter)</span>
                      </label>
                      <div className="relative">
                        <input
                          id="reg-parent-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
                          }}
                          placeholder="Buat kata sandi yang kuat"
                          className={`${inputBaseClass(Boolean(errors.password))} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-[#4C4775] hover:text-[#6D28D9] hover:bg-purple-50 transition-colors"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {errors.password && (
                        <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                          {errors.password}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Contextual Divider (Student) or Info Callout Banner (Parent) */}
                {tab === 'parent' ? (
                  <div className="rounded-2xl bg-[#F4F0FF] border border-[#EAE2FF] px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#7C3AED] text-[#7C3AED] bg-white">
                        <Info className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <p className="text-xs sm:text-[13.5px] font-semibold text-[#1E1B4B] leading-relaxed">
                        Setelah akun dibuat, Anda dapat menambahkan dan menghubungkan data anak pada menu &ldquo;Profil Anak&rdquo;.
                      </p>
                    </div>
                    <div className="hidden sm:block">
                      <ParentProfileClipboardSvg />
                    </div>
                  </div>
                ) : (
                  <hr className="border-[#E6E8F4] my-2" />
                )}

                {/* Bottom Footer Row */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
                  <p className="text-sm font-medium text-[#1E1B4B]">
                    Sudah memiliki akun?{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('login')}
                      className="font-bold text-[#6D28D9] hover:text-[#5B21B6] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-200 rounded"
                    >
                      Masuk sekarang
                    </button>
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 min-h-[50px] px-7 py-3 rounded-full bg-gradient-to-r from-[#8B42F5] to-[#5E1AD1] hover:from-[#7C3AED] hover:to-[#4F15B5] text-white font-display font-bold text-[15px] shadow-[0_12px_26px_-10px_rgba(94,26,209,0.75)] active:translate-y-[1px] transition-[transform,background-color,box-shadow] disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                  >
                    <span>
                      {submitting
                        ? 'Mendaftarkan Akun...'
                        : tab === 'student'
                          ? 'Buat Akun & Mulai Belajar'
                          : 'Buat Akun & Dampingi Anak'}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </form>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
