import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { getDefaultHomeForRole } from '../../core/learningEngine';
import { getAccessDeniedReason } from '../../core/rbac';
import type { AppPage, UserRole } from '../../types/app';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';

interface ProtectedRouteGuardProps {
  role: UserRole | null;
  attemptedPage: AppPage;
  onReturnHome: (page: AppPage) => void;
}

export function ProtectedRouteGuard({
  role,
  attemptedPage,
  onReturnHome,
}: ProtectedRouteGuardProps) {
  const reason = getAccessDeniedReason(role, attemptedPage);
  const safeTarget: AppPage = role ? getDefaultHomeForRole(role) : 'login';

  return (
    <div className="max-w-xl mx-auto py-8 animate-pop-in">
      <GameCard tint="yellow" padding="lg" className="text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-500 text-white shadow-[0_4px_0_0_#B45309]">
          <ShieldAlert className="h-8 w-8" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-amber-800">Proteksi Akses Peran (RBAC)</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Halaman Ini Tidak Dapat Diakses
          </h2>
          <p role="alert" className="text-sm sm:text-base text-slate-700 leading-relaxed">
            {reason}
          </p>
        </div>

        <div className="pt-2 flex justify-center">
          <GameButton variant="primary" size="md" onClick={() => onReturnHome(safeTarget)}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {role ? 'Kembali ke Dashboard Saya' : 'Ke Halaman Masuk'}
          </GameButton>
        </div>
      </GameCard>
    </div>
  );
}
