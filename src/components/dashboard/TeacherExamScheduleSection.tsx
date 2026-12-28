import { useState, type FormEvent } from 'react';
import { CalendarDays, Clock, PlusCircle, Trash2 } from 'lucide-react';
import { INITIAL_SUBJECTS } from '../../demo/demoData';
import type { ExamScheduleInput, ExamScheduleRecord, ExamScheduleStatus } from '../../types/app';
import { extractGradeFromClassCode } from '../../core/dashboardAnalytics';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';

interface TeacherExamScheduleSectionProps {
  assignedClasses: string[];
  schedules: ExamScheduleRecord[];
  onCreateSchedule: (input: ExamScheduleInput) => Promise<{ ok: boolean; message: string }>;
  onUpdateStatus: (scheduleId: string, status: ExamScheduleStatus) => Promise<{ ok: boolean; message: string }>;
  onDeleteSchedule: (scheduleId: string) => Promise<{ ok: boolean; message: string }>;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TeacherExamScheduleSection({
  assignedClasses,
  schedules,
  onCreateSchedule,
  onUpdateStatus,
  onDeleteSchedule,
}: TeacherExamScheduleSectionProps) {
  const defaultClass = assignedClasses[0] ?? '4A';
  const [classCode, setClassCode] = useState(defaultClass);
  const [subjectId, setSubjectId] = useState(INITIAL_SUBJECTS[0].id);
  const [chapterTitle, setChapterTitle] = useState('Bab 1');
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'kuis' | 'evaluasi' | 'ujian'>('ujian');
  const [examDate, setExamDate] = useState(getTodayIso());
  const [startTime, setStartTime] = useState('08:00');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setFeedback({ ok: false, message: 'Judul jadwal ujian minimal 3 karakter.' });
      return;
    }
    if (chapterTitle.trim().length < 2) {
      setFeedback({ ok: false, message: 'Nama bab minimal 2 karakter.' });
      return;
    }

    const subjMeta = INITIAL_SUBJECTS.find((s) => s.id === subjectId) ?? INITIAL_SUBJECTS[0];
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await onCreateSchedule({
        classCode,
        grade: extractGradeFromClassCode(classCode),
        subjectId: subjMeta.id,
        subjectName: subjMeta.name,
        chapterTitle: chapterTitle.trim(),
        title: title.trim(),
        mode,
        examDate,
        startTime,
        durationMinutes: Math.max(5, Math.min(180, Number(durationMinutes) || 45)),
        status: 'terjadwal',
        notes: notes.trim(),
      });
      setFeedback(res);
      if (res.ok) {
        setTitle('');
        setNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Form Tambah Jadwal Ujian */}
      <GameCard tint="blue" padding="md" className="lg:col-span-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <PlusCircle className="h-5 w-5 text-blue-600" aria-hidden="true" />
          Buat Jadwal Ujian Baru
        </h3>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div>
            <label htmlFor="exam-title" className="block text-xs font-bold text-slate-700 mb-1">
              Judul Ujian / Evaluasi
            </label>
            <input
              id="exam-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Ujian Tengah Semester Matematika"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-blue-200 bg-white text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="exam-class" className="block text-xs font-bold text-slate-700 mb-1">
                Kelas
              </label>
              <select
                id="exam-class"
                value={classCode}
                onChange={(e) => setClassCode(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-blue-200 bg-white text-sm text-slate-900"
              >
                {assignedClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exam-mode" className="block text-xs font-bold text-slate-700 mb-1">
                Jenis Penilaian
              </label>
              <select
                id="exam-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as 'kuis' | 'evaluasi' | 'ujian')}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-blue-200 bg-white text-sm text-slate-900"
              >
                <option value="ujian">Ujian</option>
                <option value="evaluasi">Evaluasi Bab</option>
                <option value="kuis">Kuis Harian</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="exam-subject" className="block text-xs font-bold text-slate-700 mb-1">
                Mata Pelajaran
              </label>
              <select
                id="exam-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-blue-200 bg-white text-sm text-slate-900"
              >
                {INITIAL_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exam-chapter" className="block text-xs font-bold text-slate-700 mb-1">
                Bab / Topik
              </label>
              <input
                id="exam-chapter"
                type="text"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                placeholder="Bab 1 Pecahan"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-blue-200 bg-white text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="exam-date" className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal
              </label>
              <input
                id="exam-date"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-blue-200 bg-white text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="exam-time" className="block text-xs font-bold text-slate-700 mb-1">
                Jam Mulai
              </label>
              <input
                id="exam-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-blue-200 bg-white text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="exam-duration" className="block text-xs font-bold text-slate-700 mb-1">
                Durasi (mnt)
              </label>
              <input
                id="exam-duration"
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-blue-200 bg-white text-xs font-mono text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="exam-notes" className="block text-xs font-bold text-slate-700 mb-1">
              Catatan Guru (opsional)
            </label>
            <input
              id="exam-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Siapkan buku catatan dan pensil"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-blue-200 bg-white text-sm text-slate-900"
            />
          </div>

          {feedback && (
            <p
              role={feedback.ok ? 'status' : 'alert'}
              className={`text-xs font-semibold ${feedback.ok ? 'text-emerald-700' : 'text-rose-600'}`}
            >
              {feedback.message}
            </p>
          )}

          <GameButton type="submit" variant="primary" size="sm" fullWidth disabled={submitting}>
            {submitting ? 'Menyimpan...' : 'Simpan Jadwal Ujian'}
          </GameButton>
        </form>
      </GameCard>

      {/* Daftar Jadwal Ujian */}
      <GameCard tint="white" padding="md" className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-blue-600" aria-hidden="true" />
              Daftar Jadwal Ujian ({schedules.length})
            </h3>
            <p className="text-xs text-slate-600">
              Jadwal ujian & evaluasi tersimpan di database untuk kelas tanggung jawab Anda
            </p>
          </div>
        </div>

        {schedules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-600">
            Belum ada jadwal ujian yang tersimpan untuk filter ini. Gunakan formulir di samping untuk menambahkan jadwal baru.
          </div>
        ) : (
          <div className="space-y-3">
            {schedules.map((item) => (
              <div
                key={item.scheduleId}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-bold text-blue-700">
                    Kelas {item.classCode} · {item.subjectName} · {item.chapterTitle}
                  </p>
                  <h4 className="font-display text-sm font-bold text-slate-900">{item.title}</h4>
                  <p className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                    <span className="font-mono">{item.examDate}</span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.startTime} ({item.durationMinutes} mnt)
                    </span>
                    <span className="capitalize font-semibold text-slate-700">{item.mode}</span>
                  </p>
                  {item.notes && <p className="text-xs text-slate-500">{item.notes}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Ubah status jadwal ${item.title}`}
                    value={item.status}
                    onChange={(e) => {
                      void onUpdateStatus(item.scheduleId, e.target.value as ExamScheduleStatus);
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-bold ${
                      item.status === 'selesai'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : item.status === 'berlangsung'
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-blue-50 border-blue-200 text-blue-800'
                    }`}
                  >
                    <option value="terjadwal">Terjadwal</option>
                    <option value="berlangsung">Berlangsung</option>
                    <option value="selesai">Selesai</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteSchedule(item.scheduleId);
                    }}
                    aria-label={`Hapus jadwal ${item.title}`}
                    className="h-9 w-9 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </GameCard>
    </div>
  );
}
