import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  canManageMaterial,
  extractAllowedGradesFromClasses,
  validateLearningMaterialInput,
} from '../core/materialEngine';
import type {
  LearningMaterialInput,
  LearningMaterialRecord,
  SubjectData,
  UserRole,
} from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { SubjectArt, SubjectIcon } from '../components/ui/SubjectArt';

interface MaterialManagementPageProps {
  role: UserRole;
  assignedClasses: string[];
  subjects: SubjectData[];
  materials: LearningMaterialRecord[];
  actorName: string;
  onSaveMaterial: (
    materialId: string | undefined,
    input: LearningMaterialInput
  ) => Promise<{ ok: boolean; message: string }>;
  onTogglePublished: (
    material: LearningMaterialRecord,
    nextPublished: boolean
  ) => Promise<{ ok: boolean; message: string }>;
  onDeleteMaterial: (material: LearningMaterialRecord) => Promise<{ ok: boolean; message: string }>;
  onSeedToFirestore: () => Promise<{ ok: boolean; message: string }>;
  onPreviewMaterial: (material: LearningMaterialRecord) => void;
}

interface MaterialFormState {
  subjectId: string;
  grade: number;
  chapterNumber: number;
  chapterTitle: string;
  subchapterOrder: number;
  subchapterTitle: string;
  title: string;
  explanation: string;
  illustrationKey: string;
  exampleQuestion: string;
  exampleStepsText: string;
  exampleAnswer: string;
  videoUrl: string;
  summaryPointsText: string;
  practicePrompt: string;
  practiceOptionsText: string;
  practiceCorrectIndex: number;
  practiceFeedbackCorrect: string;
  practiceFeedbackRetry: string;
  allowedClassCodesText: string;
  published: boolean;
}

function buildEmptyForm(defaultSubjectId: string, defaultGrade: number): MaterialFormState {
  return {
    subjectId: defaultSubjectId,
    grade: defaultGrade,
    chapterNumber: 1,
    chapterTitle: '',
    subchapterOrder: 1,
    subchapterTitle: '',
    title: '',
    explanation: '',
    illustrationKey: defaultSubjectId,
    exampleQuestion: '',
    exampleStepsText: '',
    exampleAnswer: '',
    videoUrl: '',
    summaryPointsText: '',
    practicePrompt: '',
    practiceOptionsText: '',
    practiceCorrectIndex: 0,
    practiceFeedbackCorrect: 'Hebat! Jawabanmu tepat dan kamu memahami materi ini dengan baik.',
    practiceFeedbackRetry: 'Belum tepat, yuk baca kembali langkah contoh soalnya lalu coba lagi!',
    allowedClassCodesText: '',
    published: true,
  };
}

function recordToForm(record: LearningMaterialRecord): MaterialFormState {
  return {
    subjectId: record.subjectId,
    grade: record.grade,
    chapterNumber: record.chapterNumber,
    chapterTitle: record.chapterTitle,
    subchapterOrder: record.subchapterOrder,
    subchapterTitle: record.subchapterTitle,
    title: record.title,
    explanation: record.explanation,
    illustrationKey: record.illustrationKey || record.subjectId,
    exampleQuestion: record.exampleQuestion,
    exampleStepsText: record.exampleSteps.join('\n'),
    exampleAnswer: record.exampleAnswer,
    videoUrl: record.videoUrl,
    summaryPointsText: record.summaryPoints.join('\n'),
    practicePrompt: record.practicePrompt,
    practiceOptionsText: record.practiceOptions.join('\n'),
    practiceCorrectIndex: record.practiceCorrectIndex,
    practiceFeedbackCorrect: record.practiceFeedbackCorrect,
    practiceFeedbackRetry: record.practiceFeedbackRetry,
    allowedClassCodesText: record.allowedClassCodes.join(', '),
    published: record.published,
  };
}

function formToInput(form: MaterialFormState): LearningMaterialInput {
  const exampleSteps = form.exampleStepsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const summaryPoints = form.summaryPointsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const practiceOptions = form.practiceOptionsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const allowedClassCodes = form.allowedClassCodesText
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);

  return {
    subjectId: form.subjectId,
    grade: Number(form.grade),
    chapterNumber: Number(form.chapterNumber),
    chapterTitle: form.chapterTitle.trim(),
    subchapterOrder: Number(form.subchapterOrder),
    subchapterTitle: form.subchapterTitle.trim(),
    title: form.title.trim(),
    explanation: form.explanation.trim(),
    illustrationKey: form.illustrationKey || form.subjectId,
    exampleQuestion: form.exampleQuestion.trim(),
    exampleSteps,
    exampleAnswer: form.exampleAnswer.trim(),
    videoUrl: form.videoUrl.trim(),
    summaryPoints,
    practicePrompt: form.practicePrompt.trim(),
    practiceOptions,
    practiceCorrectIndex: Number(form.practiceCorrectIndex),
    practiceFeedbackCorrect: form.practiceFeedbackCorrect.trim(),
    practiceFeedbackRetry: form.practiceFeedbackRetry.trim(),
    allowedClassCodes,
    published: form.published,
  };
}

export function MaterialManagementPage({
  role,
  assignedClasses,
  subjects,
  materials,
  actorName,
  onSaveMaterial,
  onTogglePublished,
  onDeleteMaterial,
  onSeedToFirestore,
  onPreviewMaterial,
}: MaterialManagementPageProps) {
  const allowedGrades = useMemo(() => {
    if (role === 'admin') return [1, 2, 3, 4, 5, 6];
    const teacherGrades = extractAllowedGradesFromClasses(assignedClasses);
    return teacherGrades.length > 0 ? teacherGrades : [4];
  }, [role, assignedClasses]);

  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>(
    role === 'teacher' && allowedGrades.length === 1 ? allowedGrades[0] : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showEditor, setShowEditor] = useState(false);
  const [editingMaterialId, setEditingMaterialId] = useState<string | undefined>(undefined);
  const [formState, setFormState] = useState<MaterialFormState>(() =>
    buildEmptyForm(subjects[0]?.id ?? 'matematika', allowedGrades[0] ?? 3)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectData>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const manageableMaterials = useMemo(
    () => materials.filter((m) => canManageMaterial(role, m.grade, assignedClasses)),
    [materials, role, assignedClasses]
  );

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return manageableMaterials
      .filter((m) => {
        if (subjectFilter !== 'all' && m.subjectId !== subjectFilter) return false;
        if (gradeFilter !== 'all' && m.grade !== gradeFilter) return false;
        if (statusFilter === 'published' && !m.published) return false;
        if (statusFilter === 'draft' && m.published) return false;
        if (q) {
          const hay = `${m.title} ${m.chapterTitle} ${m.subchapterTitle} ${subjectMap.get(m.subjectId)?.name ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.subjectId !== b.subjectId) return a.subjectId.localeCompare(b.subjectId);
        if (a.chapterNumber !== b.chapterNumber) return a.chapterNumber - b.chapterNumber;
        return a.subchapterOrder - b.subchapterOrder;
      });
  }, [manageableMaterials, subjectFilter, gradeFilter, statusFilter, searchQuery, subjectMap]);

  const publishedCount = manageableMaterials.filter((m) => m.published).length;
  const draftCount = manageableMaterials.length - publishedCount;

  const openCreateModal = () => {
    const defaultSubj = subjectFilter !== 'all' ? subjectFilter : subjects[0]?.id ?? 'matematika';
    const defaultGrade = gradeFilter !== 'all' ? gradeFilter : allowedGrades[0] ?? 3;
    setEditingMaterialId(undefined);
    setFormState(buildEmptyForm(defaultSubj, defaultGrade));
    setFieldErrors({});
    setShowEditor(true);
  };

  const openEditModal = (material: LearningMaterialRecord) => {
    setEditingMaterialId(material.materialId);
    setFormState(recordToForm(material));
    setFieldErrors({});
    setShowEditor(true);
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    const input = formToInput(formState);
    const validation = validateLearningMaterialInput(input);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }
    if (!canManageMaterial(role, input.grade, assignedClasses)) {
      setFieldErrors({
        grade: `Kamu hanya memiliki izin mengelola materi untuk Kelas ${allowedGrades.join(', ')}.`,
      });
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setStatusBanner(null);
    try {
      const res = await onSaveMaterial(editingMaterialId, input);
      setStatusBanner({ ok: res.ok, text: res.message });
      if (res.ok) {
        setShowEditor(false);
        setEditingMaterialId(undefined);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (material: LearningMaterialRecord) => {
    setBusyId(material.materialId);
    setStatusBanner(null);
    try {
      const res = await onTogglePublished(material, !material.published);
      setStatusBanner({ ok: res.ok, text: res.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (material: LearningMaterialRecord) => {
    setBusyId(material.materialId);
    setStatusBanner(null);
    try {
      const res = await onDeleteMaterial(material);
      setStatusBanner({ ok: res.ok, text: res.message });
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedCloud = async () => {
    setSeeding(true);
    setStatusBanner(null);
    try {
      const res = await onSeedToFirestore();
      setStatusBanner({ ok: res.ok, text: res.message });
    } finally {
      setSeeding(false);
    }
  };

  const parsedPracticeOptions = formState.practiceOptionsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6 animate-pop-in">
      {/* Header & Role Scope */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-indigo-700 flex items-center gap-1.5">
            <Layers className="h-4 w-4" aria-hidden="true" />
            Manajemen Mata Pelajaran & Materi SD ·{' '}
            {role === 'admin'
              ? 'Akses Admin (Kelas 1–6)'
              : `Akses Guru (Kelas ${allowedGrades.join(', ')} · ${assignedClasses.join(', ')})`}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
            Kelola Materi Pembelajaran
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Tambah, edit, hapus, dan publikasikan submateri lengkap (penjelasan, ilustrasi 3D, contoh soal, video, ringkasan, dan latihan pemahaman) ke Firebase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <GameButton
            variant="secondary"
            size="sm"
            disabled={seeding}
            onClick={handleSeedCloud}
          >
            <CloudUpload className="h-4 w-4" aria-hidden="true" />
            {seeding ? 'Menyinkronkan...' : 'Sinkronkan Katalog ke Firebase'}
          </GameButton>
          <GameButton variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Materi Baru
          </GameButton>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusBanner && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm font-semibold flex items-center justify-between gap-3 ${
            statusBanner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            aria-label="Tutup pemberitahuan"
            onClick={() => setStatusBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GameCard tint="blue" padding="md">
          <p className="text-xs font-semibold text-blue-700 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Total Materi dalam Cakupan
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {manageableMaterials.length}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Jenjang Kelas {allowedGrades.join(', ')} SD
          </p>
        </GameCard>

        <GameCard tint="green" padding="md">
          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Dipublikasikan
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {publishedCount}
          </p>
          <p className="text-xs text-slate-600 mt-1">Aktif dilihat siswa sesuai kelas</p>
        </GameCard>

        <GameCard tint="yellow" padding="md">
          <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
            <FileText className="h-4 w-4" aria-hidden="true" />
            Mode Draf
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {draftCount}
          </p>
          <p className="text-xs text-slate-600 mt-1">Tersembunyi dari siswa</p>
        </GameCard>

        <GameCard tint="purple" padding="md">
          <p className="text-xs font-semibold text-purple-700 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Mata Pelajaran SD
          </p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {subjects.length}
          </p>
          <p className="text-xs text-slate-600 mt-1">Kurikulum Kelas 1–6 terstruktur</p>
        </GameCard>
      </section>

      {/* Filter Bar */}
      <GameCard tint="white" padding="md" className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <Filter className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Filter Daftar Materi
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="cms-filter-subject" className="block text-xs font-bold text-slate-600 mb-1">
              Mata Pelajaran
            </label>
            <select
              id="cms-filter-subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              <option value="all">Semua Mata Pelajaran (8)</option>
              {subjects.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cms-filter-grade" className="block text-xs font-bold text-slate-600 mb-1">
              Jenjang Kelas
            </label>
            <select
              id="cms-filter-grade"
              value={gradeFilter}
              onChange={(e) =>
                setGradeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              {allowedGrades.length > 1 && <option value="all">Semua Kelas ({allowedGrades.join(', ')})</option>}
              {allowedGrades.map((g) => (
                <option key={g} value={g}>
                  Kelas {g} SD
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cms-filter-status" className="block text-xs font-bold text-slate-600 mb-1">
              Status Publikasi
            </label>
            <select
              id="cms-filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              <option value="all">Semua Status</option>
              <option value="published">Dipublikasikan</option>
              <option value="draft">Draf</option>
            </select>
          </div>

          <div>
            <label htmlFor="cms-filter-search" className="block text-xs font-bold text-slate-600 mb-1">
              Cari Judul / Submateri
            </label>
            <div className="relative">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="cms-filter-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="misal: Pecahan, Bangun Datar..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-100"
              />
            </div>
          </div>
        </div>
      </GameCard>

      {/* Create / Edit Material Form Panel */}
      {showEditor && (
        <GameCard tint="sky" padding="lg" className="space-y-5 border-2 border-blue-200">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                {editingMaterialId ? 'Edit Materi Pembelajaran' : 'Tambah Materi Pembelajaran Baru'}
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                {editingMaterialId ? formState.title || 'Ubah Detail Materi' : 'Susun Submateri SD Interaktif'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Penyusun: <strong>{actorName}</strong> · Seluruh komponen akan tersimpan permanen di Firebase Cloud Firestore.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              aria-label="Tutup formulir materi"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmitForm} noValidate className="space-y-5">
            {/* 1. Struktur Kurikulum */}
            <div className="rounded-2xl bg-white p-4 border border-blue-100 space-y-3.5">
              <h4 className="font-display text-base font-bold text-slate-900">
                1. Mata Pelajaran, Kelas, Bab & Submateri
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="mat-subject" className="block text-xs font-bold text-slate-700 mb-1">
                    Mata Pelajaran
                  </label>
                  <select
                    id="mat-subject"
                    value={formState.subjectId}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        subjectId: e.target.value,
                        illustrationKey: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  >
                    {subjects.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        {subj.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.subjectId && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.subjectId}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="mat-grade" className="block text-xs font-bold text-slate-700 mb-1">
                    Jenjang Kelas
                  </label>
                  <select
                    id="mat-grade"
                    value={formState.grade}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, grade: Number(e.target.value) }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  >
                    {allowedGrades.map((g) => (
                      <option key={g} value={g}>
                        Kelas {g} SD
                      </option>
                    ))}
                  </select>
                  {fieldErrors.grade && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.grade}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="mat-chap-num" className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Bab (Chapter)
                  </label>
                  <input
                    id="mat-chap-num"
                    type="number"
                    min={1}
                    max={20}
                    value={formState.chapterNumber}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, chapterNumber: Number(e.target.value) || 1 }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.chapterNumber && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.chapterNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="mat-sub-order" className="block text-xs font-bold text-slate-700 mb-1">
                    Urutan Submateri
                  </label>
                  <input
                    id="mat-sub-order"
                    type="number"
                    min={1}
                    max={30}
                    value={formState.subchapterOrder}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, subchapterOrder: Number(e.target.value) || 1 }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.subchapterOrder && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.subchapterOrder}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-chap-title" className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Bab (Chapter)
                  </label>
                  <input
                    id="mat-chap-title"
                    type="text"
                    value={formState.chapterTitle}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, chapterTitle: e.target.value }))
                    }
                    placeholder="contoh: Bilangan & Operasi Hitung"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.chapterTitle && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.chapterTitle}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="mat-sub-title" className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Submateri (Subchapter)
                  </label>
                  <input
                    id="mat-sub-title"
                    type="text"
                    value={formState.subchapterTitle}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, subchapterTitle: e.target.value }))
                    }
                    placeholder="contoh: Pecahan, Bangun Datar, Perkalian"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.subchapterTitle && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.subchapterTitle}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Judul, Penjelasan, Ilustrasi & Video */}
            <div className="rounded-2xl bg-white p-4 border border-blue-100 space-y-3.5">
              <h4 className="font-display text-base font-bold text-slate-900">
                2. Judul, Penjelasan, Ilustrasi 3D & Video
              </h4>

              <div>
                <label htmlFor="mat-title" className="block text-xs font-bold text-slate-700 mb-1">
                  Judul Materi
                </label>
                <input
                  id="mat-title"
                  type="text"
                  value={formState.title}
                  onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="contoh: Mengenal Pecahan Sederhana dengan Potongan Kue"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
                {fieldErrors.title && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="mat-explanation" className="block text-xs font-bold text-slate-700 mb-1">
                  Penjelasan Materi (Ramah Anak)
                </label>
                <textarea
                  id="mat-explanation"
                  rows={4}
                  value={formState.explanation}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, explanation: e.target.value }))
                  }
                  placeholder="Tulis penjelasan konsep dengan bahasa sederhana dan contoh sehari-hari..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
                {fieldErrors.explanation && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.explanation}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-illustration" className="block text-xs font-bold text-slate-700 mb-1">
                    Ilustrasi 3D Pulau Materi
                  </label>
                  <select
                    id="mat-illustration"
                    value={formState.illustrationKey}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, illustrationKey: e.target.value }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  >
                    {subjects.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        Ilustrasi 3D · {subj.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="mat-video" className="block text-xs font-bold text-slate-700 mb-1">
                    Tautan Video Pembelajaran (Opsional, HTTPS / YouTube)
                  </label>
                  <input
                    id="mat-video"
                    type="url"
                    value={formState.videoUrl}
                    onChange={(e) => setFormState((prev) => ({ ...prev, videoUrl: e.target.value }))}
                    placeholder="https://www.youtube.com/watch?v=... (kosongkan jika tidak ada)"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.videoUrl && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.videoUrl}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Contoh Soal & Ringkasan */}
            <div className="rounded-2xl bg-white p-4 border border-blue-100 space-y-3.5">
              <h4 className="font-display text-base font-bold text-slate-900">
                3. Contoh Soal & Ringkasan
              </h4>

              <div>
                <label htmlFor="mat-ex-q" className="block text-xs font-bold text-slate-700 mb-1">
                  Contoh Soal
                </label>
                <input
                  id="mat-ex-q"
                  type="text"
                  value={formState.exampleQuestion}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, exampleQuestion: e.target.value }))
                  }
                  placeholder="contoh: Ibu memotong 1 kue menjadi 4 bagian sama besar. 1 potong dimakan Sari. Berapa pecahan kue yang dimakan?"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
                {fieldErrors.exampleQuestion && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.exampleQuestion}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-ex-steps" className="block text-xs font-bold text-slate-700 mb-1">
                    Langkah Penyelesaian (1 baris = 1 langkah)
                  </label>
                  <textarea
                    id="mat-ex-steps"
                    rows={3}
                    value={formState.exampleStepsText}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, exampleStepsText: e.target.value }))
                    }
                    placeholder={'Hitung total seluruh potongan kue = 4 (penyebut).\nHitung potongan yang dimakan = 1 (pembilang).\nTulis pecahan = 1/4.'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.exampleSteps && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.exampleSteps}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="mat-summary" className="block text-xs font-bold text-slate-700 mb-1">
                    Poin Ringkasan Materi (1 baris = 1 poin)
                  </label>
                  <textarea
                    id="mat-summary"
                    rows={3}
                    value={formState.summaryPointsText}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, summaryPointsText: e.target.value }))
                    }
                    placeholder={'Pecahan menunjukkan bagian dari keseluruhan.\nAngka atas disebut pembilang, angka bawah disebut penyebut.'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.summaryPoints && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.summaryPoints}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="mat-ex-ans" className="block text-xs font-bold text-slate-700 mb-1">
                  Jawaban Akhir Contoh Soal
                </label>
                <input
                  id="mat-ex-ans"
                  type="text"
                  value={formState.exampleAnswer}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, exampleAnswer: e.target.value }))
                  }
                  placeholder="contoh: 1/4 bagian kue"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
                {fieldErrors.exampleAnswer && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.exampleAnswer}
                  </p>
                )}
              </div>
            </div>

            {/* 4. Latihan Pemahaman Interaktif */}
            <div className="rounded-2xl bg-white p-4 border border-blue-100 space-y-3.5">
              <h4 className="font-display text-base font-bold text-slate-900">
                4. Latihan Pemahaman Interaktif
              </h4>

              <div>
                <label htmlFor="mat-practice-prompt" className="block text-xs font-bold text-slate-700 mb-1">
                  Pertanyaan Latihan Pemahaman
                </label>
                <input
                  id="mat-practice-prompt"
                  type="text"
                  value={formState.practicePrompt}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, practicePrompt: e.target.value }))
                  }
                  placeholder="contoh: Sebuah pizza dipotong 8 sama besar. 3 potong dimakan. Pecahan pizza yang dimakan adalah..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
                {fieldErrors.practicePrompt && (
                  <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.practicePrompt}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-practice-opts" className="block text-xs font-bold text-slate-700 mb-1">
                    Pilihan Jawaban (1 baris = 1 pilihan, 2–6 pilihan)
                  </label>
                  <textarea
                    id="mat-practice-opts"
                    rows={4}
                    value={formState.practiceOptionsText}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, practiceOptionsText: e.target.value }))
                    }
                    placeholder={'3/8\n8/3\n5/8\n3/5'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                  {fieldErrors.practiceOptions && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                      {fieldErrors.practiceOptions}
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label htmlFor="mat-practice-correct" className="block text-xs font-bold text-slate-700 mb-1">
                      Jawaban Benar
                    </label>
                    <select
                      id="mat-practice-correct"
                      value={formState.practiceCorrectIndex}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          practiceCorrectIndex: Number(e.target.value),
                        }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                    >
                      {(parsedPracticeOptions.length > 0 ? parsedPracticeOptions : ['Pilihan 1', 'Pilihan 2']).map(
                        (opt, idx) => (
                          <option key={`${idx}-${opt}`} value={idx}>
                            Pilihan {idx + 1}: {opt}
                          </option>
                        )
                      )}
                    </select>
                    {fieldErrors.practiceCorrectIndex && (
                      <p role="alert" className="text-xs font-semibold text-rose-600 mt-1">
                        {fieldErrors.practiceCorrectIndex}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="mat-fb-ok" className="block text-xs font-bold text-slate-700 mb-1">
                      Pesan Jika Benar
                    </label>
                    <input
                      id="mat-fb-ok"
                      type="text"
                      value={formState.practiceFeedbackCorrect}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, practiceFeedbackCorrect: e.target.value }))
                      }
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="mat-fb-retry" className="block text-xs font-bold text-slate-700 mb-1">
                      Pesan Jika Belum Tepat
                    </label>
                    <input
                      id="mat-fb-retry"
                      type="text"
                      value={formState.practiceFeedbackRetry}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, practiceFeedbackRetry: e.target.value }))
                      }
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Akses Kelas & Status Publikasi */}
            <div className="rounded-2xl bg-white p-4 border border-blue-100 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label htmlFor="mat-class-codes" className="block text-xs font-bold text-slate-700 mb-1">
                  Batasi ke Rombel Tertentu (Opsional, pisah koma)
                </label>
                <input
                  id="mat-class-codes"
                  type="text"
                  value={formState.allowedClassCodesText}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      allowedClassCodesText: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder={`Kosongkan = Semua Kelas ${formState.grade} (misal: ${formState.grade}A, ${formState.grade}B)`}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono text-slate-900"
                />
              </div>

              <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.published}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, published: e.target.checked }))
                  }
                  className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm font-semibold text-slate-800">
                  Publikasikan langsung ke siswa Kelas {formState.grade} SD
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <GameButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowEditor(false)}
              >
                Batal
              </GameButton>
              <GameButton type="submit" variant="primary" size="sm" disabled={saving}>
                {saving
                  ? 'Menyimpan ke Firebase...'
                  : editingMaterialId
                    ? 'Simpan Perubahan Materi'
                    : 'Simpan & Tambah Materi'}
              </GameButton>
            </div>
          </form>
        </GameCard>
      )}

      {/* Material List */}
      <section aria-label="Daftar Materi Pembelajaran" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900">
            Daftar Materi ({filteredMaterials.length})
          </h3>
          <p className="text-xs text-slate-500">
            Urut berdasarkan Kelas · Mata Pelajaran · Bab · Submateri
          </p>
        </div>

        {filteredMaterials.length === 0 ? (
          <GameCard tint="white" padding="lg" className="text-center space-y-3">
            <p className="font-display text-lg font-bold text-slate-800">
              Belum ada materi yang cocok dengan filter ini
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Ubah filter pencarian di atas atau klik tombol &ldquo;Tambah Materi Baru&rdquo; untuk menyusun submateri baru bagi siswamu.
            </p>
            <div className="pt-1">
              <GameButton variant="primary" size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Materi Pertama
              </GameButton>
            </div>
          </GameCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMaterials.map((material) => {
              const subj = subjectMap.get(material.subjectId);
              const isBusy = busyId === material.materialId;
              const isConfirmingDelete = confirmDeleteId === material.materialId;

              return (
                <GameCard
                  key={material.materialId}
                  tint="white"
                  padding="md"
                  className="flex flex-col justify-between gap-4 border border-slate-200/80"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden shrink-0 border border-slate-100">
                      <SubjectArt
                        subjectId={material.illustrationKey || material.subjectId}
                        title={material.subchapterTitle}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="inline-flex items-center gap-1 text-blue-700">
                          <SubjectIcon
                            icon={subj?.icon}
                            subjectId={material.subjectId}
                            className="h-3.5 w-3.5"
                          />
                          {subj?.name ?? material.subjectId}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-indigo-700">Kelas {material.grade}</span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={
                            material.published ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {material.published ? 'Dipublikasikan' : 'Draf'}
                        </span>
                      </div>

                      <h4 className="font-display text-base font-bold text-slate-900 leading-snug">
                        {material.subchapterTitle} — {material.title}
                      </h4>

                      <p className="text-xs text-slate-600">
                        Bab {material.chapterNumber}: {material.chapterTitle} · Urutan #{material.subchapterOrder}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-0.5">
                        <span>
                          Akses:{' '}
                          <strong className="text-slate-700">
                            {material.allowedClassCodes.length > 0
                              ? `Kelas ${material.allowedClassCodes.join(', ')}`
                              : `Semua Kelas ${material.grade}`}
                          </strong>
                        </span>
                        {material.videoUrl && (
                          <span className="inline-flex items-center gap-1 text-purple-700 font-semibold">
                            <Video className="h-3.5 w-3.5" aria-hidden="true" />
                            Ada Video
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <GameButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onPreviewMaterial(material)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Pratinjau
                      </GameButton>
                      <GameButton
                        variant={material.published ? 'warning' : 'success'}
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleToggleStatus(material)}
                      >
                        {material.published ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            Jadikan Draf
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Publikasikan
                          </>
                        )}
                      </GameButton>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(material)}
                        aria-label={`Edit materi ${material.subchapterTitle}`}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100 inline-flex items-center gap-1"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmDelete(material)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(material.materialId)}
                          aria-label={`Hapus materi ${material.subchapterTitle}`}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 inline-flex items-center gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </GameCard>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
