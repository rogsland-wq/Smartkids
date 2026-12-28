import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flag,
  Image as ImageIcon,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from '../../core/assessmentEngine';
import {
  attachDuplicateChecks,
  draftToQuestionInput,
  formatFileSize,
  hasValidAnswerKeyForDraft,
  validateDraftForQuestionBank,
} from '../../core/questionImportEngine';
import {
  downloadArchivedQuestionFile,
  isCloudImageReference,
  questionUploadService,
} from '../../services/questionUploadService';
import { QuestionImagePreview } from './QuestionImagePreview';
import type {
  AssessmentDifficulty,
  AssessmentQuestionInput,
  AssessmentQuestionRecord,
  AssessmentQuestionType,
  ExtractedEmbeddedImage,
  QuestionImportDraft,
  SubjectData,
  UploadedFileRecord,
  UploadProgressState,
} from '../../types/app';
import { GameButton } from '../ui/GameButton';
import { GameCard } from '../ui/GameCard';

interface QuestionFileImportPanelProps {
  allowedGrades: number[];
  defaultGrade?: number;
  linkedChildGrade?: number;
  linkedChildName?: string;
  subjects: SubjectData[];
  existingQuestions: AssessmentQuestionRecord[];
  uploadedFiles: UploadedFileRecord[];
  actorUid: string;
  actorName: string;
  onSaveQuestion: (params: {
    questionId?: string;
    input: AssessmentQuestionInput;
  }) => Promise<{ ok: boolean; message: string }>;
  onSaveUploadedFile?: (
    record: UploadedFileRecord
  ) => Promise<{ ok: boolean; syncedToCloud?: boolean; message: string }>;
  onDeleteUploadedFile?: (fileId: string) => Promise<{ ok: boolean; message: string }>;
  onImportCompleted?: (savedCount: number) => void;
}

const SUPPORTED_BADGES = ['PDF', 'DOCX', 'DOC', 'JPG', 'JPEG', 'PNG', 'WEBP', 'XLSX', 'PPTX'] as const;

const PIPELINE_STEPS: Array<{ key: string; label: string }> = [
  { key: 'read', label: 'Membaca dokumen' },
  { key: 'text', label: 'Mengekstrak teks' },
  { key: 'detect', label: 'Mendeteksi gambar' },
  { key: 'match', label: 'Mencocokkan gambar dengan soal' },
  { key: 'validate', label: 'Memvalidasi hasil' },
  { key: 'save', label: 'Menyimpan ke database' },
];

function getPipelineStepStatus(
  stepIdx: number,
  phase: UploadProgressState['phase']
): 'done' | 'active' | 'pending' | 'error' {
  const orderMap: Record<UploadProgressState['phase'], number> = {
    idle: -1,
    validating: 0,
    uploading_storage: 0,
    extracting: 1,
    detecting_images: 2,
    matching_ai: 3,
    validating_ai: 4,
    ready: 5, // steps 0..4 done, step 5 ready/pending save
    publishing: 5,
    done: 6,
    error: -2,
  };
  const current = orderMap[phase] ?? -1;
  if (phase === 'error') return stepIdx === 0 ? 'error' : 'pending';
  if (phase === 'ready') return stepIdx < 5 ? 'done' : 'pending';
  if (phase === 'done') return 'done';
  if (current < 0) return 'pending';
  if (stepIdx < current) return 'done';
  if (stepIdx === current) return 'active';
  return 'pending';
}

const EDITABLE_IMPORT_TYPES: AssessmentQuestionType[] = [
  'multiple-choice',
  'complex-multiple-choice',
  'true-false',
  'short-answer',
  'essay',
  'image-based',
  'story-problem',
];

function formatShortDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '-';
  }
}

export function QuestionFileImportPanel({
  allowedGrades,
  defaultGrade,
  linkedChildGrade,
  linkedChildName,
  subjects,
  existingQuestions,
  uploadedFiles,
  actorUid,
  actorName,
  onSaveQuestion,
  onSaveUploadedFile,
  onDeleteUploadedFile,
  onImportCompleted,
}: QuestionFileImportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const userChangedGradeRef = useRef(false);

  const [targetSubjectId, setTargetSubjectId] = useState<string>(subjects[0]?.id ?? 'matematika');
  const [targetGrade, setTargetGrade] = useState<number>(defaultGrade ?? allowedGrades[0] ?? 4);
  const [targetChapter, setTargetChapter] = useState<string>('Bab 1: Pemahaman Konsep');

  useEffect(() => {
    if (
      !userChangedGradeRef.current &&
      typeof defaultGrade === 'number' &&
      allowedGrades.includes(defaultGrade)
    ) {
      setTargetGrade(defaultGrade);
    }
  }, [defaultGrade, allowedGrades]);

  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<UploadProgressState>({
    phase: 'idle',
    percent: 0,
    label: '',
  });
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);

  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [lastProcessedFile, setLastProcessedFile] = useState<File | null>(null);
  const [aiVisionStatus, setAiVisionStatus] = useState<'ok' | 'fallback' | 'skipped' | null>(null);
  const [moveTargetByDraftId, setMoveTargetByDraftId] = useState<Record<string, number>>({});
  const [currentFileRecord, setCurrentFileRecord] = useState<UploadedFileRecord | null>(null);
  const [extractedTextPreview, setExtractedTextPreview] = useState('');
  const [showTextPreview, setShowTextPreview] = useState(false);
  const [embeddedImages, setEmbeddedImages] = useState<ExtractedEmbeddedImage[]>([]);
  const [drafts, setDrafts] = useState<QuestionImportDraft[]>([]);

  const [uploadingImageForDraftId, setUploadingImageForDraftId] = useState<string | null>(null);
  const [draftImageProgress, setDraftImageProgress] = useState<number>(0);
  const [draftImageError, setDraftImageError] = useState<Record<string, string>>({});
  const [assignEmbeddedTargetIdx, setAssignEmbeddedTargetIdx] = useState<number>(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  // Clean up object URLs on unmount or replacement
  useEffect(() => {
    return () => {
      for (const img of embeddedImages) {
        try {
          URL.revokeObjectURL(img.previewUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [embeddedImages]);

  // Re-run duplicate detection live whenever drafts or existing Bank Soal changes
  const checkedDrafts = useMemo(
    () => attachDuplicateChecks(drafts, existingQuestions),
    [drafts, existingQuestions]
  );

  // Per-draft validation map
  const validationMap = useMemo(() => {
    const map: Record<string, { valid: boolean; errors: string[] }> = {};
    for (const d of checkedDrafts) {
      map[d.draftId] = validateDraftForQuestionBank(d, allowedGrades);
    }
    return map;
  }, [checkedDrafts, allowedGrades]);

  const selectedCount = useMemo(
    () => checkedDrafts.filter((d) => d.selectedForPublish).length,
    [checkedDrafts]
  );

  const validSelectedCount = useMemo(
    () =>
      checkedDrafts.filter(
        (d) => d.selectedForPublish && validationMap[d.draftId]?.valid
      ).length,
    [checkedDrafts, validationMap]
  );

  const duplicateCount = useMemo(
    () => checkedDrafts.filter((d) => Boolean(d.duplicateReason)).length,
    [checkedDrafts]
  );

  const processSelectedFile = async (file: File, useAiVision = true) => {
    setErrorMessage('');
    setStatusMessage('');
    setWarnings([]);
    setAiVisionStatus(null);
    setLastProcessedFile(file);

    try {
      const result = await questionUploadService.uploadAndExtractQuestionFile({
        file,
        subjectId: targetSubjectId,
        grade: targetGrade,
        chapterTitle: targetChapter,
        ownerUid: actorUid,
        ownerName: actorName,
        useAiVision,
        onProgress: (state) => setProgress(state),
      });

      // Persist file metadata to Cloud Firestore so it syncs across devices
      if (onSaveUploadedFile) {
        const cloudMeta = await onSaveUploadedFile(result.fileRecord);
        if (!cloudMeta.ok) {
          setWarnings((prev) => [...prev, cloudMeta.message]);
        }
      }

      setCurrentFileRecord(result.fileRecord);
      setExtractedTextPreview(result.extractedTextPreview);
      setEmbeddedImages(result.embeddedImages);
      setDrafts(result.drafts);
      setWarnings(result.warnings);
      setAiVisionStatus(result.aiVisionStatus);
      setAssignEmbeddedTargetIdx(0);
      setMoveTargetByDraftId({});
      setStagedFile(null);

      const autoImgCount = result.drafts.filter((d) => Boolean(d.imageKey)).length;
      const reviewImgCount = result.drafts.filter((d) => d.imageMatchStatus === 'needs_review').length;
      setStatusMessage(
        `Dokumen "${file.name}" (${formatFileSize(file.size)}) berhasil diproses: ${
          result.drafts.length
        } soal ditemukan, ${autoImgCount} gambar terpasang otomatis${
          reviewImgCount > 0 ? ` (${reviewImgCount} perlu verifikasi)` : ''
        }. Periksa preview di bawah sebelum menyimpan ke Firebase.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengunggah atau mengekstrak file soal.';
      setProgress({
        phase: 'error',
        percent: 0,
        label: 'Upload gagal',
        detail: msg,
      });
      setErrorMessage(msg);
    }
  };

  const handleStageFile = (file: File) => {
    setErrorMessage('');
    setStatusMessage('');
    setWarnings([]);
    setStagedFile(file);
    setProgress({ phase: 'idle', percent: 0, label: '' });
  };

  const handleFileInputChange = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    handleStageFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleStageFile(file);
    }
  };

  const updateDraft = (draftId: string, updater: (prev: QuestionImportDraft) => QuestionImportDraft) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.draftId !== draftId) return d;
        const next = updater(d);
        const hasKey = hasValidAnswerKeyForDraft(next);
        return {
          ...next,
          hasAnswerKey: hasKey,
          needsKeyReview: !hasKey,
        };
      })
    );
  };

  const handleDraftTypeChange = (draftId: string, nextType: AssessmentQuestionType) => {
    updateDraft(draftId, (d) => {
      const needsOptions =
        nextType === 'multiple-choice' ||
        nextType === 'complex-multiple-choice' ||
        nextType === 'image-based' ||
        nextType === 'story-problem';
      const nextOptions = needsOptions
        ? d.options.length >= 2
          ? d.options
          : ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D']
        : [];
      let nextKey = d.answerKey;
      if (nextType === 'multiple-choice' || nextType === 'image-based' || nextType === 'story-problem') {
        nextKey = { correctIndex: 0 };
      } else if (nextType === 'complex-multiple-choice') {
        nextKey = { correctIndices: [0, 1] };
      } else if (nextType === 'true-false') {
        nextKey = { correctBoolean: true };
      } else if (nextType === 'short-answer') {
        nextKey = { acceptedAnswers: [] };
      } else if (nextType === 'essay') {
        nextKey = { essayKeywords: [], sampleEssayAnswer: '' };
      }
      return {
        ...d,
        type: nextType,
        options: nextOptions,
        answerKey: nextKey,
      };
    });
  };

  const handleUploadImageForDraft = async (draftId: string, file: File) => {
    setDraftImageError((prev) => ({ ...prev, [draftId]: '' }));
    setUploadingImageForDraftId(draftId);
    setDraftImageProgress(10);
    try {
      const uploaded = await questionUploadService.uploadQuestionImage({
        file,
        onProgress: (pct) => setDraftImageProgress(pct),
      });
      updateDraft(draftId, (d) => ({
        ...d,
        imageKey: uploaded.downloadUrl,
        autoAttachedImage: false,
        imageSource: 'manual_upload',
        imageMatchStatus: 'manual',
        imageConfidence: 1,
        imageMatchReason: `Dipasang manual dari "${file.name}".`,
        needsImageReview: false,
      }));
      setStatusMessage(`Gambar "${file.name}" berhasil disimpan ke cloud dan dipasang ke draf soal.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah gambar soal.';
      setDraftImageError((prev) => ({ ...prev, [draftId]: msg }));
    } finally {
      setUploadingImageForDraftId(null);
      setDraftImageProgress(0);
    }
  };

  const handleMoveImageToDraft = (fromDraftId: string, targetIdx: number) => {
    const source = drafts.find((d) => d.draftId === fromDraftId);
    const target = drafts[targetIdx];
    if (!source || !target || !source.imageKey || source.draftId === target.draftId) return;

    setDrafts((prev) =>
      prev.map((d) => {
        if (d.draftId === fromDraftId) {
          return {
            ...d,
            imageKey: '',
            autoAttachedImage: false,
            matchedImageToken: undefined,
            imageSource: 'none',
            imageMatchStatus: undefined,
            imageConfidence: undefined,
            imageMatchReason: undefined,
            needsImageReview: false,
          };
        }
        if (d.draftId === target.draftId) {
          return {
            ...d,
            imageKey: source.imageKey,
            autoAttachedImage: false,
            imageSource: source.imageSource || 'document_extraction',
            imageMatchStatus: 'manual',
            imageConfidence: 1,
            imageMatchReason: `Dipindahkan dari ${source.subchapterTitle || 'soal lain'}.`,
            needsImageReview: false,
          };
        }
        return d;
      })
    );
    setStatusMessage(`Gambar berhasil dipindahkan ke Soal #${targetIdx + 1}.`);
  };

  const handleAttachEmbeddedImage = async (img: ExtractedEmbeddedImage) => {
    const targetDraft = checkedDrafts[assignEmbeddedTargetIdx];
    if (!targetDraft) {
      setErrorMessage('Tambahkan minimal 1 draf soal terlebih dahulu sebelum memasang gambar.');
      return;
    }
    if (img.uploadedUrl && isCloudImageReference(img.uploadedUrl)) {
      updateDraft(targetDraft.draftId, (d) => ({
        ...d,
        imageKey: img.uploadedUrl!,
        autoAttachedImage: false,
        imageSource: 'document_extraction',
        imageMatchStatus: 'manual',
        imageConfidence: 1,
        imageMatchReason: `Dipasang dari galeri dokumen (${img.label}).`,
        needsImageReview: false,
      }));
      setEmbeddedImages((prev) =>
        prev.map((it) => {
          if (it.id !== img.id) return it;
          const prevNums = it.matchedQuestionNumbers ?? [];
          const nextNum = assignEmbeddedTargetIdx + 1;
          return {
            ...it,
            matchedQuestionNumbers: prevNums.includes(nextNum)
              ? prevNums
              : [...prevNums, nextNum].sort((a, b) => a - b),
          };
        })
      );
      setStatusMessage(`Gambar "${img.label}" berhasil dipasang ke Soal #${assignEmbeddedTargetIdx + 1}.`);
      return;
    }
    await handleUploadImageForDraft(targetDraft.draftId, img.file);
  };

  const handleAddManualDraft = () => {
    const newDraft: QuestionImportDraft = {
      draftId: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      subjectId: targetSubjectId,
      grade: targetGrade,
      chapterTitle: targetChapter.trim() || 'Bab 1: Materi Utama',
      subchapterTitle: `Soal #${drafts.length + 1}`,
      type: 'multiple-choice',
      difficulty: 'sedang',
      weight: 10,
      question: '',
      storyContext: '',
      imageKey: '',
      options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
      matchingLeft: [],
      matchingRight: [],
      answerKey: { correctIndex: 0 },
      explanation: '',
      published: true,
      hasAnswerKey: true,
      needsKeyReview: false,
      selectedForPublish: true,
      sourceFileId: currentFileRecord?.fileId,
      sourceFileName: currentFileRecord?.originalName,
    };
    setDrafts((prev) => [...prev, newDraft]);
  };

  const handleRemoveDraft = (draftId: string) => {
    setDrafts((prev) => prev.filter((d) => d.draftId !== draftId));
  };

  const handlePublishSelectedDrafts = async () => {
    setErrorMessage('');
    setStatusMessage('');

    const selected = checkedDrafts.filter((d) => d.selectedForPublish);
    if (selected.length === 0) {
      setErrorMessage('Pilih minimal satu draf soal untuk divalidasi dan disimpan ke Bank Soal.');
      return;
    }

    // Strict validation gate: block publish if any selected draft has validation errors
    const invalidDrafts = selected.filter((d) => !validationMap[d.draftId]?.valid);
    if (invalidDrafts.length > 0) {
      const firstInvalid = invalidDrafts[0];
      const firstErr = validationMap[firstInvalid.draftId]?.errors[0] ?? 'Isian belum lengkap.';
      setErrorMessage(
        `${invalidDrafts.length} soal terpilih belum lolos validasi (contoh: "${
          firstInvalid.question.slice(0, 40) || 'Pertanyaan kosong'
        }" — ${firstErr}). Lengkapi semua soal terpilih atau hapus centangnya sebelum menyimpan.`
      );
      return;
    }

    setIsPublishing(true);
    setProgress({
      phase: 'publishing',
      percent: 10,
      label: `Menyimpan ${selected.length} soal tervalidasi ke Bank Soal Cloud...`,
    });

    let savedCount = 0;
    const failedMessages: string[] = [];
    const savedIds = new Set<string>();

    try {
      for (let i = 0; i < selected.length; i += 1) {
        const draft = selected[i];
        const input = draftToQuestionInput(draft);
        const res = await onSaveQuestion({ input });
        if (res.ok) {
          savedCount += 1;
          savedIds.add(draft.draftId);
        } else {
          failedMessages.push(`Soal #${i + 1}: ${res.message}`);
        }
        setProgress({
          phase: 'publishing',
          percent: Math.round(((i + 1) / selected.length) * 100),
          label: `Menyimpan ke Bank Soal (${i + 1}/${selected.length})...`,
        });
      }

      // Update publishedCount in Cloud Firestore file archive
      if (currentFileRecord && savedCount > 0 && onSaveUploadedFile) {
        const updatedRecord: UploadedFileRecord = {
          ...currentFileRecord,
          publishedCount: currentFileRecord.publishedCount + savedCount,
        };
        setCurrentFileRecord(updatedRecord);
        await onSaveUploadedFile(updatedRecord);
      }

      // Remove successfully saved drafts from pending review queue
      setDrafts((prev) => prev.filter((d) => !savedIds.has(d.draftId)));

      if (failedMessages.length > 0) {
        setErrorMessage(
          `${savedCount} soal berhasil disimpan, namun ${failedMessages.length} soal gagal: ${failedMessages[0]}`
        );
      } else {
        setStatusMessage(
          `${savedCount} soal tervalidasi berhasil disimpan ke Bank Soal Cloud dan siap diakses dari perangkat mana pun!`
        );
      }
      setProgress({
        phase: 'done',
        percent: 100,
        label: `${savedCount} soal berhasil masuk ke Bank Soal!`,
      });
      if (savedCount > 0 && onImportCompleted) {
        onImportCompleted(savedCount);
      }
    } finally {
      setIsPublishing(false);
    }
  };

  const isBusy =
    progress.phase === 'validating' ||
    progress.phase === 'uploading_storage' ||
    progress.phase === 'extracting' ||
    progress.phase === 'detecting_images' ||
    progress.phase === 'matching_ai' ||
    progress.phase === 'validating_ai' ||
    isPublishing;

  const needsReviewCount = useMemo(
    () => checkedDrafts.filter((d) => d.imageMatchStatus === 'needs_review' || d.needsImageReview).length,
    [checkedDrafts]
  );

  return (
    <div className="space-y-6">
      {/* 1. Upload dokumen soal & Alur AI Vision 3 Tahap */}
      <GameCard tint="white" padding="lg">
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-extrabold text-white">
                  1
                </span>
                Upload dokumen soal
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                Unggah satu file soal (PDF, DOCX, DOC, JPG, PNG, WEBP, XLSX, atau PPTX). Sistem akan membaca teks, memisahkan soal, mengekstrak gambar asli dari dokumen, dan memasangkannya otomatis di perangkat Anda.
              </p>
            </div>
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => questionUploadService.downloadOfficialQuestionExcelTemplate()}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Template Excel (.xlsx)
            </GameButton>
          </div>

          {/* Default Target Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4 border-t border-slate-100">
            <div>
              <label htmlFor="imp-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mata Pelajaran Default
              </label>
              <select
                id="imp-subject"
                value={targetSubjectId}
                onChange={(e) => setTargetSubjectId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-800 focus:bg-white transition-colors"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="imp-grade" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kelas SD Default
              </label>
              <select
                id="imp-grade"
                value={targetGrade}
                onChange={(e) => {
                  userChangedGradeRef.current = true;
                  setTargetGrade(Number(e.target.value));
                }}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-800 focus:bg-white transition-colors"
              >
                {allowedGrades.map((g) => (
                  <option key={g} value={g}>
                    Kelas {g} SD
                  </option>
                ))}
              </select>
              {typeof linkedChildGrade === 'number' && targetGrade !== linkedChildGrade && (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-semibold text-amber-800">
                  <span>
                    {linkedChildName || 'Anak'} saat ini di Kelas {linkedChildGrade} SD.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      userChangedGradeRef.current = true;
                      setTargetGrade(linkedChildGrade);
                    }}
                    className="underline hover:text-amber-950"
                  >
                    Sesuaikan ke Kelas {linkedChildGrade}
                  </button>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="imp-chapter" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Bab Default
              </label>
              <input
                id="imp-chapter"
                type="text"
                value={targetChapter}
                onChange={(e) => setTargetChapter(e.target.value)}
                placeholder="Contoh: Bab 2: Perkalian & Pembagian"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-800 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Drag & Drop File Upload Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed px-6 py-7 sm:py-8 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/80'
                : 'border-slate-200 bg-slate-50/70 hover:border-blue-300 hover:bg-blue-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              id="bank-soal-file-input"
              type="file"
              accept=".pdf,.docx,.doc,.xlsx,.pptx,.jpg,.jpeg,.png,.webp"
              disabled={isBusy}
              onChange={(e) => handleFileInputChange(e.target.files)}
              className="sr-only"
            />
            <div className="mx-auto w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center mb-3">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="font-display font-bold text-base sm:text-lg text-slate-900">
              Tarik &amp; lepas file soal di sini, atau pilih dari perangkat
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              {SUPPORTED_BADGES.join(' · ')}
              <span aria-hidden="true"> — </span>
              Maks. 15 MB dokumen &amp; 5 MB gambar
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <GameButton
                variant="primary"
                size="md"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
                {isBusy ? 'Sedang Memproses...' : 'Pilih Dokumen Soal'}
              </GameButton>
              <GameButton variant="secondary" size="md" onClick={handleAddManualDraft} disabled={isBusy}>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Tambah Draf Manual
              </GameButton>
            </div>
          </div>

          {/* Staged Selected File Card with explicit Proses Otomatis CTA */}
          {(stagedFile || currentFileRecord) && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0 font-mono text-[11px] font-extrabold uppercase">
                  {(stagedFile?.name.split('.').pop() || currentFileRecord?.extension || 'DOC').slice(0, 4)}
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-slate-900 truncate">
                    {stagedFile ? stagedFile.name : currentFileRecord?.originalName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {stagedFile
                      ? `${formatFileSize(stagedFile.size)} · Siap diproses otomatis`
                      : `Dokumen berisi ${checkedDrafts.length} soal dan ${embeddedImages.length} gambar asli`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {stagedFile ? (
                  <>
                    <GameButton
                      variant="primary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void processSelectedFile(stagedFile, true)}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Proses Otomatis
                    </GameButton>
                    <GameButton
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setStagedFile(null)}
                    >
                      Ganti File
                    </GameButton>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Terunggah
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 2. AI mendeteksi dan memasangkan gambar */}
          {(progress.phase !== 'idle' || checkedDrafts.length > 0) && (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                    2
                  </span>
                  Ekstraksi &amp; pencocokan gambar otomatis
                </h3>
                {aiVisionStatus === 'skipped' && lastProcessedFile && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void processSelectedFile(lastProcessedFile, false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Proses Ulang
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 items-center gap-2 rounded-2xl bg-slate-50 border border-slate-100 py-3.5 px-4 text-center">
                <div className="flex flex-col items-center gap-1">
                  <FileText className="h-5 w-5 text-slate-700" aria-hidden="true" />
                  <span className="text-xs font-bold text-slate-800">Teks soal</span>
                </div>
                <div className="flex flex-col items-center justify-center">
                  <ArrowLeftRight
                    className={`h-5 w-5 text-emerald-600 ${isBusy ? 'animate-pulse' : ''}`}
                    aria-hidden="true"
                  />
                  {progress.percent > 0 && progress.phase !== 'idle' && (
                    <span className="font-mono text-[11px] font-bold text-slate-600 mt-0.5">
                      {progress.percent}%
                    </span>
                  )}
                </div>
                <div className="flex flex-col items-center gap-1">
                  <ImageIcon className="h-5 w-5 text-slate-700" aria-hidden="true" />
                  <span className="text-xs font-bold text-slate-800">Gambar asli</span>
                </div>
              </div>

              {/* 6-Stage Pipeline Indicator */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PIPELINE_STEPS.map((step, sIdx) => {
                  const st = getPipelineStepStatus(sIdx, progress.phase);
                  return (
                    <div
                      key={step.key}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold ${
                        st === 'done'
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                          : st === 'active'
                          ? 'border-blue-300 bg-blue-50 text-blue-800'
                          : st === 'error'
                          ? 'border-rose-300 bg-rose-50 text-rose-800'
                          : 'border-slate-200 bg-white text-slate-500'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          st === 'done'
                            ? 'bg-emerald-500'
                            : st === 'active'
                            ? 'bg-blue-600 animate-pulse'
                            : st === 'error'
                            ? 'bg-rose-500'
                            : 'bg-slate-300'
                        }`}
                      />
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>

              {progress.phase !== 'idle' && (
                <div className="space-y-1.5" role="status" aria-live="polite">
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        progress.phase === 'error'
                          ? 'bg-rose-500'
                          : progress.phase === 'done' || progress.phase === 'ready'
                          ? 'bg-emerald-500'
                          : 'bg-blue-600'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
                    />
                  </div>
                  <p className="text-xs font-semibold text-slate-600">{progress.label}</p>
                </div>
              )}
            </div>
          )}

          {/* Clear Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 border border-rose-300 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-900 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-bold">Terjadi Kendala Upload / Validasi</p>
                  <p className="font-normal text-rose-800">{errorMessage}</p>
                </div>
              </div>
              {lastProcessedFile && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void processSelectedFile(lastProcessedFile, true)}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Coba Lagi
                </GameButton>
              )}
            </div>
          )}

          {/* Success Banner */}
          {statusMessage && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-900 flex items-start gap-2.5"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Non-blocking Extraction Warnings */}
          {warnings.length > 0 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 space-y-1">
              <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                Catatan Ekstraksi &amp; Validasi AI
              </p>
              <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                {warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </GameCard>

      {/* 2. Extracted Text Preview & Embedded Images Gallery (DOCX / PPTX) */}
      {(extractedTextPreview || embeddedImages.length > 0) && (
        <GameCard tint="white" padding="md">
          <div className="space-y-4">
            {extractedTextPreview && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
                    Pratinjau Teks Hasil Ekstraksi
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowTextPreview((v) => !v)}
                    className="text-xs font-bold text-blue-700 hover:underline"
                  >
                    {showTextPreview ? 'Sembunyikan Teks' : 'Tampilkan Teks Asli'}
                  </button>
                </div>
                {showTextPreview && (
                  <pre className="mt-2 max-h-56 overflow-auto rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 whitespace-pre-wrap font-mono">
                    {extractedTextPreview}
                  </pre>
                )}
              </div>
            )}

            {embeddedImages.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <ImageIcon className="h-4 w-4 text-purple-600" aria-hidden="true" />
                    Gambar Terdeteksi di Dalam Dokumen ({embeddedImages.length})
                  </h3>
                  {checkedDrafts.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
                      <label htmlFor="embed-target-draft" className="font-bold text-slate-600">
                        Pasang ke:
                      </label>
                      <select
                        id="embed-target-draft"
                        value={assignEmbeddedTargetIdx}
                        onChange={(e) => setAssignEmbeddedTargetIdx(Number(e.target.value))}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-800"
                      >
                        {checkedDrafts.map((_, idx) => (
                          <option key={idx} value={idx}>
                            Draf Soal #{idx + 1}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                  {embeddedImages.map((img) => {
                    const matchedNums = img.matchedQuestionNumbers ?? [];
                    const isAutoAttached = matchedNums.length > 0;
                    return (
                      <div
                        key={img.id}
                        className={`rounded-xl border p-2 flex flex-col gap-2 ${
                          isAutoAttached
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <img
                          src={img.previewUrl}
                          alt={img.label}
                          className="w-full h-24 object-contain rounded-lg bg-white border border-slate-100"
                        />
                        <div className="space-y-0.5">
                          <p className="text-[11px] font-semibold text-slate-700 truncate" title={img.label}>
                            {img.label}
                          </p>
                          {isAutoAttached && (
                            <p className="text-[11px] font-bold text-emerald-700">
                              Terpasang di Soal {matchedNums.map((n) => `#${n}`).join(', ')}
                            </p>
                          )}
                        </div>
                        <GameButton
                          variant="secondary"
                          size="sm"
                          disabled={checkedDrafts.length === 0 || Boolean(uploadingImageForDraftId)}
                          onClick={() => void handleAttachEmbeddedImage(img)}
                        >
                          {isAutoAttached
                            ? `Pasang Ulang #${assignEmbeddedTargetIdx + 1}`
                            : `Pasang ke #${assignEmbeddedTargetIdx + 1}`}
                        </GameButton>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </GameCard>
      )}

      {/* 3. Preview soal otomatis */}
      {checkedDrafts.length > 0 && (
        <div className="space-y-4">
          <GameCard tint="white" padding="md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-extrabold text-white">
                    3
                  </span>
                  Preview soal otomatis ({checkedDrafts.length} Soal)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Periksa teks, gambar asli, kunci jawaban, dan tingkat keyakinan AI sebelum menyimpan ke Firebase.
                  {needsReviewCount > 0 && (
                    <span className="ml-1.5 font-bold text-amber-700">
                      ({needsReviewCount} perlu verifikasi gambar)
                    </span>
                  )}
                  {duplicateCount > 0 && (
                    <span className="ml-1.5 font-bold text-rose-700">
                      ({duplicateCount} mirip/duplikat)
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GameButton variant="secondary" size="sm" onClick={handleAddManualDraft}>
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Tambah Draf
                </GameButton>
                <GameButton
                  variant="success"
                  size="sm"
                  disabled={isPublishing || selectedCount === 0}
                  onClick={() => void handlePublishSelectedDrafts()}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {isPublishing
                    ? 'Menyimpan...'
                    : `Simpan Semua Soal (${validSelectedCount}/${selectedCount})`}
                </GameButton>
              </div>
            </div>
          </GameCard>

          <div className="space-y-4">
            {checkedDrafts.map((draft, idx) => {
              const validation = validationMap[draft.draftId] ?? { valid: false, errors: [] };
              const isUploadingImg = uploadingImageForDraftId === draft.draftId;
              const imgErr = draftImageError[draft.draftId];
              const isOptionType =
                draft.type === 'multiple-choice' ||
                draft.type === 'complex-multiple-choice' ||
                draft.type === 'image-based' ||
                draft.type === 'story-problem';
              const confPct =
                typeof draft.imageConfidence === 'number'
                  ? Math.round(draft.imageConfidence * 100)
                  : null;
              const isImgVerified =
                Boolean(draft.imageKey) &&
                draft.imageMatchStatus === 'verified' &&
                !draft.needsImageReview;
              const isImgNeedsReview =
                draft.imageMatchStatus === 'needs_review' || Boolean(draft.needsImageReview);
              const moveTargetIdx = moveTargetByDraftId[draft.draftId] ?? (idx + 1 < checkedDrafts.length ? idx + 1 : 0);

              return (
                <GameCard
                  key={draft.draftId}
                  tint={validation.valid && !isImgNeedsReview ? 'white' : 'yellow'}
                  padding="md"
                >
                  <div className="space-y-3.5">
                    {/* Draft Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                      <label className="inline-flex items-center gap-2 font-display font-bold text-sm text-slate-900">
                        <input
                          type="checkbox"
                          checked={draft.selectedForPublish}
                          onChange={(e) =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              selectedForPublish: e.target.checked,
                            }))
                          }
                          aria-label={`Pilih soal nomor ${idx + 1} untuk disimpan ke Firebase`}
                        />
                        <span>Soal {idx + 1}</span>
                        {draft.sourcePageNumber && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            · Hal {draft.sourcePageNumber}
                          </span>
                        )}
                      </label>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        {isImgVerified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-bold text-emerald-700">
                            Gambar cocok{confPct !== null ? ` · ${confPct}%` : ''}
                          </span>
                        )}
                        {isImgNeedsReview && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 font-bold text-amber-800">
                            Perlu Verifikasi{confPct !== null ? ` · ${confPct}%` : ''}
                          </span>
                        )}
                        {draft.imageKey && draft.imageMatchStatus === 'manual' && !draft.needsImageReview && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 font-bold text-blue-700">
                            Gambar manual
                          </span>
                        )}
                        {validation.valid ? (
                          <span className="font-semibold text-emerald-700">Lolos Validasi</span>
                        ) : (
                          <span className="font-semibold text-rose-700">
                            Perlu Dilengkapi ({validation.errors.length})
                          </span>
                        )}
                        {draft.duplicateReason && (
                          <span className="font-semibold text-amber-700">
                            Duplikat: {draft.duplicateReason}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              needsImageReview: !d.needsImageReview,
                              imageMatchStatus: !d.needsImageReview ? 'needs_review' : 'verified',
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-amber-700 font-semibold hover:bg-amber-50 transition-colors"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          {draft.needsImageReview ? 'Tandai Cocok' : 'Tandai Cek'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraft(draft.draftId)}
                          aria-label={`Hapus soal nomor ${idx + 1}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-700 font-semibold hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </div>

                    {/* Validation Error List */}
                    {!validation.valid && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 space-y-0.5">
                        <p className="font-bold">Belum memenuhi syarat masuk Bank Soal:</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {validation.errors.map((errText, errIdx) => (
                            <li key={errIdx}>{errText}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label
                          htmlFor={`d-subj-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Mata Pelajaran
                        </label>
                        <select
                          id={`d-subj-${draft.draftId}`}
                          value={draft.subjectId}
                          onChange={(e) =>
                            updateDraft(draft.draftId, (d) => ({ ...d, subjectId: e.target.value }))
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`d-grade-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Kelas SD
                        </label>
                        <select
                          id={`d-grade-${draft.draftId}`}
                          value={draft.grade}
                          onChange={(e) =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              grade: Number(e.target.value),
                            }))
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        >
                          {allowedGrades.map((g) => (
                            <option key={g} value={g}>
                              Kelas {g} SD
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor={`d-type-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Jenis Soal
                        </label>
                        <select
                          id={`d-type-${draft.draftId}`}
                          value={draft.type}
                          onChange={(e) =>
                            handleDraftTypeChange(
                              draft.draftId,
                              e.target.value as AssessmentQuestionType
                            )
                          }
                          className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        >
                          {EDITABLE_IMPORT_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {QUESTION_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor={`d-diff-${draft.draftId}`}
                            className="block text-[11px] font-bold text-slate-600 mb-1"
                          >
                            Kesulitan
                          </label>
                          <select
                            id={`d-diff-${draft.draftId}`}
                            value={draft.difficulty}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                difficulty: e.target.value as AssessmentDifficulty,
                              }))
                            }
                            className="w-full min-h-[38px] px-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                          >
                            {(['mudah', 'sedang', 'sulit'] as AssessmentDifficulty[]).map((lv) => (
                              <option key={lv} value={lv}>
                                {DIFFICULTY_LABELS[lv]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`d-weight-${draft.draftId}`}
                            className="block text-[11px] font-bold text-slate-600 mb-1"
                          >
                            Bobot
                          </label>
                          <input
                            id={`d-weight-${draft.draftId}`}
                            type="number"
                            min={1}
                            max={100}
                            value={draft.weight}
                            onChange={(e) =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                weight: Number(e.target.value) || 10,
                              }))
                            }
                            className="w-full min-h-[38px] px-2 rounded-xl border border-slate-200 bg-white font-mono text-xs font-bold"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Chapter & Subchapter */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor={`d-chap-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Bab
                        </label>
                        <input
                          id={`d-chap-${draft.draftId}`}
                          type="text"
                          value={draft.chapterTitle}
                          onChange={(e) =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              chapterTitle: e.target.value,
                            }))
                          }
                          className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`d-sub-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Submateri
                        </label>
                        <input
                          id={`d-sub-${draft.draftId}`}
                          type="text"
                          value={draft.subchapterTitle}
                          onChange={(e) =>
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              subchapterTitle: e.target.value,
                            }))
                          }
                          className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                      </div>
                    </div>

                    {/* Question Stem */}
                    <div>
                      <label
                        htmlFor={`d-q-${draft.draftId}`}
                        className="block text-[11px] font-bold text-slate-600 mb-1"
                      >
                        Pertanyaan Soal
                      </label>
                      <textarea
                        id={`d-q-${draft.draftId}`}
                        rows={2}
                        value={draft.question}
                        onChange={(e) =>
                          updateDraft(draft.draftId, (d) => ({ ...d, question: e.target.value }))
                        }
                        placeholder="Tuliskan teks pertanyaan soal..."
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    {/* Supporting Question Image (Auto-Extracted Original + Manual Swap/Move) */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <ImageIcon className="h-4 w-4 text-blue-600" aria-hidden="true" />
                          Gambar Pendukung Soal (JPG / JPEG / PNG / WEBP)
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer hover:bg-blue-700 transition-colors">
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            {isUploadingImg
                              ? `Mengunggah ${draftImageProgress}%...`
                              : draft.imageKey
                              ? 'Ganti Gambar'
                              : 'Tambah Gambar Manual'}
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                              disabled={isUploadingImg}
                              className="sr-only"
                              onChange={(e) => {
                                const imgFile = e.target.files?.[0];
                                if (imgFile) void handleUploadImageForDraft(draft.draftId, imgFile);
                                e.currentTarget.value = '';
                              }}
                            />
                          </label>
                          {draft.imageKey && checkedDrafts.length > 1 && (
                            <div className="inline-flex items-center gap-1">
                              <select
                                aria-label={`Pilih soal tujuan pemindahan gambar dari Soal ${idx + 1}`}
                                value={moveTargetIdx}
                                onChange={(e) =>
                                  setMoveTargetByDraftId((prev) => ({
                                    ...prev,
                                    [draft.draftId]: Number(e.target.value),
                                  }))
                                }
                                className="min-h-[30px] px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-700"
                              >
                                {checkedDrafts.map((_, tIdx) =>
                                  tIdx !== idx ? (
                                    <option key={tIdx} value={tIdx}>
                                      Ke Soal #{tIdx + 1}
                                    </option>
                                  ) : null
                                )}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleMoveImageToDraft(draft.draftId, moveTargetIdx)}
                                className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                              >
                                Pindahkan
                              </button>
                            </div>
                          )}
                          {draft.imageKey && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(draft.draftId, (d) => ({
                                  ...d,
                                  imageKey: '',
                                  autoAttachedImage: false,
                                  matchedImageToken: undefined,
                                  imageSource: 'none',
                                  imageMatchStatus: undefined,
                                  imageConfidence: undefined,
                                  imageMatchReason: undefined,
                                  needsImageReview: false,
                                }))
                              }
                              className="text-xs font-bold text-rose-600 hover:underline"
                            >
                              Hapus Gambar
                            </button>
                          )}
                        </div>
                      </div>

                      {isUploadingImg && (
                        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 transition-all duration-200"
                            style={{ width: `${Math.max(8, draftImageProgress)}%` }}
                          />
                        </div>
                      )}

                      {imgErr && (
                        <p role="alert" className="text-xs font-bold text-rose-700">
                          {imgErr}
                        </p>
                      )}

                      {isCloudImageReference(draft.imageKey) && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white rounded-xl p-2.5 border border-slate-200">
                          <QuestionImagePreview
                            imageKey={draft.imageKey}
                            alt={`Pratinjau gambar Soal ${idx + 1}`}
                            className="w-full sm:w-36 h-28 object-contain rounded-lg bg-slate-50 border border-slate-100 shrink-0"
                          />
                          <div className="min-w-0 flex-1 text-xs space-y-1">
                            <p
                              className={`font-bold ${
                                isImgNeedsReview ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              {draft.autoAttachedImage
                                ? 'Gambar otomatis diambil dari dokumen sumber.'
                                : draft.imageMatchStatus === 'manual'
                                ? 'Gambar dipasang manual & tersimpan di cloud.'
                                : 'Gambar soal tersimpan di cloud.'}
                            </p>
                            {draft.imageMatchReason && (
                              <p className="text-slate-600">{draft.imageMatchReason}</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Options & Answer Key */}
                    {isOptionType && (
                      <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                        <p className="text-xs font-bold text-slate-700">
                          Pilihan Jawaban & Kunci (
                          {draft.type === 'complex-multiple-choice'
                            ? 'Centang semua jawaban benar'
                            : 'Pilih 1 jawaban benar'}
                          )
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {draft.options.map((opt, optIdx) => {
                            const isChecked =
                              draft.type === 'complex-multiple-choice'
                                ? (draft.answerKey.correctIndices ?? []).includes(optIdx)
                                : draft.answerKey.correctIndex === optIdx;
                            return (
                              <div key={optIdx} className="flex items-center gap-2">
                                <input
                                  type={
                                    draft.type === 'complex-multiple-choice' ? 'checkbox' : 'radio'
                                  }
                                  name={`draft-key-${draft.draftId}`}
                                  checked={isChecked}
                                  onChange={() => {
                                    updateDraft(draft.draftId, (d) => {
                                      if (d.type === 'complex-multiple-choice') {
                                        const prev = d.answerKey.correctIndices ?? [];
                                        const next = prev.includes(optIdx)
                                          ? prev.filter((x) => x !== optIdx)
                                          : [...prev, optIdx].sort((a, b) => a - b);
                                        return { ...d, answerKey: { correctIndices: next } };
                                      }
                                      return { ...d, answerKey: { correctIndex: optIdx } };
                                    });
                                  }}
                                  aria-label={`Tandai pilihan ${String.fromCharCode(
                                    65 + optIdx
                                  )} sebagai kunci draf ${idx + 1}`}
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateDraft(draft.draftId, (d) => {
                                      const nextOpts = [...d.options];
                                      nextOpts[optIdx] = val;
                                      return { ...d, options: nextOpts };
                                    });
                                  }}
                                  placeholder={`Pilihan ${String.fromCharCode(65 + optIdx)}`}
                                  className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {draft.type === 'true-false' && (
                      <div className="rounded-xl bg-white border border-slate-200 p-3 flex items-center gap-4 text-xs font-bold">
                        <span className="text-slate-700">Kunci Jawaban:</span>
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="radio"
                            name={`draft-tf-${draft.draftId}`}
                            checked={draft.answerKey.correctBoolean === true}
                            onChange={() =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                answerKey: { correctBoolean: true },
                              }))
                            }
                          />
                          Benar
                        </label>
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="radio"
                            name={`draft-tf-${draft.draftId}`}
                            checked={draft.answerKey.correctBoolean === false}
                            onChange={() =>
                              updateDraft(draft.draftId, (d) => ({
                                ...d,
                                answerKey: { correctBoolean: false },
                              }))
                            }
                          />
                          Salah
                        </label>
                      </div>
                    )}

                    {draft.type === 'short-answer' && (
                      <div className="rounded-xl bg-white border border-slate-200 p-3">
                        <label
                          htmlFor={`d-short-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Kunci Isian Singkat (pisahkan variasi benar dengan koma)
                        </label>
                        <input
                          id={`d-short-${draft.draftId}`}
                          type="text"
                          value={(draft.answerKey.acceptedAnswers ?? []).join(', ')}
                          onChange={(e) => {
                            const list = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              answerKey: { acceptedAnswers: list },
                            }));
                          }}
                          placeholder="Contoh: 96, sembilan puluh enam"
                          className="w-full min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    )}

                    {draft.type === 'essay' && (
                      <div className="rounded-xl bg-white border border-slate-200 p-3">
                        <label
                          htmlFor={`d-essay-${draft.draftId}`}
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Acuan Jawaban / Kata Kunci Uraian
                        </label>
                        <input
                          id={`d-essay-${draft.draftId}`}
                          type="text"
                          value={draft.answerKey.sampleEssayAnswer ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const kws = val
                              .split(/[,|]/)
                              .map((s) => s.trim())
                              .filter((s) => s.length >= 2)
                              .slice(0, 6);
                            updateDraft(draft.draftId, (d) => ({
                              ...d,
                              answerKey: {
                                sampleEssayAnswer: val,
                                essayKeywords: kws,
                              },
                            }));
                          }}
                          placeholder="Contoh: fotosintesis membutuhkan cahaya matahari, air, dan karbon dioksida"
                          className="w-full min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    )}

                  </div>
                </GameCard>
              );
            })}
          </div>

          {/* Sticky-style bottom action bar matching reference mockup */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Siap disimpan ke Firebase ({validSelectedCount}/{selectedCount} soal siap)
            </span>
            <GameButton
              variant="success"
              size="md"
              disabled={isPublishing || selectedCount === 0}
              onClick={() => void handlePublishSelectedDrafts()}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isPublishing ? 'Menyimpan ke Database...' : 'Simpan Semua Soal'}
            </GameButton>
          </div>
        </div>
      )}

      {/* 4. Cloud File Archive (Synced across devices via Cloud Firestore + Firebase Storage) */}
      <GameCard tint="white" padding="lg">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="space-y-0.5">
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Download className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Arsip File Soal ({uploadedFiles.length})
              </h3>
              <p className="text-xs text-slate-600">
                File asli tersimpan di cloud dan dapat diunduh kembali kapan saja.
              </p>
            </div>
          </div>

          {uploadedFiles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
              Belum ada file soal yang diunggah. Unggah PDF, DOCX, DOC, JPG, PNG, WEBP, XLSX, atau PPTX di atas.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {uploadedFiles.map((rec) => {
                const subjName =
                  subjects.find((s) => s.id === rec.subjectId)?.name ?? rec.subjectId;
                return (
                  <div
                    key={rec.fileId}
                    className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="shrink-0 w-12 h-11 rounded-xl bg-blue-50 text-blue-700 font-mono text-[11px] font-bold uppercase flex items-center justify-center">
                        {rec.extension}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-display font-bold text-sm text-slate-900 truncate">
                          {rec.originalName}
                        </p>
                        <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="tabular-nums">{formatFileSize(rec.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>Kelas {rec.grade} {subjName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 tabular-nums">
                            {rec.publishedCount} soal masuk Bank Soal
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Diunggah oleh {rec.ownerName} · {formatShortDate(rec.createdAtMs)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pl-15 sm:pl-0">
                      {rec.downloadUrl && (
                        <button
                          type="button"
                          disabled={downloadingFileId === rec.fileId}
                          onClick={async () => {
                            setErrorMessage('');
                            setDownloadingFileId(rec.fileId);
                            try {
                              await downloadArchivedQuestionFile(rec);
                            } catch (err) {
                              setErrorMessage(
                                err instanceof Error
                                  ? err.message
                                  : 'Gagal mengunduh file asli dari cloud.'
                              );
                            } finally {
                              setDownloadingFileId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50 transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          {downloadingFileId === rec.fileId ? 'Mengunduh...' : 'Unduh'}
                        </button>
                      )}
                      {onDeleteUploadedFile &&
                        (!rec.ownerUid || rec.ownerUid === actorUid) &&
                        (confirmDeleteFileId === rec.fileId ? (
                          <div className="flex items-center gap-1.5">
                            <GameButton
                              variant="danger"
                              size="sm"
                              disabled={deletingFileId === rec.fileId}
                              onClick={async () => {
                                if (deletingFileId === rec.fileId) return;
                                setErrorMessage('');
                                setStatusMessage('');
                                setDeletingFileId(rec.fileId);
                                try {
                                  const res = await onDeleteUploadedFile(rec.fileId);
                                  if (res.ok) {
                                    setStatusMessage(res.message);
                                    setConfirmDeleteFileId(null);
                                  } else {
                                    setErrorMessage(
                                      res.message || 'Gagal menghapus arsip file dari cloud.'
                                    );
                                  }
                                } catch (err) {
                                  setErrorMessage(
                                    err instanceof Error
                                      ? err.message
                                      : 'Gagal menghapus arsip file dari cloud. Silakan coba lagi.'
                                  );
                                } finally {
                                  setDeletingFileId(null);
                                }
                              }}
                            >
                              {deletingFileId === rec.fileId ? 'Menghapus...' : 'Hapus'}
                            </GameButton>
                            <GameButton
                              variant="secondary"
                              size="sm"
                              disabled={deletingFileId === rec.fileId}
                              onClick={() => setConfirmDeleteFileId(null)}
                            >
                              Batal
                            </GameButton>
                          </div>
                        ) : (
                          <GameButton
                            variant="ghost"
                            size="sm"
                            aria-label={`Hapus arsip file ${rec.originalName}`}
                            onClick={() => setConfirmDeleteFileId(rec.fileId)}
                          >
                            <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                          </GameButton>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </GameCard>
    </div>
  );
}
