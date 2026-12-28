import { useState, type FormEvent } from 'react';
import { BookOpen, CheckCircle2, ClipboardCheck, GraduationCap, Info, KeyRound, Layers, PlusCircle, ShieldCheck, Users } from 'lucide-react';
import { DEMO_INVITATION_CODES, DEMO_STAGE_INFO } from '../demo/demoData';
import type { AdminGradeCurriculum, AppPage, InvitationCodeInfo } from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { ProgressBar } from '../components/ui/ProgressBar';

interface AdminDashboardPageProps {
  curriculum: AdminGradeCurriculum[];
  invitationCodes?: InvitationCodeInfo[];
  onToggleGradePublished: (grade: number) => void;
  onSeedSchoolDefaults?: () => Promise<{ ok: boolean; message: string }>;
  onCreateInvitationCode?: (input: {
    code: string;
    role: 'teacher' | 'admin';
    label: string;
    assignedClasses: string[];
  }) => Promise<{ ok: boolean; message: string }>;
  onNavigate: (page: AppPage) => void;
}

export function AdminDashboardPage({
  curriculum,
  invitationCodes = DEMO_INVITATION_CODES,
  onToggleGradePublished,
  onSeedSchoolDefaults,
  onCreateInvitationCode,
  onNavigate,
}: AdminDashboardPageProps) {
  const [seedMessage, setSeedMessage] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newCodeRole, setNewCodeRole] = useState<'teacher' | 'admin'>('teacher');
  const [newCodeLabel, setNewCodeLabel] = useState('');
  const [newCodeClasses, setNewCodeClasses] = useState('5A');
  const [codeFeedback, setCodeFeedback] = useState('');
  const [savingCode, setSavingCode] = useState(false);

  const totalStudents = curriculum.reduce((sum, g) => sum + g.activeStudents, 0);
  const totalModules = curriculum.reduce((sum, g) => sum + g.modulesCount, 0);
  const publishedCount = curriculum.filter((g) => g.published).length;

  const handleSeed = async () => {
    if (!onSeedSchoolDefaults) return;
    setSeeding(true);
    setSeedMessage('');
    try {
      const res = await onSeedSchoolDefaults();
      setSeedMessage(res.message);
    } finally {
      setSeeding(false);
    }
  };

  const handleAddInviteCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!onCreateInvitationCode) return;
    setSavingCode(true);
    setCodeFeedback('');
    try {
      const classes = newCodeClasses
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
      const res = await onCreateInvitationCode({
        code: newCode,
        role: newCodeRole,
        label: newCodeLabel,
        assignedClasses: classes,
      });
      setCodeFeedback(res.message);
      if (res.ok) {
        setNewCode('');
        setNewCodeLabel('');
      }
    } finally {
      setSavingCode(false);
    }
  };

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-indigo-700">
            Administrasi Sekolah · {DEMO_STAGE_INFO.schoolName}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Panel Admin Kurikulum & Manajemen Pengguna
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <GameButton variant="purple" size="sm" onClick={() => onNavigate('material-management')}>
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Kelola Materi
          </GameButton>
          <GameButton variant="warning" size="sm" onClick={() => onNavigate('question-bank')}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Bank Soal & Ujian
          </GameButton>
          {onSeedSchoolDefaults && (
            <GameButton variant="success" size="sm" disabled={seeding} onClick={handleSeed}>
              {seeding ? 'Menyimpan...' : 'Sinkronkan Kode & Kurikulum ke Firestore'}
            </GameButton>
          )}
          <GameButton variant="secondary" size="sm" onClick={() => onNavigate('teacher-dashboard')}>
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            Lihat Semua Kelas
          </GameButton>
          <GameButton variant="primary" size="sm" onClick={() => onNavigate('learning-world')}>
            Pratinjau Kurikulum
          </GameButton>
        </div>
      </div>

      {seedMessage && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900"
        >
          {seedMessage}
        </div>
      )}

      {/* Sync Notice Banner */}
      <GameCard tint="sky" padding="md" className="flex items-center gap-3.5">
        <Info className="h-5 w-5 text-blue-700 shrink-0" aria-hidden="true" />
        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          {DEMO_STAGE_INFO.dataSourceNotice}
        </p>
      </GameCard>

      {/* School-Wide Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GameCard tint="blue" padding="md">
          <p className="text-xs font-semibold text-blue-700 flex items-center gap-1.5">
            <Users className="h-4 w-4" aria-hidden="true" />
            Total Siswa SD (1–6)
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {totalStudents}
          </p>
          <p className="text-xs text-slate-600 mt-1">12 rombongan belajar</p>
        </GameCard>

        <GameCard tint="purple" padding="md">
          <p className="text-xs font-semibold text-purple-700 flex items-center gap-1.5">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            Guru & Wali Kelas
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">18</p>
          <p className="text-xs text-slate-600 mt-1">Akses dibatasi per kelas</p>
        </GameCard>

        <GameCard tint="green" padding="md">
          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Modul Interaktif
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {totalModules}
          </p>
          <p className="text-xs text-slate-600 mt-1">Materi 3D & bank kuis SD</p>
        </GameCard>

        <GameCard tint="yellow" padding="md">
          <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
            <Layers className="h-4 w-4" aria-hidden="true" />
            Jenjang Tayang
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {publishedCount}/6
          </p>
          <p className="text-xs text-slate-600 mt-1">Kelas SD siap diakses</p>
        </GameCard>
      </section>

      {/* Invitation Codes & RBAC Access Policy (Stage 2 User Management) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <GameCard tint="white" padding="lg" className="lg:col-span-7 space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              Kode Sekolah & Undangan Administrator
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Digunakan oleh Guru dan Admin saat mendaftar akun baru agar hak akses kelas otomatis terverifikasi.
            </p>
          </div>

          <div className="space-y-3">
            {invitationCodes.map((inv) => (
              <div
                key={inv.code}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="font-mono text-sm font-bold text-indigo-700">{inv.code}</p>
                  <p className="text-sm font-semibold text-slate-900">{inv.label}</p>
                  <p className="text-xs text-slate-600">
                    Cakupan Kelas: {inv.assignedClasses.join(', ')}
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-700 uppercase">
                  {inv.role === 'admin' ? 'ADMIN' : 'TEACHER'}
                </span>
              </div>
            ))}
          </div>

          {onCreateInvitationCode && (
            <form
              onSubmit={handleAddInviteCode}
              className="pt-3 border-t border-slate-100 space-y-3"
            >
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <PlusCircle className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                Buat Kode Undangan Baru (Tersimpan Permanen di Firestore)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  aria-label="Kode undangan sekolah baru"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="Kode, misal: GURU-SDN-5A"
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-900"
                />
                <input
                  type="text"
                  aria-label="Keterangan kode undangan"
                  value={newCodeLabel}
                  onChange={(e) => setNewCodeLabel(e.target.value)}
                  placeholder="Keterangan, misal: Wali Kelas 5A"
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                />
                <input
                  type="text"
                  aria-label="Daftar kelas yang ditugaskan"
                  value={newCodeClasses}
                  onChange={(e) => setNewCodeClasses(e.target.value.toUpperCase())}
                  placeholder="Kelas (pisah koma), misal: 5A, 5B"
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-900"
                />
                <select
                  aria-label="Peran target kode undangan"
                  value={newCodeRole}
                  onChange={(e) => setNewCodeRole(e.target.value as 'teacher' | 'admin')}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                >
                  <option value="teacher">Peran: Guru (TEACHER)</option>
                  <option value="admin">Peran: Admin (ADMIN)</option>
                </select>
              </div>
              {codeFeedback && (
                <p role="status" className="text-xs font-semibold text-indigo-700">
                  {codeFeedback}
                </p>
              )}
              <GameButton type="submit" variant="primary" size="sm" disabled={savingCode}>
                {savingCode ? 'Menyimpan...' : 'Simpan Kode ke Cloud'}
              </GameButton>
            </form>
          )}
        </GameCard>

        <GameCard tint="purple" padding="lg" className="lg:col-span-5 space-y-4">
          <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-purple-600" aria-hidden="true" />
            Kebijakan Proteksi Peran (RBAC)
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>STUDENT</strong>: Akses penuh Dunia Belajar, Materi, & Kuis; diblokir dari Dashboard Guru, Orang Tua, dan Admin.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>PARENT</strong>: Hanya dapat memantau anak yang terhubung lewat kode penghubung siswa.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>TEACHER</strong>: Hanya dapat mengelola siswa dan misi pada kelas yang menjadi tanggung jawabnya.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>ADMIN</strong>: Pengelolaan penuh kurikulum kelas 1–6, kelas guru, dan kode undangan sekolah.
              </span>
            </li>
          </ul>
        </GameCard>
      </section>

      {/* Curriculum Grade 1-6 Management Grid */}
      <section aria-labelledby="kurikulum-admin-heading" className="space-y-4">
        <div>
          <h3 id="kurikulum-admin-heading" className="font-display text-xl font-bold text-slate-900">
            Pengelolaan Modul Kurikulum Kelas 1–6 SD
          </h3>
          <p className="text-sm text-slate-600">
            Atur status tayang setiap jenjang kelas SD Nusantara Ceria.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {curriculum.map((item) => (
            <GameCard key={item.grade} tint="white" padding="md" className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-indigo-600">
                    {item.subjectsCount} Mata Pelajaran · {item.modulesCount} Modul
                  </p>
                  <h4 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                    Kurikulum Kelas {item.grade} SD
                  </h4>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                    item.published ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {item.published ? 'Aktif' : 'Draf'}
                </span>
              </div>

              <div className="text-xs text-slate-600 flex items-center justify-between">
                <span>
                  Siswa terdaftar: <strong className="font-mono text-slate-900">{item.activeStudents}</strong>
                </span>
                <span>
                  Rata-rata penguasaan: <strong className="font-mono text-slate-900">{item.avgMastery}%</strong>
                </span>
              </div>

              <ProgressBar
                value={item.avgMastery}
                theme={item.published ? 'green' : 'yellow'}
                height="sm"
              />

              <GameButton
                variant={item.published ? 'secondary' : 'success'}
                size="sm"
                fullWidth
                onClick={() => onToggleGradePublished(item.grade)}
              >
                {item.published ? 'Ubah ke Mode Draf' : 'Aktifkan Kurikulum'}
              </GameButton>
            </GameCard>
          ))}
        </div>
      </section>
    </div>
  );
}
