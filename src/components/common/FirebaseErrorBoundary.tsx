import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  isQuotaError: boolean;
  friendlyMessage: string;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    isQuotaError: false,
    friendlyMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error?.message ?? '';
    const isQuota = raw.toLowerCase().includes('quota exceeded');
    const isPermission = raw.toLowerCase().includes('missing or insufficient permissions');

    let friendlyMessage =
      'Terjadi kendala sementara saat menyinkronkan data dengan Firebase. Silakan muat ulang halaman.';
    if (isQuota) {
      friendlyMessage =
        'Batas penggunaan harian Firestore (free tier) telah tercapai. Kuota akan direset otomatis besok hari (tengah malam waktu Pasifik).';
    } else if (isPermission) {
      friendlyMessage =
        'Akses ke data Firebase ditolak oleh aturan keamanan. Pastikan akun sudah masuk dan email telah terverifikasi.';
    }

    return {
      hasError: true,
      isQuotaError: isQuota,
      friendlyMessage,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Smart Kids Academy ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIREBASE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F4F7FE] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-3xl bg-white border border-slate-200 shadow-xl p-8 text-center space-y-5">
          <div className="h-14 w-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Ups! Koneksi Data Terhenti Sebentar
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{this.state.friendlyMessage}</p>
          </div>
          {this.state.isQuotaError && (
            <p className="text-xs text-slate-500">
              Informasi kuota:{' '}
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 underline font-semibold"
              >
                Buka Firebase Console Firestore
              </a>
            </p>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-2xl bg-blue-600 text-white font-display font-bold text-sm shadow-[0_3px_0_0_#1D4ED8] hover:bg-blue-700 transition-colors"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang Aplikasi
          </button>
        </div>
      </div>
    );
  }
}
