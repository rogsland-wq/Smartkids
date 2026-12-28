import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  HeartHandshake,
  History,
  Link2,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { getAvatarById } from '../demo/assets';
import { INITIAL_SUBJECTS } from '../demo/demoData';
import {
  buildParentDashboardAnalytics,
  formatDurationFriendly,
  isTimestampWithinPeriod,
} from '../core/dashboardAnalytics';
import type {
  AppPage,
  AssessmentResultRecord,
  DashboardTimePeriod,
  LearningDiagnosisRecord,
  ParentChildSummary,
  RecentActivity,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';
import { MasteryRing } from '../components/ui/MasteryRing';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ParentProgressCharts } from '../components/dashboard/ParentProgressCharts';

interface ParentDashboardPageProps {
  childrenList: ParentChildSummary[];
  selectedChildId?: string;
  onSelectChild?: (childId: string) => void;
  childResults?: Record<string, AssessmentResultRecord[]>;
  childActivities?: Record<string, RecentActivity[]>;
  childDiagnoses?: Record<string, LearningDiagnosisRecord>;
  onUpdateDailyLimit: (childId: string, minutes: number) => void;
  onLinkChildByCode: (code: string) => Promise<{ ok: boolean; message: string }>;
  onNavigate: (page: AppPage) => void;
}

export function ParentDashboardPage({
  childrenList,
  selectedChildId: controlledSelectedChildId,
  onSelectChild,
  childResults = {},
  childActivities = {},
  childDiagnoses = {},
  onUpdateDailyLimit,
  onLinkChildByCode,
  onNavigate,
}: ParentDashboardPageProps) {
  const [internalSelectedChildId, setInternalSelectedChildId] = useState(
    childrenList[0]?.id ?? ''
  );
  const [newChildCode, setNewChildCode] = useState('');
  const [linkStatus, setLinkStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [linking, setLinking] = useState(false);
  const [historySubjectFilter, setHistorySubjectFilter] = useState<string>('all');
  const [historyPeriodFilter, setHistoryPeriodFilter] = useState<DashboardTimePeriod>('all');

  const selectedChildId =
    controlledSelectedChildId !== undefined ? controlledSelectedChildId : internalSelectedChildId;

  const selectChild = (childId: string) => {
    setHistorySubjectFilter('all');
    if (onSelectChild) {
      onSelectChild(childId);
    } else {
      setInternalSelectedChildId(childId);
    }
  };

  useEffect(() => {
    if (
      controlledSelectedChildId === undefined &&
      childrenList.length > 0 &&
      !childrenList.some((c) => c.id === internalSelectedChildId)
    ) {
      setInternalSelectedChildId(childrenList[0].id);
    }
  }, [childrenList, controlledSelectedChildId, internalSelectedChildId]);

  const activeChild = childrenList.find((c) => c.id === selectedChildId) ?? childrenList[0];

  const allChildrenAnalytics = useMemo(
    () =>
      childrenList.map((child) => ({
        child,
        analytics: buildParentDashboardAnalytics({
          child,
          results: childResults[child.id] ?? [],
          activities: childActivities[child.id] ?? [],
          diagnosis: childDiagnoses[child.id] ?? null,
          subjectsCatalog: INITIAL_SUBJECTS,
        }),
      })),
    [childrenList, childResults, childActivities, childDiagnoses]
  );

  const activeEntry =
    allChildrenAnalytics.find((entry) => entry.child.id === activeChild?.id) ??
    allChildrenAnalytics[0] ??
    null;
  const analytics = activeEntry?.analytics ?? null;

  const filteredHistory = useMemo(() => {
    if (!analytics) return [];
    return analytics.learningHistory.filter((item) => {
      if (historySubjectFilter !== 'all' && item.subjectId !== historySubjectFilter) return false;
      if (!isTimestampWithinPeriod(item.timestampMs, historyPeriodFilter)) return false;
      return true;
    });
  }, [analytics, historySubjectFilter, historyPeriodFilter]);

  const handleLinkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newChildCode.trim()) {
      setLinkStatus({ ok: false, message: 'Masukkan kode penghubung anak terlebih dahulu.' });
      return;
    }
    setLinking(true);
    try {
      const res = await onLinkChildByCode(newChildCode.trim());
      setLinkStatus(res);
      if (res.ok) {
        setNewChildCode('');
      }
    } finally {
      setLinking(false);
    }
  };

  if (!activeChild || !analytics) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-pop-in">
        <GameCard tint="green" padding="lg" className="space-y-5 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Link2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Belum Ada Akun Anak yang Terhubung
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              Demi menjaga privasi belajar, orang tua hanya dapat melihat perkembangan anak yang sudah dihubungkan menggunakan <strong>Kode Penghubung Anak</strong> dari halaman Profil akun siswa.
            </p>
          </div>
          <form onSubmit={handleLinkSubmit} className="flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto">
            <input
              type="text"
              value={newChildCode}
              onChange={(e) => setNewChildCode(e.target.value.toUpperCase())}
              placeholder="Contoh: SKA-RAKA-412"
              aria-label="Kode penghubung anak"
              className="flex-1 min-h-[44px] px-4 py-2 rounded-2xl border border-slate-200 bg-white font-mono text-sm uppercase text-slate-900"
            />
            <GameButton type="submit" variant="success" size="md" disabled={linking}>
              {linking ? 'Menghubungkan...' : 'Hubungkan Anak'}
            </GameButton>
          </form>
          {linkStatus && (
            <p
              role={linkStatus.ok ? 'status' : 'alert'}
              className={`text-xs font-semibold ${linkStatus.ok ? 'text-emerald-700' : 'text-rose-600'}`}
            >
              {linkStatus.message}
            </p>
          )}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <GameButton variant="purple" size="sm" onClick={() => onNavigate('question-bank')}>
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              Upload Soal Mandiri
            </GameButton>
            <GameButton variant="secondary" size="sm" onClick={() => onNavigate('study-schedule')}>
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Jadwal Belajar
            </GameButton>
          </div>
        </GameCard>
      </div>
    );
  }

  const avatar = getAvatarById(activeChild.avatarId);

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Header & Child Switcher (Hanya Anak Terhubung) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            Dashboard Orang Tua · {childrenList.length} Anak Terhubung
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Laporan Perkembangan Belajar Ananda
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm">
          {childrenList.map((child) => {
            const active = child.id === activeChild.id;
            return (
              <button
                key={child.id}
                type="button"
                onClick={() => selectChild(child.id)}
                aria-pressed={active}
                className={`min-h-[40px] px-4 py-2 rounded-xl font-display font-bold text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
                }`}
              >
                {child.name} (Kls {child.grade})
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl font-display font-bold text-xs text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah Anak
          </button>
        </div>
      </div>

      {/* Ringkasan Perbandingan Semua Anak (muncul otomatis jika > 1 anak terhubung) */}
      {allChildrenAnalytics.length > 1 && (
        <section aria-label="Ringkasan semua anak terhubung" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              Ringkasan Progres Semua Anak ({allChildrenAnalytics.length})
            </h3>
            <span className="text-xs font-medium text-slate-500">
              Pilih kartu anak untuk melihat detail lengkap
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {allChildrenAnalytics.map(({ child, analytics: childStats }) => {
              const isSelected = child.id === activeChild.id;
              const childAvatar = getAvatarById(child.avatarId);
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => selectChild(child.id)}
                  aria-pressed={isSelected}
                  className={`text-left rounded-3xl p-4 border-2 transition-all bg-white shadow-sm space-y-3.5 ${
                    isSelected
                      ? 'border-emerald-500 ring-4 ring-emerald-100'
                      : 'border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-12 rounded-2xl overflow-hidden border-2 border-white shadow shrink-0 bg-slate-100">
                        <GameImage
                          src={childAvatar.imageUrl}
                          alt={`Avatar ${child.name}`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-base text-slate-900 truncate">
                          {child.name}
                        </p>
                        <p className="text-xs font-medium text-slate-500 truncate">
                          {child.className}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isSelected ? 'Aktif' : 'Lihat'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-slate-50 py-2 px-1.5 border border-slate-100">
                      <p className="text-[10px] font-semibold text-slate-500">Rata-Rata</p>
                      <p className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                        {childStats.overallAverageScore !== null ? childStats.overallAverageScore : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 py-2 px-1.5 border border-emerald-100">
                      <p className="text-[10px] font-semibold text-emerald-700">Dikuasai</p>
                      <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
                        {childStats.masteredTopics.length} topik
                      </p>
                    </div>
                    <div className="rounded-xl bg-blue-50/70 py-2 px-1.5 border border-blue-100">
                      <p className="text-[10px] font-semibold text-blue-700">Minggu Ini</p>
                      <p className="font-mono text-xs font-bold text-blue-700 tabular-nums mt-0.5">
                        {formatDurationFriendly(childStats.totalStudyMinutesWeek)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 1. PROFIL ANAK, AKSES CEPAT & 4 KPI UTAMA (Sejajar & Profesional) */}
      <GameCard tint="green" padding="lg" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0">
            <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-3xl overflow-hidden border-4 border-white shadow-md shrink-0 bg-white">
              <GameImage
                src={avatar.imageUrl}
                alt={`Foto profil ${activeChild.name}`}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-bold text-emerald-800">
                {activeChild.className}
                {activeChild.linkCode ? (
                  <>
                    {' '}
                    · Kode Penghubung: <span className="font-mono">{activeChild.linkCode}</span>
                  </>
                ) : null}
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                {activeChild.name}
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed max-w-2xl">
                {analytics.friendlySummary}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <GameButton variant="primary" size="sm" onClick={() => onNavigate('question-bank')}>
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              Upload Soal
            </GameButton>
            <GameButton variant="purple" size="sm" onClick={() => onNavigate('study-schedule')}>
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Jadwal Belajar
            </GameButton>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2 border-t border-emerald-200/70">
          <div className="rounded-2xl bg-white p-4 border border-emerald-200/70 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Rata-Rata Nilai</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums mt-1">
              {analytics.overallAverageScore !== null ? analytics.overallAverageScore : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {analytics.totalCompletedAssessments} kuis &amp; ujian selesai
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-emerald-200/70 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Materi Dikuasai</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums mt-1">
              {analytics.masteredTopics.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {analytics.unmasteredTopics.length} topik perlu latihan
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-emerald-200/70 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Durasi Minggu Ini</p>
            <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums mt-1">
              {formatDurationFriendly(analytics.totalStudyMinutesWeek)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Batas {activeChild.dailyLimitMinutes} mnt/hari
            </p>
          </div>
          <div className="rounded-2xl bg-white p-4 border border-emerald-200/70 shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Kebiasaan Belajar</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-amber-600 tabular-nums mt-1">
              {activeChild.streakDays} hari
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Belajar beruntun</p>
          </div>
        </div>
      </GameCard>

      {/* 2. GRAFIK PERKEMBANGAN & DURASI BELAJAR */}
      <ParentProgressCharts
        childName={activeChild.name}
        progressTrend={analytics.progressTrend}
        weeklyStudyDays={analytics.weeklyStudyDays}
        dailyLimitMinutes={activeChild.dailyLimitMinutes}
        totalStudyMinutesWeek={analytics.totalStudyMinutesWeek}
        averageDailyMinutes={analytics.averageDailyMinutes}
      />

      {/* 3. NILAI SELURUH MATA PELAJARAN (8 MAPEL SD) */}
      <GameCard tint="white" padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-blue-600" aria-hidden="true" />
              Nilai Seluruh Mata Pelajaran
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Rangkuman nilai asli {activeChild.name} di 8 mata pelajaran SD
            </p>
          </div>
          <GameButton variant="secondary" size="sm" onClick={() => onNavigate('learning-world')}>
            Lihat Daftar Pelajaran
          </GameButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {analytics.subjectOverview.map((item) => (
            <div
              key={item.subjectId}
              className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="font-display font-bold text-sm text-slate-900 leading-snug">
                    {item.name}
                  </h4>
                  <p
                    className={`text-xs font-semibold mt-0.5 ${
                      item.statusTone === 'emerald'
                        ? 'text-emerald-700'
                        : item.statusTone === 'blue'
                          ? 'text-blue-700'
                          : item.statusTone === 'amber'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                    }`}
                  >
                    {item.statusLabel}
                  </p>
                </div>
                <MasteryRing percent={item.masteryPercent} size={46} strokeWidth={5} theme={item.theme} />
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-500">
                    {item.attemptsCount > 0 ? `${item.attemptsCount} kali latihan/ujian` : 'Belum dikerjakan'}
                  </span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {item.score !== null ? item.score : '—'}
                  </span>
                </div>
                <ProgressBar value={item.masteryPercent} theme={item.theme} height="sm" />
              </div>
            </div>
          ))}
        </div>
      </GameCard>

      {/* 4. MATERI YANG SUDAH DIKUASAI VS BELUM DIKUASAI */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <GameCard tint="green" padding="lg" className="h-full flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Materi yang Sudah Dikuasai
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Topik pelajaran yang sudah dipahami dengan baik oleh {activeChild.name}
              </p>
            </div>
            <span className="font-mono text-sm font-bold text-emerald-800 tabular-nums">
              {analytics.masteredTopics.length} topik
            </span>
          </div>

          {analytics.masteredTopics.length === 0 ? (
            <div className="rounded-2xl bg-white/80 border border-emerald-200/70 p-5 text-center text-xs text-slate-600">
              Belum ada topik yang tercatat selesai dikuasai. Daftar akan terisi otomatis setelah ananda menyelesaikan kuis atau evaluasi.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {analytics.masteredTopics.slice(0, 8).map((topic) => (
                <li
                  key={topic.id}
                  className="rounded-2xl bg-white border border-emerald-200/70 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-emerald-700">
                      {topic.subjectName} · {topic.chapterTitle}
                    </p>
                    <p className="font-display text-sm font-bold text-slate-900 mt-0.5">
                      {topic.topicTitle}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{topic.note}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                    {topic.score}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </GameCard>

        <GameCard tint="yellow" padding="lg" className="h-full flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600" aria-hidden="true" />
                Materi yang Belum Dikuasai
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Topik yang masih perlu diulang santai bersama di rumah
              </p>
            </div>
            <span className="font-mono text-sm font-bold text-amber-800 tabular-nums">
              {analytics.unmasteredTopics.length} topik
            </span>
          </div>

          {analytics.unmasteredTopics.length === 0 ? (
            <div className="rounded-2xl bg-white/80 border border-amber-200/70 p-5 text-center text-xs text-slate-600">
              {analytics.masteredTopics.length > 0
                ? `Hebat! Semua topik yang sudah diujikan berhasil dipahami dengan baik oleh ${activeChild.name}.`
                : 'Belum ada materi yang perlu diulang saat ini.'}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {analytics.unmasteredTopics.slice(0, 8).map((topic) => (
                <li
                  key={topic.id}
                  className="rounded-2xl bg-white border border-amber-200/70 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-amber-800">
                      {topic.subjectName} · {topic.chapterTitle}
                    </p>
                    <p className="font-display text-sm font-bold text-slate-900 mt-0.5">
                      {topic.topicTitle}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{topic.note}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-amber-700 tabular-nums shrink-0">
                    {topic.score}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </GameCard>
      </div>

      {/* 5. RIWAYAT BELAJAR + AKTIVITAS TERBARU (Seimbang & Sejajar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Riwayat Belajar */}
        <GameCard tint="white" padding="lg" className="lg:col-span-7 h-full flex flex-col space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <History className="h-5 w-5 text-blue-600" aria-hidden="true" />
                Riwayat Belajar
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Catatan latihan, kuis, evaluasi, dan bacaan materi ananda
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Saring riwayat menurut mata pelajaran"
                value={historySubjectFilter}
                onChange={(e) => setHistorySubjectFilter(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">Semua Pelajaran</option>
                {INITIAL_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Saring riwayat menurut periode waktu"
                value={historyPeriodFilter}
                onChange={(e) => setHistoryPeriodFilter(e.target.value as DashboardTimePeriod)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">Semua Waktu</option>
                <option value="7d">7 Hari Terakhir</option>
                <option value="30d">30 Hari Terakhir</option>
                <option value="90d">90 Hari Terakhir</option>
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-600">
              Belum ada riwayat belajar yang cocok dengan pilihan ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredHistory.slice(0, 15).map((item) => (
                <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-500">
                      {item.dateLabel} · {item.subjectName} · {item.kindLabel}
                    </p>
                    <p className="font-display text-sm font-bold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-600">{item.note}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono text-sm font-bold tabular-nums ${
                        item.score !== null
                          ? item.score >= 75
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                          : 'text-blue-700'
                      }`}
                    >
                      {item.scoreText}
                    </p>
                    <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1 mt-0.5">
                      <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      {item.durationMinutes} mnt
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GameCard>

        {/* Aktivitas Terbaru */}
        <GameCard tint="white" padding="lg" className="lg:col-span-5 h-full flex flex-col space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" aria-hidden="true" />
              Aktivitas Terbaru
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Jejak belajar terakhir dari akun {activeChild.name}
            </p>
          </div>
          {analytics.recentActivities.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-600">
              Belum ada aktivitas terbaru yang tercatat dari akun {activeChild.name}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {analytics.recentActivities.slice(0, 6).map((act) => (
                <div key={act.id} className="py-3 first:pt-1 last:pb-1 space-y-0.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    {act.timeAgo} · {act.subjectName}
                  </p>
                  <p className="font-display text-sm font-bold text-slate-900">{act.title}</p>
                  <p className="text-xs text-slate-600">
                    Hasil: <strong className="text-slate-800">{act.scoreLabel}</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </GameCard>
      </div>

      {/* 6. SARAN PENDAMPINGAN DI RUMAH (Full Width Balanced Grid) */}
      <GameCard tint="purple" padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
              <HeartHandshake className="h-5 w-5 text-purple-600" aria-hidden="true" />
              Saran Pendampingan di Rumah
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Langkah praktis untuk mendampingi {activeChild.name} tetap semangat belajar setiap hari
            </p>
          </div>
          <GameButton variant="secondary" size="sm" onClick={() => onNavigate('study-schedule')}>
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            Atur Batas Waktu &amp; Jadwal
          </GameButton>
        </div>
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-sm text-slate-700 leading-relaxed">
          {analytics.homeGuidanceTips.map((tip, idx) => (
            <li
              key={idx}
              className="rounded-2xl bg-white/90 border border-purple-200/70 p-4 flex items-start gap-2.5"
            >
              <TrendingUp className="h-4 w-4 text-purple-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </GameCard>
    </div>
  );
}
