import { useState, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  CloudUpload,
  Compass,
  Gamepad2,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Star,
  User,
  Users,
  X,
} from 'lucide-react';
import { normalizeActiveRole } from '../../core/rbac';
import { getAvatarForRole } from '../../demo/assets';
import type { AppPage, AvatarId, ParentChildSummary, UserRole } from '../../types/app';
import { GameImage } from '../ui/GameImage';

interface NavItem {
  id: AppPage;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}

interface AppShellProps {
  currentPage: AppPage;
  role: UserRole;
  userName: string;
  userSubtitle: string;
  avatarId: AvatarId;
  studentStars?: number;
  linkedChildren?: ParentChildSummary[];
  selectedChildId?: string;
  onSelectChild?: (childId: string) => void;
  pageTitle: string;
  onNavigate: (page: AppPage) => void;
  onLogout: () => void;
  children: ReactNode;
}

function getNavItemsForRole(role: UserRole): NavItem[] {
  const activeRole = normalizeActiveRole(role);
  if (activeRole === 'parent') {
    return [
      { id: 'parent-dashboard', label: 'Pantau Anak', shortLabel: 'Pantau', icon: Users },
      { id: 'question-bank', label: 'Upload Soal', shortLabel: 'Soal', icon: CloudUpload },
      { id: 'study-schedule', label: 'Jadwal Belajar', shortLabel: 'Jadwal', icon: CalendarCheck },
      { id: 'learning-world', label: 'Materi Belajar', shortLabel: 'Materi', icon: Compass },
      { id: 'profile', label: 'Profil', shortLabel: 'Profil', icon: User },
      { id: 'settings', label: 'Pengaturan', shortLabel: 'Setelan', icon: Settings },
    ];
  }

  return [
    { id: 'student-dashboard', label: 'Beranda', shortLabel: 'Beranda', icon: Home },
    { id: 'learning-world', label: 'Materi Belajar', shortLabel: 'Materi', icon: Compass },
    { id: 'edu-games', label: 'Game Edukasi', shortLabel: 'Game', icon: Gamepad2 },
    { id: 'quiz', label: 'Latihan & Evaluasi', shortLabel: 'Latihan', icon: ClipboardCheck },
    { id: 'student-progress', label: 'Analisis & Level', shortLabel: 'Analisis', icon: Award },
    { id: 'study-schedule', label: 'Jadwal Belajar', shortLabel: 'Jadwal', icon: CalendarCheck },
    { id: 'profile', label: 'Profil', shortLabel: 'Profil', icon: User },
  ];
}

export function AppShell({
  currentPage,
  role,
  userName,
  userSubtitle,
  avatarId,
  studentStars,
  linkedChildren = [],
  selectedChildId = '',
  onSelectChild,
  pageTitle,
  onNavigate,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeRole = normalizeActiveRole(role);
  const roleLabel = activeRole === 'student' ? 'Anak (Siswa)' : 'Orang Tua';
  const navItems = getNavItemsForRole(activeRole);
  const avatar = getAvatarForRole(activeRole, avatarId);

  const mobileBottomItems: NavItem[] =
    activeRole === 'student'
      ? [navItems[0], navItems[1], navItems[2], navItems[3], navItems[5]]
      : navItems.slice(0, 5);

  const isNavActive = (itemPage: AppPage) => {
    if (currentPage === itemPage) return true;
    if (
      itemPage === 'learning-world' &&
      (currentPage === 'subject' || currentPage === 'learning-material')
    ) {
      return true;
    }
    if (activeRole === 'parent' && itemPage === 'parent-dashboard' && currentPage === 'student-progress') {
      return true;
    }
    return false;
  };

  return (
    <div className="min-h-screen bg-[#F4F7FE] text-slate-800 flex flex-col lg:flex-row">
      {/* Desktop Left Game Sidebar */}
      <aside
        aria-label="Navigasi utama"
        className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30"
      >
        <div className="p-5 flex items-center gap-3 border-b border-slate-100">
          <button
            type="button"
            onClick={() => onNavigate(navItems[0].id)}
            className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 rounded-xl"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-600 text-white shadow-[0_4px_0_0_#3730A3]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Smart Kids
            </span>
          </button>
        </div>

        {/* Role-Scoped Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl font-display font-semibold text-[15px] transition-colors duration-100 whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_4px_0_0_#3730A3]'
                    : 'bg-transparent text-slate-600 hover:bg-blue-50/80 hover:text-blue-700'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {activeRole === 'student' && (
            <div className="pt-3 mt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-current={currentPage === 'settings' ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl font-display font-semibold text-sm transition-colors duration-100 whitespace-nowrap ${
                  currentPage === 'settings'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Pengaturan</span>
              </button>
            </div>
          )}
        </nav>

        {/* Active Session Role Summary & Secure Logout */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-3">
          {activeRole === 'parent' && linkedChildren.length > 0 && onSelectChild && (
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/80 p-3 space-y-1.5">
              <label
                htmlFor="sidebar-active-child"
                className="block text-[11px] font-bold text-emerald-800"
              >
                Pilih Anak ({linkedChildren.length})
              </label>
              <select
                id="sidebar-active-child"
                value={selectedChildId || linkedChildren[0].id}
                onChange={(e) => onSelectChild(e.target.value)}
                className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-300"
              >
                {linkedChildren.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name} (Kelas {child.grade})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="rounded-2xl bg-white border border-slate-200/80 p-3 space-y-1">
            <p className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Peran: {roleLabel}
            </p>
            <p className="text-[11px] text-slate-600 truncate">{userSubtitle}</p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50/80 hover:bg-rose-100 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Keluar (Logout)</span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 h-14 sm:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="font-display text-base sm:text-xl font-bold text-slate-900 truncate whitespace-nowrap">
              {pageTitle}
            </h1>
          </div>

          <nav
            aria-label="Pintasan cepat"
            className="hidden xl:flex items-center gap-5 text-sm font-semibold text-slate-600"
          >
            {activeRole === 'student' ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('learning-world')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Materi Belajar
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('edu-games')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Game Edukasi
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('quiz')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Latihan &amp; Evaluasi
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('study-schedule')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Jadwal Belajar
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('parent-dashboard')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Pantau Anak
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('question-bank')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Upload Soal
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('study-schedule')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Jadwal Belajar
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('learning-world')}
                  className="hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
                >
                  Materi Belajar
                </button>
              </>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {activeRole === 'student' && typeof studentStars === 'number' && (
              <span
                aria-label={`${studentStars} bintang terkumpul`}
                className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-amber-600 tabular-nums whitespace-nowrap"
              >
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
                {studentStars}
              </span>
            )}
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label={`Buka profil ${userName}`}
              className="flex items-center gap-2.5 rounded-2xl p-1 sm:pr-3 bg-slate-50 hover:bg-blue-50 border border-slate-200/80 transition-colors shrink-0"
            >
              <GameImage
                src={avatar.imageUrl}
                alt={activeRole === 'parent' ? `Avatar Orang Tua ${userName}` : `Avatar ${userName}`}
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl object-cover object-top"
              />
              <span className="hidden sm:flex flex-col text-left leading-tight">
                <span className="text-xs font-bold text-slate-900 whitespace-nowrap max-w-[130px] truncate">
                  {userName}
                </span>
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  {roleLabel} · {userSubtitle}
                </span>
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Smartphone Ergonomic Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 h-[60px] bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] px-1.5 grid grid-cols-5 items-center"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[46px] rounded-xl px-1 transition-colors ${
                active ? 'text-blue-600 bg-blue-50/70' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-1 w-7 rounded-full bg-blue-600"
                />
              )}
              <Icon className={`h-5 w-5 ${active ? 'scale-105' : ''}`} aria-hidden="true" />
              <span className="text-[10px] font-bold leading-tight mt-0.5 whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Smart Kids Academy"
        >
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 text-white">
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-display font-bold text-slate-900">Smart Kids Academy</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu navigasi"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <div className="space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl font-display font-semibold text-sm ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-700 hover:bg-blue-50'
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                {activeRole === 'student' && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('settings');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl font-display font-semibold text-sm ${
                      currentPage === 'settings'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Settings className="h-5 w-5" aria-hidden="true" />
                    <span>Pengaturan</span>
                  </button>
                )}
              </div>

              {activeRole === 'parent' && linkedChildren.length > 0 && onSelectChild && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 space-y-1.5">
                  <label
                    htmlFor="mobile-active-child"
                    className="block text-[11px] font-bold text-emerald-800"
                  >
                    Pilih Anak ({linkedChildren.length})
                  </label>
                  <select
                    id="mobile-active-child"
                    value={selectedChildId || linkedChildren[0].id}
                    onChange={(e) => {
                      onSelectChild(e.target.value);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-white text-xs font-bold text-slate-900"
                  >
                    {linkedChildren.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name} (Kelas {child.grade})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">Sesi Aktif: {roleLabel}</p>
                <p>{userSubtitle}</p>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-rose-50 text-rose-700 font-semibold text-sm hover:bg-rose-100"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Keluar (Logout)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
