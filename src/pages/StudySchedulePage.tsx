import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Edit3,
  Gamepad2,
  Plus,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeStudyScheduleStats,
  createStarterStudySchedules,
  getLocalDateKey,
  getStudyDayLabel,
  getTodayStudyDay,
  isScheduleCompletedOnDate,
  sortStudySchedules,
  STUDY_ACTIVITY_META,
  STUDY_DAYS,
  validateStudyScheduleInput,
} from '../core/studyScheduleEngine';
import type {
  AppPage,
  ParentChildSummary,
  StudyDayOfWeek,
  StudyScheduleActivityType,
  StudyScheduleInput,
  StudyScheduleItem,
  SubjectData,
  UserRole,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { ProgressBar } from '../components/ui/ProgressBar';

interface StudySchedulePageProps {
  role: UserRole;
  actorUid: string;
  studentId: string;
  studentName: string;
  linkedChildren: ParentChildSummary[];
  selectedChildId?: string;
  onSelectChild?: (childId: string) => void;
  subjects: SubjectData[];
  schedules: StudyScheduleItem[];
  onSaveSchedule: (
    input: StudyScheduleInput,
    scheduleId?: string
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteSchedule: (scheduleId: string) => Promise<{ ok: boolean; message: string }>;
  onToggleCompleteToday: (
    item: StudyScheduleItem,
    dateKey: string
  ) => Promise<{ ok: boolean; message: string }>;
  onUpdateDailyLimit?: (childId: string, minutes: number) => void;
  onLaunchActivity: (page: AppPage, subjectId: string) => void;
}

export function StudySchedulePage({
  role,
  actorUid,
  studentId,
  studentName,
  linkedChildren,
  selectedChildId: controlledSelectedChildId,
  onSelectChild,
  subjects,
  schedules,
  onSaveSchedule,
  onDeleteSchedule,
  onToggleCompleteToday,
  onUpdateDailyLimit,
  onLaunchActivity,
}: StudySchedulePageProps) {
  const isParent = role !== 'student';
  const todayDay = getTodayStudyDay();
  const todayDateKey = getLocalDateKey();

  const [internalSelectedChildId, setInternalSelectedChildId] = useState<string>(
    isParent ? linkedChildren[0]?.id ?? '' : studentId
  );
  const effectiveSelectedChildId =
    controlledSelectedChildId !== undefined ? controlledSelectedChildId : internalSelectedChildId;
  const activeChildId = isParent
    ? linkedChildren.some((c) => c.id === effectiveSelectedChildId)
      ? effectiveSelectedChildId
      : linkedChildren[0]?.id ?? ''
    : studentId;

  const setSelectedChildId = (nextId: string) => {
    if (onSelectChild) {
      onSelectChild(nextId);
    } else {
      setInternalSelectedChildId(nextId);
    }
  };

  const activeChild = isParent
    ? linkedChildren.find((c) => c.id === activeChildId) ?? linkedChildren[0] ?? null
    : null;
  const activeChildName = isParent
    ? activeChild?.name ?? 'Anak'
    : studentName;

  const [filterDay, setFilterDay] = useState<'all' | StudyDayOfWeek>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dayOfWeek, setDayOfWeek] = useState<StudyDayOfWeek>(todayDay);
  const [startTime, setStartTime] = useState('16:00');
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? 'matematika');
  const [activityType, setActivityType] = useState<StudyScheduleActivityType>('materi');
  const [topicTitle, setTopicTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const scopedSchedules = useMemo(() => {
    const filtered = activeChildId
      ? schedules.filter((s) => s.studentId === activeChildId)
      : schedules;
    return sortStudySchedules(filtered);
  }, [schedules, activeChildId]);

  const stats = useMemo(
    () => computeStudyScheduleStats(scopedSchedules, todayDay, todayDateKey),
    [scopedSchedules, todayDay, todayDateKey]
  );

  const visibleSchedules = useMemo(() => {
    if (filterDay === 'all') return scopedSchedules;
    return scopedSchedules.filter((s) => s.dayOfWeek === filterDay);
  }, [scopedSchedules, filterDay]);

  const openCreateForm = () => {
    if (!isParent) return;
    setEditingId(null);
    setDayOfWeek(filterDay === 'all' ? todayDay : filterDay);
    setStartTime('16:00');
    setDurationMinutes(25);
    setSubjectId(subjects[0]?.id ?? 'matematika');
    setActivityType('materi');
    setTopicTitle('');
    setNotes('');
    setFormErrors({});
    setShowForm(true);
  };

  const openEditForm = (item: StudyScheduleItem) => {
    if (!isParent) return;
    setEditingId(item.scheduleId);
    setDayOfWeek(item.dayOfWeek);
    setStartTime(item.startTime);
    setDurationMinutes(item.durationMinutes);
    setSubjectId(item.subjectId);
    setActivityType(item.activityType);
    setTopicTitle(item.topicTitle);
    setNotes(item.notes);
    setFormErrors({});
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isParent) return;
    const subjectName = subjects.find((s) => s.id === subjectId)?.name ?? 'Matematika';
    const payload: StudyScheduleInput = {
      studentId: activeChildId,
      studentName: activeChildName,
      dayOfWeek,
      startTime,
      durationMinutes: Number(durationMinutes),
      subjectId,
      subjectName,
      activityType,
      topicTitle: topicTitle.trim(),
      notes: notes.trim(),
    };

    const validation = validateStudyScheduleInput(payload);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSaving(true);
    try {
      const res = await onSaveSchedule(payload, editingId ?? undefined);
      setStatusMessage(res.message);
      if (res.ok) {
        setShowForm(false);
        setEditingId(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApplyStarterTemplate = async () => {
    if (!isParent || !activeChildId) return;
    setSaving(true);
    try {
      const starter = createStarterStudySchedules({
        studentId: activeChildId,
        studentName: activeChildName,
        parentId: actorUid,
      });
      for (const item of starter) {
        await onSaveSchedule(
          {
            studentId: item.studentId,
            studentName: item.studentName,
            dayOfWeek: item.dayOfWeek,
            startTime: item.startTime,
            durationMinutes: item.durationMinutes,
            subjectId: item.subjectId,
            subjectName: item.subjectName,
            activityType: item.activityType,
            topicTitle: item.topicTitle,
            notes: item.notes,
          },
          item.scheduleId
        );
      }
      setStatusMessage(`Jadwal belajar rekomendasi mingguan berhasil dibuat untuk ${activeChildName}!`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <GameCard tint="purple" padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-purple-200 px-3.5 py-1 text-xs font-bold text-purple-800">
              <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Jadwal Belajar Harian · Hari Ini: {getStudyDayLabel(todayDay)}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {isParent
                ? `Atur Jadwal Belajar ${activeChildName}`
                : `Jadwal Belajar Terstruktur ${studentName}`}
            </h2>
            <p className="text-sm text-slate-700 max-w-2xl">
              {isParent
                ? 'Susun rutinitas belajar harian anak agar waktu membaca materi, bermain game edukasi, dan latihan evaluasi berjalan teratur.'
                : 'Ikuti jadwal belajar harianmu, centang sesi yang selesai untuk mendapatkan bintang dan XP tambahan!'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isParent && linkedChildren.length > 1 && (
              <select
                aria-label="Pilih anak"
                value={activeChildId}
                onChange={(e) => setSelectedChildId(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-2xl border border-purple-200 bg-white text-sm font-bold text-slate-800"
              >
                {linkedChildren.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name} (Kelas {child.grade})
                  </option>
                ))}
              </select>
            )}
            {isParent && activeChildId && (
              <GameButton variant="primary" size="md" onClick={openCreateForm}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Jadwal
              </GameButton>
            )}
          </div>
        </div>
      </GameCard>

      {isParent && linkedChildren.length === 0 && (
        <GameCard tint="yellow" padding="lg" className="text-center space-y-2">
          <p className="font-display text-lg font-bold text-slate-900">
            Hubungkan Akun Anak Terlebih Dahulu
          </p>
          <p className="text-sm text-slate-700 max-w-lg mx-auto">
            Hubungkan akun anak terlebih dahulu melalui halaman <strong>Profil</strong> atau <strong>Pantau Anak</strong> agar Anda dapat menyusun jadwal belajar harian yang langsung tampil di akun anak.
          </p>
        </GameCard>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Summary Stats */}
      {activeChildId && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <GameCard tint="white" padding="md" className="space-y-2">
            <p className="text-xs font-bold text-slate-500">Progres Hari Ini ({getStudyDayLabel(todayDay)})</p>
            <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {stats.todayCompleted} / {stats.todayTotal} sesi
            </p>
            <ProgressBar value={stats.todayPercent} theme="green" />
          </GameCard>

          <GameCard tint="white" padding="md" className="space-y-1">
            <p className="text-xs font-bold text-slate-500">Total Sesi Mingguan</p>
            <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
              {stats.totalWeeklySessions} sesi
            </p>
            <p className="text-xs text-slate-600">Tersebar rapi dari Senin sampai Minggu</p>
          </GameCard>

          <GameCard tint="white" padding="md" className="space-y-1">
            <p className="text-xs font-bold text-slate-500">Total Durasi Mingguan</p>
            <p className="font-mono text-2xl font-bold text-purple-700 tabular-nums">
              {stats.totalWeeklyMinutes} menit
            </p>
            <p className="text-xs text-slate-600">Belajar singkat namun konsisten setiap hari</p>
          </GameCard>
        </div>
      )}

      {/* Add / Edit Schedule Form (Parent Only) */}
      {isParent && showForm && activeChildId && (
        <GameCard tint="white" padding="lg" className="border-2 border-blue-200">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingId ? 'Edit Jadwal Belajar' : 'Tambah Jadwal Belajar Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Batal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="sched-day" className="block text-xs font-bold text-slate-700 mb-1">
                  Hari Belajar
                </label>
                <select
                  id="sched-day"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value as StudyDayOfWeek)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  {STUDY_DAYS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sched-time" className="block text-xs font-bold text-slate-700 mb-1">
                  Jam Mulai
                </label>
                <input
                  id="sched-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm font-semibold"
                />
                {formErrors.startTime && (
                  <p className="text-xs text-rose-600 mt-1">{formErrors.startTime}</p>
                )}
              </div>

              <div>
                <label htmlFor="sched-dur" className="block text-xs font-bold text-slate-700 mb-1">
                  Durasi (menit)
                </label>
                <input
                  id="sched-dur"
                  type="number"
                  min={10}
                  max={120}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm font-semibold"
                />
                {formErrors.durationMinutes && (
                  <p className="text-xs text-rose-600 mt-1">{formErrors.durationMinutes}</p>
                )}
              </div>

              <div>
                <label htmlFor="sched-subject" className="block text-xs font-bold text-slate-700 mb-1">
                  Mata Pelajaran
                </label>
                <select
                  id="sched-subject"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="sched-type" className="block text-xs font-bold text-slate-700 mb-1">
                  Jenis Kegiatan
                </label>
                <select
                  id="sched-type"
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value as StudyScheduleActivityType)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  <option value="materi">Materi Belajar</option>
                  <option value="game">Game Edukasi</option>
                  <option value="latihan">Latihan Soal</option>
                  <option value="evaluasi">Evaluasi Harian</option>
                </select>
              </div>

              <div>
                <label htmlFor="sched-topic" className="block text-xs font-bold text-slate-700 mb-1">
                  Topik / Target Belajar
                </label>
                <input
                  id="sched-topic"
                  type="text"
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="contoh: Latihan Pecahan Bab 2 (10 soal)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
                {formErrors.topicTitle && (
                  <p className="text-xs text-rose-600 mt-1">{formErrors.topicTitle}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="sched-notes" className="block text-xs font-bold text-slate-700 mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <input
                id="sched-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="contoh: Istirahat 5 menit setelah selesai, lalu tinjau hasilnya bersama."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <GameButton variant="secondary" size="sm" type="button" onClick={() => setShowForm(false)}>
                Batal
              </GameButton>
              <GameButton variant="success" size="sm" type="submit" disabled={saving}>
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Jadwal'}
              </GameButton>
            </div>
          </form>
        </GameCard>
      )}

      {/* Day Filter Tabs */}
      {activeChildId && (
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter hari belajar">
          <button
            type="button"
            role="tab"
            aria-selected={filterDay === 'all'}
            onClick={() => setFilterDay('all')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-display font-bold transition-colors ${
              filterDay === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-blue-50'
            }`}
          >
            Semua Hari ({scopedSchedules.length})
          </button>
          {STUDY_DAYS.map((d) => {
            const count = scopedSchedules.filter((s) => s.dayOfWeek === d.id).length;
            const isToday = d.id === todayDay;
            return (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={filterDay === d.id}
                onClick={() => setFilterDay(d.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-display font-bold transition-colors ${
                  filterDay === d.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : isToday
                      ? 'bg-purple-50 border border-purple-200 text-purple-800 hover:bg-purple-100'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-blue-50'
                }`}
              >
                {d.label}
                {isToday ? ' (Hari Ini)' : ''} {count > 0 ? `· ${count}` : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Schedule List */}
      {activeChildId && (
        <div className="space-y-3">
          {visibleSchedules.length === 0 ? (
            <GameCard tint="white" padding="lg" className="text-center space-y-3.5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                <Calendar className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-lg font-bold text-slate-900">
                  {filterDay === 'all'
                    ? 'Belum ada jadwal belajar yang dibuat.'
                    : `Belum ada jadwal belajar pada hari ${getStudyDayLabel(filterDay)}.`}
                </p>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  {isParent
                    ? 'Buat jadwal belajar harian sendiri atau gunakan template rekomendasi mingguan dalam satu klik.'
                    : 'Orang tuamu belum menambahkan jadwal belajar untuk hari ini. Ayah atau Bunda dapat menyusunnya melalui akun Orang Tua.'}
                </p>
              </div>
              {isParent && (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <GameButton variant="primary" size="sm" onClick={openCreateForm}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah Jadwal Manual
                  </GameButton>
                  {scopedSchedules.length === 0 && (
                    <GameButton
                      variant="purple"
                      size="sm"
                      disabled={saving}
                      onClick={handleApplyStarterTemplate}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Gunakan Jadwal Rekomendasi
                    </GameButton>
                  )}
                </div>
              )}
            </GameCard>
          ) : (
            visibleSchedules.map((item) => {
              const meta = STUDY_ACTIVITY_META[item.activityType];
              const isToday = item.dayOfWeek === todayDay;
              const completedToday = isScheduleCompletedOnDate(item, todayDateKey);

              return (
                <GameCard
                  key={item.scheduleId}
                  tint={completedToday ? 'green' : isToday ? 'blue' : 'white'}
                  padding="md"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onToggleCompleteToday(item, todayDateKey);
                          setStatusMessage(res.message);
                        }}
                        aria-label={
                          completedToday
                            ? `Batalkan tanda selesai untuk ${item.topicTitle}`
                            : `Tandai selesai hari ini untuk ${item.topicTitle}`
                        }
                        className="mt-0.5 shrink-0 text-emerald-600 hover:scale-105 transition-transform"
                      >
                        {completedToday ? (
                          <CheckCircle2 className="h-7 w-7 fill-emerald-100 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Circle className="h-7 w-7 text-slate-300 hover:text-blue-500" aria-hidden="true" />
                        )}
                      </button>

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                          <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white">
                            {getStudyDayLabel(item.dayOfWeek)}
                            {isToday ? ' · Hari Ini' : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-mono">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {item.startTime} · {item.durationMinutes} mnt
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                            {item.subjectName}
                          </span>
                        </div>

                        <p
                          className={`font-display text-base font-bold ${
                            completedToday ? 'text-emerald-900 line-through decoration-emerald-500/60' : 'text-slate-900'
                          }`}
                        >
                          {item.topicTitle}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-slate-600 leading-relaxed">{item.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isParent && (
                        <GameButton
                          variant={item.activityType === 'game' ? 'purple' : 'primary'}
                          size="sm"
                          onClick={() => onLaunchActivity(meta.targetPage, item.subjectId)}
                        >
                          {item.activityType === 'game' ? (
                            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : item.activityType === 'materi' ? (
                            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Mulai
                        </GameButton>
                      )}
                      {isParent && (
                        <>
                          <GameButton variant="secondary" size="sm" onClick={() => openEditForm(item)}>
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </GameButton>
                          <GameButton
                            variant="ghost"
                            size="sm"
                            aria-label={`Hapus jadwal ${item.topicTitle}`}
                            onClick={async () => {
                              const res = await onDeleteSchedule(item.scheduleId);
                              setStatusMessage(res.message);
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                          </GameButton>
                        </>
                      )}
                    </div>
                  </div>
                </GameCard>
              );
            })
          )}
        </div>
      )}

      {/* Parent Control: Batas Waktu Belajar Harian */}
      {isParent && activeChild && onUpdateDailyLimit && (
        <section aria-label="Pengaturan batas waktu belajar harian">
          <GameCard tint="white" padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Shield className="h-5 w-5 text-blue-600" aria-hidden="true" />
                Batas Waktu Belajar Harian
              </h3>
              <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                {activeChild.dailyLimitMinutes} menit/hari
              </span>
            </div>

            <div className="space-y-2.5">
              <label
                htmlFor="schedule-screen-limit-range"
                className="text-xs font-medium text-slate-600 flex items-center gap-1.5"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Geser untuk mengatur target durasi belajar sehat {activeChild.name}
              </label>
              <input
                id="schedule-screen-limit-range"
                type="range"
                min={20}
                max={90}
                step={5}
                value={activeChild.dailyLimitMinutes}
                onChange={(e) => onUpdateDailyLimit(activeChild.id, Number(e.target.value))}
                className="w-full accent-blue-600 h-2.5 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-500">
                <span>20 mnt</span>
                <span>45 mnt</span>
                <span>90 mnt</span>
              </div>
            </div>
          </GameCard>
        </section>
      )}
    </div>
  );
}
