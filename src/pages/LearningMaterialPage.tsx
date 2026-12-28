import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Gamepad2,
  HelpCircle,
  Lightbulb,
  Sparkles,
  Square,
  Star,
  Video,
  Volume2,
} from 'lucide-react';
import { toSafeYoutubeEmbedUrl } from '../core/materialEngine';
import { GENERATED_ASSETS } from '../demo/assets';
import type { LearningMaterialRecord, SubjectChapter, SubjectData } from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { GameImage } from '../components/ui/GameImage';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SubjectArt, SubjectIcon } from '../components/ui/SubjectArt';

interface LearningMaterialPageProps {
  subject: SubjectData;
  chapter: SubjectChapter;
  materialRecord?: LearningMaterialRecord | null;
  nextMaterialRecord?: LearningMaterialRecord | null;
  isPreviewMode?: boolean;
  onBackToSubject: () => void;
  onOpenNextMaterial?: (material: LearningMaterialRecord) => void;
  onStartQuiz: () => void;
  onMaterialComplete?: (completedRecord?: LearningMaterialRecord) => void;
  onPlayChime: () => void;
}

type LessonSection = 'penjelasan' | 'contoh' | 'video' | 'ringkasan' | 'latihan';

export function LearningMaterialPage({
  subject,
  chapter,
  materialRecord,
  nextMaterialRecord,
  isPreviewMode = false,
  onBackToSubject,
  onOpenNextMaterial,
  onStartQuiz,
  onMaterialComplete,
  onPlayChime,
}: LearningMaterialPageProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedCheck, setSelectedCheck] = useState<number | null>(null);

  // State khusus tampilan materi Stage 5 (7 komponen lengkap interaktif)
  const [activeSection, setActiveSection] = useState<LessonSection>('penjelasan');
  const [revealedSteps, setRevealedSteps] = useState(1);
  const [checkedSummary, setCheckedSummary] = useState<Record<number, boolean>>({});
  const [practiceChoice, setPracticeChoice] = useState<number | null>(null);
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const toggleReadAloud = useCallback(
    (text: string) => {
      if (isSpeaking) {
        stopSpeech();
        return;
      }

      onPlayChime();

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }

      const cleanText = text.replace(/\s+/g, ' ').trim();
      if (!cleanText) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = 'id-ID';
        utterance.rate = 0.95;
        utterance.pitch = 1.02;

        const voices = window.speechSynthesis.getVoices();
        const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
        if (idVoice) {
          utterance.voice = idVoice;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [isSpeaking, onPlayChime, stopSpeech]
  );

  // Stop speech cleanly when unmounting or changing section/slide
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    stopSpeech();
  }, [activeSection, slideIndex, materialRecord?.materialId, stopSpeech]);

  // =========================================================================
  // MODE 1: MATERI SUBMATERI STAGE 5 (7 ELEMEN LENGKAP + INTERAKSI SERU)
  // =========================================================================
  if (materialRecord) {
    const hasVideo = Boolean(materialRecord.videoUrl && materialRecord.videoUrl.trim().length > 0);
    const youtubeEmbedUrl = hasVideo ? toSafeYoutubeEmbedUrl(materialRecord.videoUrl) : null;

    const sections: { id: LessonSection; label: string }[] = [
      { id: 'penjelasan', label: '1. Penjelasan' },
      { id: 'contoh', label: '2. Contoh Soal' },
      ...(hasVideo ? [{ id: 'video' as const, label: '3. Video' }] : []),
      { id: 'ringkasan', label: hasVideo ? '4. Ringkasan' : '3. Ringkasan' },
      { id: 'latihan', label: hasVideo ? '5. Latihan' : '4. Latihan' },
    ];

    const currentStepIdx = Math.max(0, sections.findIndex((s) => s.id === activeSection));
    const isLastSection = currentStepIdx === sections.length - 1;
    const isPracticeCorrect = practiceChoice === materialRecord.practiceCorrectIndex;

    const goToStep = (nextIdx: number) => {
      const target = sections[nextIdx];
      if (!target) return;
      onPlayChime();
      setActiveSection(target.id);
    };

    const handleSelectPractice = (idx: number) => {
      setPracticeChoice(idx);
      onPlayChime();
      if (idx === materialRecord.practiceCorrectIndex && !rewardClaimed && !isPreviewMode) {
        setRewardClaimed(true);
        onMaterialComplete?.(materialRecord);
      }
    };

    return (
      <div className="max-w-4xl mx-auto space-y-5 animate-pop-in">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToSubject}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke {subject.name}
          </button>

          <div className="flex items-center gap-2 text-xs font-bold">
            {isPreviewMode && (
              <span className="px-3 py-1 rounded-xl bg-purple-100 text-purple-800">
                Mode Pratinjau Orang Tua
              </span>
            )}
            <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-700 font-mono">
              Kelas {materialRecord.grade} SD · Bab {materialRecord.chapterNumber}
            </span>
          </div>
        </div>

        {/* Lesson Progress Bar */}
        <ProgressBar
          value={currentStepIdx + 1}
          max={sections.length}
          theme={subject.theme}
          label={`Submateri ${materialRecord.subchapterOrder}: ${materialRecord.subchapterTitle}`}
          showValue
        />

        {/* Quick Interactive Section Stepper */}
        <div
          role="tablist"
          aria-label="Bagian materi pembelajaran"
          className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-sm"
        >
          {sections.map((sec) => {
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onPlayChime();
                  setActiveSection(sec.id);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-display text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        {/* Main Interactive 3D Storyboard Card */}
        <GameCard tint="white" padding="none" className="overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            {/* Left 3D Visual Stage (Illustration + Mascot Guide) */}
            <div className="md:col-span-5 bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="rounded-2xl overflow-hidden aspect-[4/3] w-full shadow-md border-2 border-white">
                  <SubjectArt
                    subjectId={materialRecord.illustrationKey || subject.id}
                    title={materialRecord.title}
                    className="h-full w-full"
                  />
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 bg-white/80 rounded-xl px-3 py-2 border border-indigo-100">
                  <SubjectIcon icon={subject.icon} subjectId={subject.id} className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {subject.name} · {materialRecord.chapterTitle}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-white/95 p-3.5 border border-indigo-100">
                <GameImage
                  src={GENERATED_ASSETS.avatarRobotBuddy}
                  alt="Kiki Robo Pintar"
                  className="h-12 w-12 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-purple-700 flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Pesan Kiki Robo
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                    {activeSection === 'penjelasan' &&
                      'Baca perlahan sambil bayangkan gambarnya ya! Kamu pasti cepat paham.'}
                    {activeSection === 'contoh' &&
                      'Buka langkah demi langkah contoh soal untuk melihat cara penyelesaian yang rapi.'}
                    {activeSection === 'video' &&
                      'Tonton video singkat ini untuk memperdalam pemahamanmu!'}
                    {activeSection === 'ringkasan' &&
                      'Centang setiap poin ringkasan yang sudah kamu kuasai hari ini.'}
                    {activeSection === 'latihan' &&
                      'Saatnya uji pemahaman! Jawab benar untuk mendapatkan +25 XP dan 1 Bintang.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Interactive Content Stage */}
            <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-blue-600">
                      {materialRecord.subchapterTitle} · Kelas {materialRecord.grade} SD
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1 leading-tight">
                      {materialRecord.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      let narration = `${materialRecord.title}. ${materialRecord.explanation}`;
                      if (activeSection === 'contoh') {
                        narration = `Contoh soal: ${materialRecord.exampleQuestion}. Langkah penyelesaian: ${materialRecord.exampleSteps.join('. ')}. Jawaban: ${materialRecord.exampleAnswer}`;
                      } else if (activeSection === 'ringkasan') {
                        narration = `Ringkasan materi ${materialRecord.title}. ${materialRecord.summaryPoints.join('. ')}`;
                      } else if (activeSection === 'latihan') {
                        narration = `Latihan pemahaman. ${materialRecord.practicePrompt}. Pilihan jawaban: ${materialRecord.practiceOptions.join(', ')}`;
                      } else if (activeSection === 'video') {
                        narration = `Video pembelajaran untuk materi ${materialRecord.title}.`;
                      }
                      toggleReadAloud(narration);
                    }}
                    aria-pressed={isSpeaking}
                    aria-label={isSpeaking ? 'Hentikan suara bacaan materi' : 'Dengarkan materi dibacakan'}
                    title={isSpeaking ? 'Hentikan suara' : 'Dengarkan materi'}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${
                      isSpeaking
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                    }`}
                  >
                    {isSpeaking ? (
                      <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* SECTION 1: PENJELASAN */}
                {activeSection === 'penjelasan' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-blue-50/70 border border-blue-200/70 p-4 sm:p-5 space-y-2">
                      <h3 className="font-display text-sm font-bold text-blue-900 flex items-center gap-1.5">
                        <BookOpen className="h-4 w-4 text-blue-600" aria-hidden="true" />
                        Penjelasan Materi
                      </h3>
                      <p className="text-base text-slate-800 leading-relaxed whitespace-pre-line">
                        {materialRecord.explanation}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500">
                      Disusun oleh: <strong className="text-slate-700">{materialRecord.authorName}</strong>
                    </p>
                  </div>
                )}

                {/* SECTION 2: CONTOH SOAL INTERAKTIF */}
                {activeSection === 'contoh' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 space-y-1.5">
                      <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                        <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
                        Contoh Soal
                      </p>
                      <p className="font-display text-base sm:text-lg font-bold text-slate-900">
                        {materialRecord.exampleQuestion}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-xs font-bold text-slate-600">
                        Langkah Penyelesaian ({Math.min(revealedSteps, materialRecord.exampleSteps.length)}/
                        {materialRecord.exampleSteps.length} terbuka)
                      </p>
                      {materialRecord.exampleSteps.slice(0, revealedSteps).map((step, i) => (
                        <div
                          key={i}
                          className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-start gap-2.5 text-sm text-slate-800"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white font-mono text-xs font-bold">
                            {i + 1}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </div>
                      ))}

                      {revealedSteps < materialRecord.exampleSteps.length ? (
                        <GameButton
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            onPlayChime();
                            setRevealedSteps((prev) => prev + 1);
                          }}
                        >
                          Buka Langkah {revealedSteps + 1}
                        </GameButton>
                      ) : (
                        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-1">
                          <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                            Jawaban Akhir
                          </p>
                          <p className="font-display text-base font-bold text-emerald-950">
                            {materialRecord.exampleAnswer}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SECTION 3: VIDEO PEMBELAJARAN (JIKA TERSEDIA) */}
                {activeSection === 'video' && hasVideo && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-purple-800">
                      <Video className="h-4 w-4 text-purple-600" aria-hidden="true" />
                      Video Pembelajaran Pendukung
                    </div>
                    {youtubeEmbedUrl ? (
                      <div className="rounded-2xl overflow-hidden aspect-video w-full bg-slate-900 border border-slate-200 shadow-sm">
                        <iframe
                          src={youtubeEmbedUrl}
                          title={`Video pembelajaran ${materialRecord.title}`}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-purple-50 border border-purple-200 p-5 space-y-3">
                        <p className="text-sm text-slate-700">
                          Tautan video pembelajaran tersedia pada sumber belajar terverifikasi HTTPS berikut:
                        </p>
                        <a
                          href={materialRecord.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 text-white font-display text-sm font-bold hover:bg-purple-700"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          Buka Video Pembelajaran
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {/* SECTION 4: RINGKASAN INTERAKTIF */}
                {activeSection === 'ringkasan' && (
                  <div className="space-y-3">
                    <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                      <ClipboardCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                      Ringkasan Materi (Klik untuk Menandai Paham!)
                    </h3>
                    <div className="space-y-2.5">
                      {materialRecord.summaryPoints.map((point, idx) => {
                        const checked = Boolean(checkedSummary[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              onPlayChime();
                              setCheckedSummary((prev) => ({ ...prev, [idx]: !prev[idx] }));
                            }}
                            aria-pressed={checked}
                            className={`w-full text-left rounded-2xl border p-3.5 flex items-start gap-3 transition-colors ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-amber-50/60 border-amber-200/80 text-slate-800 hover:bg-amber-50'
                            }`}
                          >
                            <CheckCircle2
                              className={`h-5 w-5 shrink-0 mt-0.5 ${
                                checked ? 'text-emerald-600' : 'text-amber-400'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="text-sm font-medium leading-relaxed">{point}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SECTION 5: LATIHAN PEMAHAMAN INTERAKTIF */}
                {activeSection === 'latihan' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-4 sm:p-5 space-y-3.5">
                      <p className="text-xs font-bold text-indigo-700 flex items-center gap-1.5">
                        <HelpCircle className="h-4 w-4" aria-hidden="true" />
                        Latihan Pemahaman Submateri
                      </p>
                      <p className="font-display text-base sm:text-lg font-bold text-slate-900">
                        {materialRecord.practicePrompt}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {materialRecord.practiceOptions.map((opt, idx) => {
                          const picked = practiceChoice === idx;
                          const isCorrect = idx === materialRecord.practiceCorrectIndex;
                          return (
                            <button
                              key={`${opt}-${idx}`}
                              type="button"
                              onClick={() => handleSelectPractice(idx)}
                              className={`min-h-[46px] px-4 py-2.5 rounded-xl font-display font-semibold text-sm text-left transition-all ${
                                picked
                                  ? isCorrect
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'bg-amber-500 text-white'
                                  : 'bg-white text-slate-800 border border-indigo-200 hover:bg-indigo-100'
                              }`}
                            >
                              <span className="font-mono font-bold mr-2">
                                {String.fromCharCode(65 + idx)}.
                              </span>
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {practiceChoice !== null && (
                        <div
                          role="status"
                          className={`rounded-xl p-3.5 text-sm font-semibold flex items-start gap-2.5 ${
                            isPracticeCorrect
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {isPracticeCorrect ? (
                            <Star className="h-5 w-5 fill-amber-400 text-amber-500 shrink-0 mt-0.5" />
                          ) : (
                            <Lightbulb className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p>
                              {isPracticeCorrect
                                ? materialRecord.practiceFeedbackCorrect
                                : materialRecord.practiceFeedbackRetry}
                            </p>
                            {isPracticeCorrect && rewardClaimed && !isPreviewMode && (
                              <p className="text-xs font-bold text-emerald-700 mt-1">
                                +25 XP & +1 Bintang telah disimpan ke profil belajarmu!
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Stepper Controls */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <GameButton
                  variant="secondary"
                  size="md"
                  disabled={currentStepIdx === 0}
                  onClick={() => goToStep(currentStepIdx - 1)}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Sebelumnya
                </GameButton>

                {!isLastSection ? (
                  <GameButton
                    variant="primary"
                    size="md"
                    onClick={() => goToStep(currentStepIdx + 1)}
                  >
                    Lanjut: {sections[currentStepIdx + 1]?.label}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </GameButton>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {nextMaterialRecord && onOpenNextMaterial && (
                      <GameButton
                        variant="primary"
                        size="md"
                        onClick={() => onOpenNextMaterial(nextMaterialRecord)}
                      >
                        Submateri Berikutnya
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </GameButton>
                    )}
                    {!isPreviewMode && (
                      <GameButton
                        variant="success"
                        size="md"
                        onClick={() => {
                          if (!rewardClaimed) {
                            setRewardClaimed(true);
                            onMaterialComplete?.(materialRecord);
                          }
                          onStartQuiz();
                        }}
                      >
                        <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                        Uji Kuis Bab
                      </GameButton>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </GameCard>
      </div>
    );
  }

  // =========================================================================
  // MODE 2: RINGKASAN BAB FALLBACK (KARTU SLIDE)
  // =========================================================================
  const slides = chapter.slides;
  const activeSlide = slides[slideIndex] ?? slides[0];
  const isLastSlide = slideIndex === slides.length - 1;

  const handleNext = () => {
    onPlayChime();
    if (!isLastSlide) {
      setSlideIndex((prev) => prev + 1);
      setSelectedCheck(null);
    }
  };

  const handlePrev = () => {
    onPlayChime();
    if (slideIndex > 0) {
      setSlideIndex((prev) => prev - 1);
      setSelectedCheck(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-pop-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToSubject}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700 min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke {subject.name}
        </button>

        <span className="text-sm font-semibold text-slate-600 font-mono tabular-nums">
          Kartu {slideIndex + 1} dari {slides.length}
        </span>
      </div>

      <ProgressBar
        value={slideIndex + 1}
        max={slides.length}
        theme={subject.theme}
        label={`Materi Bab ${chapter.number}: ${chapter.title}`}
        showValue
      />

      <GameCard tint="white" padding="none" className="overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 bg-gradient-to-br from-blue-50 to-purple-50 p-5 flex flex-col justify-between gap-4">
            <div className="rounded-2xl overflow-hidden aspect-[4/3] w-full shadow-md border-2 border-white">
              <SubjectArt subjectId={subject.id} title={activeSlide.title} className="h-full w-full" />
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/90 p-3.5 border border-indigo-100">
              <GameImage
                src={GENERATED_ASSETS.avatarRobotBuddy}
                alt="Kiki Robo Pintar"
                className="h-12 w-12 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-purple-700 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Tahukah Kamu?
                </p>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{activeSlide.funFact}</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-blue-600">
                    {subject.name} · Bab {chapter.number}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                    {activeSlide.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toggleReadAloud(
                      `${activeSlide.title}. ${activeSlide.summary}. Poin penting: ${activeSlide.keyPoints.join('. ')}`
                    )
                  }
                  aria-pressed={isSpeaking}
                  aria-label={isSpeaking ? 'Hentikan suara bacaan materi' : 'Dengarkan materi dibacakan'}
                  title={isSpeaking ? 'Hentikan suara' : 'Dengarkan materi'}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${
                    isSpeaking
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                  }`}
                >
                  {isSpeaking ? (
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>

              <p className="text-base text-slate-700 leading-relaxed">{activeSlide.summary}</p>

              <div className="rounded-2xl bg-amber-50/80 border border-amber-200/70 p-4 space-y-2.5">
                <h3 className="font-display text-sm font-bold text-amber-900 flex items-center gap-1.5">
                  <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  Poin Penting untuk Diingat
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {activeSlide.keyPoints.map((point, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {activeSlide.interactiveCheck && (
                <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/80 p-4 space-y-3">
                  <p className="font-display text-sm font-bold text-indigo-950">
                    {activeSlide.interactiveCheck.prompt}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activeSlide.interactiveCheck.options.map((opt, idx) => {
                      const picked = selectedCheck === idx;
                      const isCorrect = idx === activeSlide.interactiveCheck?.correctIndex;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setSelectedCheck(idx);
                            onPlayChime();
                          }}
                          className={`min-h-[42px] px-4 py-2 rounded-xl font-display font-semibold text-sm transition-all ${
                            picked
                              ? isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-500 text-white'
                              : 'bg-white text-slate-800 border border-indigo-200 hover:bg-indigo-100'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {selectedCheck !== null && (
                    <p
                      className={`text-xs font-semibold ${
                        selectedCheck === activeSlide.interactiveCheck.correctIndex
                          ? 'text-emerald-700'
                          : 'text-amber-800'
                      }`}
                    >
                      {selectedCheck === activeSlide.interactiveCheck.correctIndex
                        ? activeSlide.interactiveCheck.feedbackCorrect
                        : activeSlide.interactiveCheck.feedbackRetry}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <GameButton variant="secondary" size="md" disabled={slideIndex === 0} onClick={handlePrev}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Sebelumnya
              </GameButton>

              {isLastSlide ? (
                <GameButton
                  variant="success"
                  size="md"
                  onClick={() => {
                    onMaterialComplete?.();
                    onStartQuiz();
                  }}
                >
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                  Lanjut ke Kuis Bab Ini
                </GameButton>
              ) : (
                <GameButton variant="primary" size="md" onClick={handleNext}>
                  Kartu Berikutnya
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </GameButton>
              )}
            </div>
          </div>
        </div>
      </GameCard>
    </div>
  );
}
