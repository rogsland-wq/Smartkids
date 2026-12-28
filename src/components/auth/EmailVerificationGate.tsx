import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  MailCheck,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { UserRole } from '../../types/app';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';

export interface VerificationFeedback {
  type: 'info' | 'success' | 'error';
  message: string;
}

interface EmailVerificationGateProps {
  email: string;
  role: UserRole;
  feedback: VerificationFeedback | null;
  onCheckVerified: () => Promise<void>;
  onResend: () => Promise<{ ok: boolean; message: string }>;
  onBackToLogin: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Anak (Siswa)',
  parent: 'Orang Tua',
  teacher: 'Orang Tua',
  admin: 'Orang Tua',
};

const RESEND_COOLDOWN_SECONDS = 30;

export function EmailVerificationGate({
  email,
  role,
  feedback,
  onCheckVerified,
  onResend,
  onBackToLogin,
}: EmailVerificationGateProps) {
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onCheckVerified();
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      const res = await onResend();
      if (res.ok) {
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EEF4FF] via-[#F5F3FF] to-[#FEFCE8] flex flex-col justify-center py-8 px-4 sm:px-6">
      <div className="w-full max-w-lg mx-auto space-y-4">
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700 transition-colors min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Halaman Masuk
        </button>

        <GameCard tint="white" padding="lg" className="space-y-6 animate-pop-in">
          <div className="text-center space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-600 text-white shadow-[0_5px_0_0_#1D4ED8]">
              <MailCheck className="h-8 w-8" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-blue-700">
                Konfirmasi Akun {ROLE_LABELS[role]}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Verifikasi Email Terlebih Dahulu
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Akunmu sudah berhasil dibuat, tetapi kamu perlu memverifikasi email berikut sebelum masuk ke halaman akun:
              </p>
            </div>

            <div className="rounded-2xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-sm font-bold text-blue-900 break-all">
              {email}
            </div>
          </div>

          <ol className="space-y-2.5 rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                1
              </span>
              <span>
                Buka kotak masuk email <strong>{email}</strong> (periksa juga folder <strong>Spam</strong> atau <strong>Promosi</strong>).
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                2
              </span>
              <span>Klik tautan verifikasi yang telah kami kirimkan.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                3
              </span>
              <span>
                Kembali ke halaman ini lalu tekan tombol <strong>Saya Sudah Verifikasi</strong>.
              </span>
            </li>
          </ol>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`rounded-2xl border px-4 py-3 text-sm font-semibold flex items-start gap-2.5 ${
                feedback.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : feedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              {feedback.type === 'error' ? (
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    feedback.type === 'success' ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="space-y-3">
            <GameButton
              type="button"
              variant="success"
              size="lg"
              disabled={checking}
              onClick={() => {
                void handleCheck();
              }}
              className="w-full"
            >
              <RefreshCw
                className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {checking ? 'Memeriksa Status...' : 'Saya Sudah Verifikasi'}
            </GameButton>

            <GameButton
              type="button"
              variant="secondary"
              size="md"
              disabled={resending || cooldown > 0}
              onClick={() => {
                void handleResend();
              }}
              className="w-full"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {resending
                ? 'Mengirim Ulang...'
                : cooldown > 0
                  ? `Kirim Ulang dalam ${cooldown} detik`
                  : 'Kirim Ulang Email Verifikasi'}
            </GameButton>
          </div>

          <p className="text-center text-xs text-slate-500">
            Salah memasukkan email?{' '}
            <button
              type="button"
              onClick={onBackToLogin}
              className="font-bold text-blue-600 hover:underline"
            >
              Gunakan email lain
            </button>
          </p>
        </GameCard>
      </div>
    </div>
  );
}
