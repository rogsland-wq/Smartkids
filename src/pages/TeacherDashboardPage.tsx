import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FileBarChart2,
  Filter,
  GraduationCap,
  Layers,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { getAvatarById } from '../demo/assets';
import { INITIAL_SUBJECTS } from '../demo/demoData';
import { MASTERY_CATEGORY_META } from '../core/diagnosisEngine';
import { computeTeacherDashboardAnalytics } from '../core/dashboardAnalytics';
import type {
  AppPage,
  AssessmentQuestionRecord,
  AssessmentResultRecord,
  ClassAnnouncement,
  DashboardTimePeriod,
  DiagnosisThresholdConfig,
  DiagnosisThresholdValues,
  ExamScheduleInput,
  ExamScheduleRecord,
  ExamScheduleStatus,
  LearningDiagnosisRecord,
  LearningMaterialRecord,
  TeacherDashboardFilters,
  TeacherStudentItem,
  UserRole,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';
import { ProgressBar } from '../components/ui/ProgressBar';
import { LearningDiagnosisCard } from '../components/diagnosis/LearningDiagnosisCard';
import { ThresholdConfigCard } from '../components/diagnosis/ThresholdConfigCard';
import { TeacherAnalyticsCharts } from '../components/dashboard/TeacherAnalyticsCharts';
import { TeacherExamScheduleSection } from '../components/dashboard/TeacherExamScheduleSection';
import { TeacherReportsSection } from '../components/dashboard/TeacherReportsSection';

type TeacherTab = 'overview' | 'difficulty' | 'resources' | 'reports';

interface TeacherDashboardPageProps {
  role: UserRole;
  actorId: string;
  assignedClasses: string[];
  students: TeacherStudentItem[];
  assessmentResults: AssessmentResultRecord[];
  assignments: ClassAnnouncement[];
  materials: LearningMaterialRecord[];
  questions: AssessmentQuestionRecord[];
  examSchedules: ExamScheduleRecord[];
  studentDiagnoses?: Record<string, LearningDiagnosisRecord>;
  activeThresholds?: DiagnosisThresholdValues;
  onSaveThresholds?: (
    config: Omit<DiagnosisThresholdConfig, 'updatedAtMs'>
  ) => Promise<{ ok: boolean; message: string }>;
  onAddAssignment: (title: string, subjectName: string, dueLabel: string, classCode: string) => void;
  onCreateExamSchedule: (input: ExamScheduleInput) => Promise<{ ok: boolean; message: string }>;
  onUpdateExamScheduleStatus: (
    scheduleId: string,
    status: ExamScheduleStatus
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteExamSchedule: (scheduleId: string) => Promise<{ ok: boolean; message: string }>;
  onNavigate: (page: AppPage) => void;
}

const DEFAULT_FILTERS: TeacherDashboardFilters = {
  classCode: 'all',
  studentId: 'all',
  subjectId: 'all',
  chapterTitle: 'all',
  period: 'all',
};

export function TeacherDashboardPage({
  role,
  actorId,
  assignedClasses,
  students,
  assessmentResults,
  assignments,
  materials,
  questions,
  examSchedules,
  studentDiagnoses = {},
  activeThresholds,
  onSaveThresholds,
  onAddAssignment,
  onCreateExamSchedule,
  onUpdateExamScheduleStatus,
  onDeleteExamSchedule,
  onNavigate,
}: TeacherDashboardPageProps) {
  const [activeTab, setActiveTab] = useState<TeacherTab>('overview');
  const [filters, setFilters] = useState<TeacherDashboardFilters>(DEFAULT_FILTERS);
  const [selectedDiagStudentId, setSelectedDiagStudentId] = useState<string>('');
  const [reportMode, setReportMode] = useState<'class' | 'individual'>('class');
  const [reportStudentId, setReportStudentId] = useState<string>('');

  // Form Misi Kelas
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Matematika');
  const [newDue, setNewDue] = useState('Tenggat Jumat, 17:00');
  const [missionClassCode, setMissionClassCode] = useState(assignedClasses[0] ?? '4A');
  const [formError, setFormError] = useState('');

  const primaryClass = assignedClasses[0] ?? '4A';
  const scopeLabel =
    role === 'admin'
      ? 'Seluruh Kelas (Akses Admin)'
      : assignedClasses.length > 0
        ? `Kelas ${assignedClasses.join(', ')}`
        : 'Belum Ada Kelas Ditugaskan';

  const dataset = useMemo(
    () =>
      computeTeacherDashboardAnalytics({
        assignedClasses,
        students,
        results: assessmentResults,
        diagnoses: studentDiagnoses,
        materials,
        questions,
        examSchedules,
        subjectsCatalog: INITIAL_SUBJECTS,
        filters,
      }),
    [assignedClasses, students, assessmentResults, studentDiagnoses, materials, questions, examSchedules, filters]
  );

  // Daftar siswa untuk dropdown filter siswa (mengikuti filter kelas aktif)
  const classDropdownStudents = useMemo(() => {
    if (filters.classCode === 'all') return students;
    return students.filter((s) => s.classCode.toUpperCase() === filters.classCode.toUpperCase());
  }, [students, filters.classCode]);

  const scopedAssignments = useMemo(() => {
    const allowedSet = new Set(assignedClasses.map((c) => c.toUpperCase()));
    return assignments.filter((a) => {
      if (role !== 'admin' && !allowedSet.has(a.classCode.toUpperCase())) return false;
      if (filters.classCode !== 'all' && a.classCode.toUpperCase() !== filters.classCode.toUpperCase()) {
        return false;
      }
      return true;
    });
  }, [assignments, assignedClasses, role, filters.classCode]);

  const hasActiveFilter =
    filters.classCode !== 'all' ||
    filters.studentId !== 'all' ||
    filters.subjectId !== 'all' ||
    filters.chapterTitle !== 'all' ||
    filters.period !== 'all';

  const handleResetFilters = () => setFilters(DEFAULT_FILTERS);

  const handleOpenIndividualReport = (studentId: string) => {
    setReportStudentId(studentId);
    setReportMode('individual');
    setActiveTab('reports');
  };

  const handleCreateMission = (e: FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 4) {
      setFormError('Judul misi kelas minimal 4 karakter.');
      return;
    }
    setFormError('');
    onAddAssignment(newTitle.trim(), newSubject, newDue, missionClassCode || primaryClass);
    setNewTitle('');
  };

  const publishedMaterialsCount = dataset.filteredMaterials.filter((m) => m.published).length;
  const publishedQuestionsCount = dataset.filteredQuestions.filter((q) => q.published).length;

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-purple-700">
            Dashboard Guru · Tanggung Jawab: {scopeLabel}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Pantauan Kelas, Evaluasi & Laporan Hasil Belajar
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GameButton variant="primary" size="sm" onClick={() => onNavigate('material-management')}>
            <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
            Kelola Materi
          </GameButton>
          <GameButton variant="warning" size="sm" onClick={() => onNavigate('question-bank')}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Bank Soal & Ujian
          </GameButton>
          <GameButton variant="secondary" size="sm" onClick={() => onNavigate('learning-world')}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            Dunia Belajar
          </GameButton>
          {role === 'admin' && (
            <GameButton variant="purple" size="sm" onClick={() => onNavigate('admin-dashboard')}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Panel Admin
            </GameButton>
          )}
        </div>
      </div>

      {/* UNIFIED 5-DIMENSION FILTER BAR */}
      <GameCard tint="white" padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Filter className="h-4 w-4 text-purple-600" aria-hidden="true" />
            Filter Data Kelas & Evaluasi
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-purple-700 hover:underline flex items-center gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* 1. Filter Kelas */}
          <div>
            <label htmlFor="filter-class" className="block text-[11px] font-bold text-slate-500 mb-1">
              Kelas
            </label>
            <select
              id="filter-class"
              value={filters.classCode}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  classCode: e.target.value,
                  studentId: 'all',
                  chapterTitle: 'all',
                }))
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">Semua Kelas ({dataset.availableClasses.length})</option>
              {dataset.availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Filter Siswa */}
          <div>
            <label htmlFor="filter-student" className="block text-[11px] font-bold text-slate-500 mb-1">
              Siswa
            </label>
            <select
              id="filter-student"
              value={filters.studentId}
              onChange={(e) => setFilters((prev) => ({ ...prev, studentId: e.target.value }))}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">Semua Siswa ({classDropdownStudents.length})</option>
              {classDropdownStudents.map((stu) => (
                <option key={stu.id} value={stu.id}>
                  {stu.name} ({stu.classCode})
                </option>
              ))}
            </select>
          </div>

          {/* 3. Filter Mata Pelajaran */}
          <div>
            <label htmlFor="filter-subject" className="block text-[11px] font-bold text-slate-500 mb-1">
              Mata Pelajaran
            </label>
            <select
              id="filter-subject"
              value={filters.subjectId}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  subjectId: e.target.value,
                  chapterTitle: 'all',
                }))
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">Semua Mata Pelajaran</option>
              {INITIAL_SUBJECTS.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.name}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Filter Bab */}
          <div>
            <label htmlFor="filter-chapter" className="block text-[11px] font-bold text-slate-500 mb-1">
              Bab
            </label>
            <select
              id="filter-chapter"
              value={filters.chapterTitle}
              onChange={(e) => setFilters((prev) => ({ ...prev, chapterTitle: e.target.value }))}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">Semua Bab ({dataset.availableChapters.length})</option>
              {dataset.availableChapters.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          {/* 5. Filter Periode Waktu */}
          <div>
            <label htmlFor="filter-period" className="block text-[11px] font-bold text-slate-500 mb-1">
              Periode Waktu
            </label>
            <select
              id="filter-period"
              value={filters.period}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, period: e.target.value as DashboardTimePeriod }))
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">Semua Waktu</option>
              <option value="7d">7 Hari Terakhir</option>
              <option value="30d">30 Hari Terakhir</option>
              <option value="90d">90 Hari Terakhir</option>
            </select>
          </div>
        </div>
      </GameCard>

      {/* SECTION TABS */}
      <div
        role="tablist"
        aria-label="Bagian Dashboard Guru"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        {(
          [
            { id: 'overview', label: 'Kelas, Siswa & Statistik', icon: Users },
            { id: 'difficulty', label: 'Analisis Kesulitan Siswa', icon: AlertCircle },
            { id: 'resources', label: 'Bank Soal, Materi & Jadwal Ujian', icon: CalendarDays },
            { id: 'reports', label: 'Laporan Hasil Belajar', icon: FileBarChart2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl font-display font-bold text-sm flex items-center gap-2 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-purple-50 hover:text-purple-800'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: DAFTAR KELAS, STATISTIK, PERBANDINGAN & NILAI SISWA          */}
      {/* =================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Statistik Ringkas */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <GameCard tint="blue" padding="md">
              <p className="text-xs font-semibold text-blue-700 flex items-center gap-1.5">
                <Users className="h-4 w-4" aria-hidden="true" />
                Total Siswa Tersaring
              </p>
              <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
                {dataset.overallSummary.totalStudents}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Dari {dataset.overallSummary.totalClasses} kelas tanggung jawab
              </p>
            </GameCard>

            <GameCard tint="green" padding="md">
              <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Rata-Rata Nilai
              </p>
              <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
                {dataset.overallSummary.averageScore ?? '—'}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Tuntas KKM (75):{' '}
                <strong>
                  {dataset.overallSummary.passingRatePercent !== null
                    ? `${dataset.overallSummary.passingRatePercent}%`
                    : '—'}
                </strong>
              </p>
            </GameCard>

            <GameCard tint="purple" padding="md">
              <p className="text-xs font-semibold text-purple-700 flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
                Total Evaluasi Masuk
              </p>
              <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
                {dataset.overallSummary.totalAssessments}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Tertinggi: <strong>{dataset.overallSummary.highestScore ?? '—'}</strong> · Terendah:{' '}
                <strong>{dataset.overallSummary.lowestScore ?? '—'}</strong>
              </p>
            </GameCard>

            <GameCard tint="yellow" padding="md">
              <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                Perlu Bimbingan
              </p>
              <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
                {dataset.overallSummary.needSupportCount}
              </p>
              <p className="text-xs text-slate-600 mt-1">Siswa dengan nilai di bawah KKM</p>
            </GameCard>
          </section>

          {/* Daftar Kelas & Statistik Kelas */}
          <GameCard tint="white" padding="lg" className="space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-purple-600" aria-hidden="true" />
                Daftar Kelas & Statistik Kelas
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Klik kartu kelas untuk menyaring seluruh grafik dan daftar siswa berdasarkan kelas tersebut
              </p>
            </div>

            {dataset.classStats.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-600">
                Belum ada kelas yang ditugaskan ke akun guru ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {dataset.classStats.map((cls) => {
                  const isSelected = filters.classCode.toUpperCase() === cls.classCode.toUpperCase();
                  return (
                    <button
                      key={cls.classCode}
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          classCode: isSelected ? 'all' : cls.classCode,
                          studentId: 'all',
                        }))
                      }
                      aria-pressed={isSelected}
                      className={`text-left rounded-2xl border p-4 space-y-3 transition-colors ${
                        isSelected
                          ? 'bg-purple-50 border-purple-400 shadow-sm'
                          : 'bg-slate-50/70 border-slate-200/80 hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-display text-lg font-bold text-slate-900">
                            Kelas {cls.classCode}
                          </p>
                          <p className="text-xs text-slate-600">
                            {cls.studentCount} siswa · {cls.assessmentsCount} evaluasi
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-semibold text-slate-500">Rata-Rata</p>
                          <p className="font-mono text-xl font-bold text-purple-700 tabular-nums">
                            {cls.averageScore ?? '—'}
                          </p>
                        </div>
                      </div>
                      <ProgressBar
                        value={cls.averageMasteryPercent}
                        theme="purple"
                        label="Penguasaan Rata-Rata"
                        showValue
                        height="sm"
                      />
                      <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-200/60">
                        <span>
                          Tuntas KKM:{' '}
                          <strong className="text-slate-900">
                            {cls.passingRatePercent !== null ? `${cls.passingRatePercent}%` : '—'}
                          </strong>
                        </span>
                        <span>
                          Perlu Bimbingan:{' '}
                          <strong className="text-amber-700">{cls.needSupportCount}</strong>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </GameCard>

          {/* Grafik Perbandingan Perkembangan */}
          <TeacherAnalyticsCharts
            studentComparisons={dataset.studentComparisons}
            classComparisons={dataset.classComparisons}
            subjectComparisons={dataset.subjectComparisons}
            progressTrend={dataset.progressTrend}
          />

          {/* Daftar Siswa & Nilai Siswa */}
          <GameCard tint="white" padding="lg" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Daftar Siswa & Nilai Siswa ({dataset.studentRows.length})
                </h3>
                <p className="text-xs text-slate-600">
                  Menampilkan hanya siswa dalam kelas tanggung jawab Anda dari database
                </p>
              </div>
            </div>

            {dataset.studentRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-1.5">
                <p className="font-display text-sm font-bold text-slate-800">
                  Belum Ada Siswa Terdaftar di Kelas Ini
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Siswa yang mendaftar pada kelas tanggung jawab Anda akan muncul otomatis di sini beserta nilai dan penguasaannya.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                      <th className="py-2.5 pr-4">Siswa</th>
                      <th className="py-2.5 px-3">Kelas</th>
                      <th className="py-2.5 px-3 text-right">Rata-Rata</th>
                      <th className="py-2.5 px-3 text-right">Penguasaan</th>
                      <th className="py-2.5 px-3 text-right">Evaluasi</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Topik Fokus</th>
                      <th className="py-2.5 pl-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dataset.studentRows.map((row) => {
                      const av = getAvatarById(row.student.avatarId);
                      return (
                        <tr key={row.student.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2.5">
                              <GameImage
                                src={av.imageUrl}
                                alt={`Avatar ${row.student.name}`}
                                className="h-9 w-9 rounded-xl object-cover shrink-0"
                              />
                              <div>
                                <p className="font-display font-bold text-slate-900">{row.student.name}</p>
                                <p className="text-[11px] text-slate-500">
                                  Aktivitas: {row.lastActivityDate}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-xs font-bold text-slate-700">
                            {row.student.classCode}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                            {row.filteredAverageScore ?? '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                            {row.masteryPercent}%
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                            {row.assessmentsCount}
                          </td>
                          <td className="py-3 px-3 text-xs font-bold">
                            <span
                              className={
                                row.status === 'Unggul'
                                  ? 'text-emerald-700'
                                  : row.status === 'Perlu Bimbingan'
                                    ? 'text-amber-700'
                                    : row.status === 'Stabil'
                                      ? 'text-blue-700'
                                      : 'text-slate-500'
                              }
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 max-w-[200px] truncate">
                            {row.weakestTopic}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenIndividualReport(row.student.id)}
                              className="text-xs font-bold text-purple-700 hover:underline whitespace-nowrap"
                            >
                              Laporan Individual
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </GameCard>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: ANALISIS KESULITAN SISWA & DIAGNOSIS                         */}
      {/* =================================================================== */}
      {activeTab === 'difficulty' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Topik Paling Sulit */}
            <GameCard tint="white" padding="lg" className="lg:col-span-7 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  Analisis Topik & Bab Paling Sulit
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Diurutkan dari rata-rata nilai terendah dan tingkat kesalahan tertinggi
                </p>
              </div>

              {dataset.difficultTopics.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-600">
                  Belum ada hasil evaluasi pada filter ini untuk menganalisis tingkat kesulitan materi.
                </div>
              ) : (
                <div className="space-y-3">
                  {dataset.difficultTopics.map((topic) => (
                    <div
                      key={topic.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-purple-700">
                            {topic.subjectName} · {topic.chapterTitle}
                          </p>
                          <h4 className="font-display text-sm font-bold text-slate-900 mt-0.5">
                            {topic.subchapterTitle}
                          </h4>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {topic.studentsStrugglingCount} siswa di bawah KKM · Tingkat salah{' '}
                            <strong className="text-rose-700">{topic.errorRatePercent}%</strong> ({topic.attemptsCount}{' '}
                            pengerjaan)
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] font-semibold text-slate-500">Rata-Rata</p>
                          <p
                            className={`font-mono text-lg font-bold tabular-nums ${
                              topic.averageScore < 75 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {topic.averageScore}
                          </p>
                        </div>
                      </div>
                      <ProgressBar
                        value={topic.averageScore}
                        theme={topic.averageScore < 60 ? 'yellow' : topic.averageScore < 75 ? 'blue' : 'green'}
                        height="sm"
                      />
                    </div>
                  ))}
                </div>
              )}
            </GameCard>

            {/* Siswa Perlu Bimbingan & Pola Kesalahan */}
            <div className="lg:col-span-5 space-y-5">
              <GameCard tint="yellow" padding="md" className="space-y-3.5">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Siswa Perlu Bimbingan Khusus ({dataset.studentsNeedingSupport.length})
                </h3>
                {dataset.studentsNeedingSupport.length === 0 ? (
                  <p className="text-xs text-slate-700 rounded-xl bg-white/80 p-4 border border-amber-200/60">
                    Tidak ada siswa yang berada di bawah KKM pada filter aktif saat ini.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {dataset.studentsNeedingSupport.map((row) => {
                      const diag = studentDiagnoses[row.student.id];
                      const isSelected = selectedDiagStudentId === row.student.id;
                      return (
                        <div
                          key={row.student.id}
                          className="rounded-xl bg-white border border-amber-200/70 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="font-display text-sm font-bold text-slate-900">
                                {row.student.name} ({row.student.classCode})
                              </p>
                              <p className="text-xs text-slate-600">{row.weakestTopic}</p>
                            </div>
                            <span className="font-mono text-base font-bold text-amber-800 tabular-nums">
                              {row.filteredAverageScore ?? '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => handleOpenIndividualReport(row.student.id)}
                              className="text-xs font-bold text-blue-700 hover:underline"
                            >
                              Buka Laporan
                            </button>
                            {diag && (
                              <button
                                type="button"
                                onClick={() => setSelectedDiagStudentId(isSelected ? '' : row.student.id)}
                                aria-expanded={isSelected}
                                className="text-xs font-bold text-purple-700 hover:underline"
                              >
                                {isSelected ? 'Tutup Diagnosis' : 'Lihat Diagnosis Detail'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </GameCard>

              <GameCard tint="white" padding="md" className="space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Pola Kesalahan yang Terdeteksi
                </h3>
                {dataset.errorPatterns.length === 0 ? (
                  <p className="text-xs text-slate-600 rounded-xl bg-slate-50 p-4 border border-slate-200/70">
                    Pola kesalahan siswa akan terangkum otomatis setelah evaluasi selesai dianalisis.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {dataset.errorPatterns.map((ep) => (
                      <div
                        key={ep.type}
                        className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900">{ep.label}</p>
                          <p className="text-[11px] text-slate-600">
                            Terdeteksi pada {ep.affectedStudents} siswa
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-rose-700 tabular-nums">
                          {ep.totalCount} kasus
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </GameCard>

              {/* Akses cepat diagnosis seluruh siswa tersaring */}
              {Object.keys(studentDiagnoses).length > 0 && (
                <GameCard tint="white" padding="md" className="space-y-2.5">
                  <label htmlFor="select-student-diag" className="block font-display text-sm font-bold text-slate-900">
                    Pilih Diagnosis Lengkap Siswa
                  </label>
                  <select
                    id="select-student-diag"
                    value={selectedDiagStudentId}
                    onChange={(e) => setSelectedDiagStudentId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                  >
                    <option value="">-- Pilih siswa --</option>
                    {dataset.filteredStudents
                      .filter((s) => Boolean(studentDiagnoses[s.id]))
                      .map((s) => {
                        const meta = MASTERY_CATEGORY_META[studentDiagnoses[s.id].overallCategory];
                        return (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.classCode}) — {meta.shortLabel}
                          </option>
                        );
                      })}
                  </select>
                </GameCard>
              )}
            </div>
          </div>

          {selectedDiagStudentId && studentDiagnoses[selectedDiagStudentId] && (
            <section aria-label="Detail diagnosis siswa terpilih">
              <LearningDiagnosisCard
                diagnosis={studentDiagnoses[selectedDiagStudentId]}
                viewMode="teacher"
              />
            </section>
          )}

          {activeThresholds && onSaveThresholds && (
            <section aria-label="Konfigurasi ambang batas diagnosis">
              <ThresholdConfigCard
                currentConfig={activeThresholds}
                gradeScope={role === 'admin' ? 0 : Number(primaryClass.replace(/\D/g, '')) || 4}
                onSave={onSaveThresholds}
                actorId={actorId}
              />
            </section>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: BANK SOAL, MATERI PEMBELAJARAN, JADWAL UJIAN & MISI KELAS   */}
      {/* =================================================================== */}
      {activeTab === 'resources' && (
        <div className="space-y-6">
          {/* Bank Soal & Materi Pembelajaran (Langsung dari Database) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bank Soal */}
            <GameCard tint="white" padding="lg" className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Layers className="h-5 w-5 text-amber-600" aria-hidden="true" />
                    Bank Soal ({dataset.filteredQuestions.length})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {publishedQuestionsCount} terbit · {dataset.filteredQuestions.length - publishedQuestionsCount} draf di database
                  </p>
                </div>
                <GameButton variant="warning" size="sm" onClick={() => onNavigate('question-bank')}>
                  Kelola Bank Soal
                </GameButton>
              </div>

              {dataset.filteredQuestions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-600">
                  Belum ada soal tersimpan di database untuk filter kelas/mapel ini. Klik <strong>Kelola Bank Soal</strong> untuk menambah atau mengunggah soal.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dataset.filteredQuestions.slice(0, 6).map((q) => (
                    <div key={q.questionId} className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-amber-800">
                          Kls {q.grade} · {q.chapterTitle} · {q.difficulty}
                        </p>
                        <p className="text-xs font-semibold text-slate-900 line-clamp-2 mt-0.5">
                          {q.question}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          q.published ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {q.published ? 'Terbit' : 'Draf'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </GameCard>

            {/* Materi Pembelajaran */}
            <GameCard tint="white" padding="lg" className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-blue-600" aria-hidden="true" />
                    Materi Pembelajaran ({dataset.filteredMaterials.length})
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {publishedMaterialsCount} terbit · {dataset.filteredMaterials.length - publishedMaterialsCount} draf di database
                  </p>
                </div>
                <GameButton variant="primary" size="sm" onClick={() => onNavigate('material-management')}>
                  Kelola Materi
                </GameButton>
              </div>

              {dataset.filteredMaterials.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-600">
                  Belum ada materi pembelajaran di database untuk filter kelas/mapel ini. Klik <strong>Kelola Materi</strong> untuk menyusun materi baru.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dataset.filteredMaterials.slice(0, 6).map((m) => (
                    <div key={m.materialId} className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-blue-700">
                          Kls {m.grade} · {m.chapterTitle}
                        </p>
                        <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                          {m.subchapterTitle} — {m.title}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          m.published ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {m.published ? 'Terbit' : 'Draf'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </GameCard>
          </div>

          {/* Jadwal Ujian (Live Firestore CRUD) */}
          <TeacherExamScheduleSection
            assignedClasses={dataset.availableClasses.length > 0 ? dataset.availableClasses : assignedClasses}
            schedules={dataset.filteredSchedules}
            onCreateSchedule={onCreateExamSchedule}
            onUpdateStatus={onUpdateExamScheduleStatus}
            onDeleteSchedule={onDeleteExamSchedule}
          />

          {/* Misi Kelas (Live Firestore) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <GameCard tint="purple" padding="md" className="lg:col-span-5 space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-purple-600" aria-hidden="true" />
                Buat Misi Belajar Kelas
              </h3>

              <form onSubmit={handleCreateMission} noValidate className="space-y-3">
                <div>
                  <label htmlFor="teacher-mission-title" className="block text-xs font-bold text-slate-700 mb-1">
                    Judul Misi / Tugas
                  </label>
                  <input
                    id="teacher-mission-title"
                    type="text"
                    value={newTitle}
                    onChange={(e) => {
                      setNewTitle(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="Contoh: Latihan Kuis Pecahan Senilai"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-purple-200 bg-white text-sm text-slate-900"
                  />
                  {formError && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                      {formError}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="teacher-mission-class" className="block text-xs font-bold text-slate-700 mb-1">
                      Kelas Tujuan
                    </label>
                    <select
                      id="teacher-mission-class"
                      value={missionClassCode}
                      onChange={(e) => setMissionClassCode(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-purple-200 bg-white text-sm text-slate-900"
                    >
                      {(dataset.availableClasses.length > 0 ? dataset.availableClasses : assignedClasses).map(
                        (cls) => (
                          <option key={cls} value={cls}>
                            Kelas {cls}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="teacher-mission-subject" className="block text-xs font-bold text-slate-700 mb-1">
                      Mata Pelajaran
                    </label>
                    <select
                      id="teacher-mission-subject"
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-purple-200 bg-white text-sm text-slate-900"
                    >
                      {INITIAL_SUBJECTS.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="teacher-mission-due" className="block text-xs font-bold text-slate-700 mb-1">
                    Tenggat Waktu
                  </label>
                  <input
                    id="teacher-mission-due"
                    type="text"
                    value={newDue}
                    onChange={(e) => setNewDue(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-purple-200 bg-white text-sm text-slate-900"
                  />
                </div>

                <GameButton type="submit" variant="purple" size="sm" fullWidth>
                  Simpan Misi Kelas
                </GameButton>
              </form>
            </GameCard>

            <GameCard tint="white" padding="md" className="lg:col-span-7 space-y-3.5">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Daftar Misi Kelas ({scopedAssignments.length})
              </h3>
              {scopedAssignments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-600">
                  Belum ada misi kelas yang dibuat di database untuk kelas ini.
                </div>
              ) : (
                <div className="space-y-3">
                  {scopedAssignments.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-2"
                    >
                      <div>
                        <p className="text-xs font-semibold text-purple-700">
                          Kelas {item.classCode} · {item.subjectName} · {item.dueLabel}
                        </p>
                        <h4 className="font-display text-sm font-bold text-slate-900 mt-0.5">
                          {item.title}
                        </h4>
                      </div>
                      <ProgressBar
                        value={item.completedCount}
                        max={item.totalStudents}
                        theme="purple"
                        label={`${item.completedCount}/${item.totalStudents} siswa selesai`}
                        height="sm"
                      />
                    </div>
                  ))}
                </div>
              )}
            </GameCard>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: LAPORAN HASIL BELAJAR (INDIVIDUAL & SELURUH KELAS)           */}
      {/* =================================================================== */}
      {activeTab === 'reports' && (
        <TeacherReportsSection
          dataset={dataset}
          filters={filters}
          diagnoses={studentDiagnoses}
          reportMode={reportMode}
          selectedStudentId={
            reportStudentId || (filters.studentId !== 'all' ? filters.studentId : '')
          }
          onChangeReportMode={setReportMode}
          onSelectStudentId={setReportStudentId}
        />
      )}
    </div>
  );
}
