import { useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Copy, Link2, Save, Star, Users } from 'lucide-react';
import { AVATAR_OPTIONS, getAvatarById, getAvatarForRole } from '../demo/assets';
import type { AvatarId, ParentChildSummary, StudentProfileData, UserAccountInfo } from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';

interface ProfilePageProps {
  account: UserAccountInfo;
  student: StudentProfileData;
  linkedChildren?: ParentChildSummary[];
  selectedChildId?: string;
  onSelectChild?: (childId: string) => void;
  onOpenChildDashboard?: (childId: string) => void;
  onLinkChildByCode?: (code: string) => Promise<{ ok: boolean; message: string }>;
  onUpdateProfile: (updates: { name: string; motto: string; avatarId: AvatarId; grade?: number }) => void;
}

const ROLE_TEXT: Record<UserAccountInfo['role'], string> = {
  student: 'Anak (Siswa SD)',
  parent: 'Orang Tua',
  teacher: 'Orang Tua',
  admin: 'Orang Tua',
};

export function ProfilePage({
  account,
  student,
  linkedChildren = [],
  selectedChildId = '',
  onSelectChild,
  onOpenChildDashboard,
  onLinkChildByCode,
  onUpdateProfile,
}: ProfilePageProps) {
  const [name, setName] = useState(account.name);
  const [motto, setMotto] = useState(account.motto);
  const [avatarId, setAvatarId] = useState<AvatarId>(account.avatarId);
  const [grade, setGrade] = useState<number>(account.grade ?? student.grade);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [childCode, setChildCode] = useState('');
  const [linkingChild, setLinkingChild] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const currentAvatar = getAvatarForRole(account.role, avatarId);
  const isParentProfile = account.role !== 'student';
  const studentLinkCode = account.linkCode ?? student.linkCode;

  const handleLinkChild = async (e: FormEvent) => {
    e.preventDefault();
    if (!onLinkChildByCode) return;
    if (!childCode.trim()) {
      setLinkFeedback({ ok: false, message: 'Masukkan kode penghubung anak terlebih dahulu.' });
      return;
    }
    setLinkingChild(true);
    try {
      const res = await onLinkChildByCode(childCode.trim());
      setLinkFeedback(res);
      if (res.ok) setChildCode('');
    } finally {
      setLinkingChild(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(studentLinkCode);
    } catch {
      // Abaikan jika clipboard API dibatasi browser
    }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onUpdateProfile({
      name: name.trim(),
      motto: motto.trim() || account.motto,
      avatarId,
      grade: account.role === 'student' ? grade : undefined,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-pop-in">
      {/* Profile Hero Header */}
      <GameCard tint="purple" padding="lg">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="h-28 w-28 rounded-3xl overflow-hidden border-4 border-white shadow-xl shrink-0">
            <GameImage
              src={currentAvatar.imageUrl}
              alt={isParentProfile ? `Avatar Orang Tua ${name}` : `Avatar ${name}`}
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="text-center sm:text-left space-y-2 flex-1">
            <p className="text-xs font-bold text-purple-700">
              {ROLE_TEXT[account.role]} · {account.school}
              {account.role === 'student' ? ` · Kelas ${grade} SD` : ''}
            </p>
            <h2 className="font-display text-3xl font-bold text-slate-900">{name}</h2>
            <p className="text-sm text-slate-600">{motto}</p>

            {account.role === 'student' && (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-5 pt-1 text-sm font-bold text-slate-800">
                <span className="inline-flex items-center gap-1.5 font-mono text-amber-600 tabular-nums">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
                  {student.totalStars} Bintang
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-blue-700 tabular-nums">
                  <Award className="h-4 w-4" aria-hidden="true" />
                  {student.badges.filter((b) => b.unlocked).length} Lencana
                </span>
                <span className="font-mono text-purple-700 tabular-nums">{student.totalXp} XP</span>
              </div>
            )}
          </div>
        </div>
      </GameCard>

      {/* Student Parent-Linking Code Card */}
      {account.role === 'student' && (
        <GameCard tint="sky" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Link2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Kode Penghubung Orang Tua
            </p>
            <p className="text-xs text-slate-600">
              Bagikan kode ini kepada Orang Tua saat mendaftar agar dapat memantau perkembangan belajarmu.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="px-4 py-2 rounded-xl bg-white border border-blue-200 font-mono text-sm font-bold text-blue-800">
              {studentLinkCode}
            </span>
            <GameButton variant="secondary" size="sm" onClick={handleCopyCode}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              {copiedCode ? 'Tersalin!' : 'Salin'}
            </GameButton>
          </div>
        </GameCard>
      )}

      {/* Parent Multi-Child Management Card */}
      {isParentProfile && (
        <GameCard tint="green" padding="lg" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Profil Anak Terhubung ({linkedChildren.length})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Tambahkan beberapa anak dengan kode penghubung masing-masing untuk memantau semua progres belajarnya.
              </p>
            </div>
          </div>

          {linkedChildren.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {linkedChildren.map((child) => {
                const isSelected = child.id === selectedChildId;
                const childAvatar = getAvatarById(child.avatarId);
                return (
                  <div
                    key={child.id}
                    className={`rounded-2xl bg-white p-3.5 border-2 flex items-center justify-between gap-3 ${
                      isSelected ? 'border-emerald-500' : 'border-emerald-200/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GameImage
                        src={childAvatar.imageUrl}
                        alt={`Avatar ${child.name}`}
                        className="h-12 w-12 rounded-2xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-slate-900 truncate">
                          {child.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {child.className}
                        </p>
                      </div>
                    </div>
                    <GameButton
                      type="button"
                      variant={isSelected ? 'success' : 'secondary'}
                      size="sm"
                      onClick={() => {
                        onSelectChild?.(child.id);
                        onOpenChildDashboard?.(child.id);
                      }}
                    >
                      Lihat Progres
                    </GameButton>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-white/80 border border-emerald-200/70 p-4 text-xs text-slate-600">
              Belum ada anak yang terhubung. Masukkan kode penghubung dari halaman Profil akun siswa di bawah ini.
            </div>
          )}

          {onLinkChildByCode && (
            <div className="pt-2 border-t border-emerald-200/70 space-y-2">
              <form onSubmit={handleLinkChild} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={childCode}
                  onChange={(e) => setChildCode(e.target.value.toUpperCase())}
                  placeholder="Masukkan kode anak (contoh: SKA-RAKA-412)"
                  aria-label="Kode penghubung anak"
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200 bg-white font-mono text-xs uppercase text-slate-900"
                />
                <GameButton type="submit" variant="primary" size="sm" disabled={linkingChild}>
                  {linkingChild ? 'Menghubungkan...' : 'Hubungkan Anak'}
                </GameButton>
              </form>
              {linkFeedback && (
                <p
                  role={linkFeedback.ok ? 'status' : 'alert'}
                  className={`text-xs font-semibold ${
                    linkFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {linkFeedback.message}
                </p>
              )}
            </div>
          )}
        </GameCard>
      )}

      {/* Edit Form */}
      <GameCard tint="white" padding="lg">
        <form onSubmit={handleSave} className="space-y-6">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900">
              {account.role === 'student'
                ? 'Personalisasi Karakter & Info Profil'
                : 'Informasi Akun Pengguna'}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Perubahan profil akan diperbarui pada akun sesi aktifmu.
            </p>
          </div>

          {/* 3D Avatar Picker (Hanya untuk Siswa) */}
          {account.role === 'student' && (
            <div className="space-y-2.5">
              <span className="block text-sm font-semibold text-slate-800">Pilih Avatar Karakter 3D</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {AVATAR_OPTIONS.map((opt) => {
                  const selected = avatarId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvatarId(opt.id)}
                      aria-pressed={selected}
                      className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 transition-colors ${
                        selected
                          ? 'border-blue-500 bg-blue-50/70'
                          : 'border-slate-200 bg-white hover:border-blue-300'
                      }`}
                    >
                      <GameImage
                        src={opt.imageUrl}
                        alt={opt.name}
                        className="h-14 w-14 rounded-2xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display font-bold text-sm text-slate-900 truncate">
                            {opt.name}
                          </span>
                          {selected && <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />}
                        </div>
                        <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{opt.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Nama Lengkap
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 text-slate-900 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-200"
              />
            </div>

            <div>
              <label htmlFor="prof-email" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Email Terdaftar
              </label>
              <input
                id="prof-email"
                type="text"
                value={account.email}
                readOnly
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-100 text-slate-500"
              />
            </div>

            {account.role === 'student' && (
              <>
                <div>
                  <label htmlFor="prof-username" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Username Siswa
                  </label>
                  <input
                    id="prof-username"
                    type="text"
                    value={account.username ?? student.username}
                    readOnly
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-100 text-slate-500 font-mono text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="prof-grade" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Jenjang Kelas SD
                  </label>
                  <select
                    id="prof-grade"
                    value={grade}
                    onChange={(e) => setGrade(Number(e.target.value))}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 text-slate-900"
                  >
                    {[1, 2, 3, 4, 5, 6].map((g) => (
                      <option key={g} value={g}>
                        Kelas {g} SD
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          <div>
            <label htmlFor="prof-motto" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Cita-Cita / Motto
            </label>
            <textarea
              id="prof-motto"
              rows={2}
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/70 text-slate-900 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-200"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {savedNotice ? (
              <p role="status" className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Profil berhasil diperbarui!
              </p>
            ) : (
              <span className="text-xs text-slate-500">Perubahan profil disinkronkan dengan sesi aktif.</span>
            )}
            <GameButton type="submit" variant="primary" size="md">
              <Save className="h-4 w-4" aria-hidden="true" />
              Simpan Perubahan
            </GameButton>
          </div>
        </form>
      </GameCard>
    </div>
  );
}
