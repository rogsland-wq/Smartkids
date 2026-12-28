import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Calculator,
  CheckCircle2,
  Flame,
  Gamepad2,
  Heart,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  calculateEduGameRewards,
  EDU_GAME_CATALOG,
  generateMathGameRounds,
  generateMemoryGameDeck,
  generateQuickFactRounds,
  type EduGameCatalogItem,
  type MathGameRound,
  type MemoryCardTile,
  type QuickFactRound,
} from '../core/eduGamesEngine';
import type { AppPage, EduGameId, EduGameResult } from '../types/app';
import { GameButton } from '../components/ui/GameButton';
import { GameCard } from '../components/ui/GameCard';
import { ProgressBar } from '../components/ui/ProgressBar';

interface EducationalGamesPageProps {
  studentGrade: number;
  studentName: string;
  totalStars: number;
  onGameComplete: (result: EduGameResult) => void;
  onNavigate: (page: AppPage) => void;
}

const GAME_ICON: Record<EduGameId, typeof Calculator> = {
  'hitung-cepat': Calculator,
  'memori-ilmu': Brain,
  'fakta-kilat': Zap,
};

const GAME_ACCENT: Record<
  EduGameCatalogItem['accentTheme'],
  { cardTint: 'blue' | 'purple' | 'green'; badge: string; iconBg: string; btn: 'primary' | 'purple' | 'success' }
> = {
  blue: {
    cardTint: 'blue',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    iconBg: 'from-blue-500 to-indigo-600 shadow-[0_4px_0_0_#1D4ED8]',
    btn: 'primary',
  },
  purple: {
    cardTint: 'purple',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
    iconBg: 'from-violet-500 to-purple-700 shadow-[0_4px_0_0_#5B21B6]',
    btn: 'purple',
  },
  emerald: {
    cardTint: 'green',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    iconBg: 'from-emerald-500 to-teal-600 shadow-[0_4px_0_0_#047857]',
    btn: 'success',
  },
};

export function EducationalGamesPage({
  studentGrade,
  studentName,
  totalStars,
  onGameComplete,
  onNavigate,
}: EducationalGamesPageProps) {
  const [activeGameId, setActiveGameId] = useState<EduGameId | null>(null);
  const [completedResult, setCompletedResult] = useState<EduGameResult | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  // --- Game 1: Balon Hitung Cepat ---
  const [mathRounds, setMathRounds] = useState<MathGameRound[]>([]);
  const [mathIndex, setMathIndex] = useState(0);
  const [mathLives, setMathLives] = useState(3);
  const [mathCorrect, setMathCorrect] = useState(0);
  const [mathCombo, setMathCombo] = useState(0);
  const [mathBestCombo, setMathBestCombo] = useState(0);
  const [mathSelected, setMathSelected] = useState<number | null>(null);
  const [mathShowHint, setMathShowHint] = useState(false);

  // --- Game 2: Kartu Memori Ilmu ---
  const [memoryDeck, setMemoryDeck] = useState<MemoryCardTile[]>([]);
  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);
  const [memoryLocked, setMemoryLocked] = useState(false);
  const flipTimeoutRef = useRef<number | null>(null);

  // --- Game 3: Tebak Fakta Kilat ---
  const [factRounds, setFactRounds] = useState<QuickFactRound[]>([]);
  const [factIndex, setFactIndex] = useState(0);
  const [factCorrect, setFactCorrect] = useState(0);
  const [factCombo, setFactCombo] = useState(0);
  const [factBestCombo, setFactBestCombo] = useState(0);
  const [factPicked, setFactPicked] = useState<boolean | null>(null);

  useEffect(() => {
    return () => {
      if (flipTimeoutRef.current !== null) {
        window.clearTimeout(flipTimeoutRef.current);
      }
    };
  }, []);

  const startGame = (gameId: EduGameId) => {
    if (flipTimeoutRef.current !== null) {
      window.clearTimeout(flipTimeoutRef.current);
      flipTimeoutRef.current = null;
    }
    startedAtRef.current = Date.now();
    setCompletedResult(null);
    setActiveGameId(gameId);

    if (gameId === 'hitung-cepat') {
      setMathRounds(generateMathGameRounds(studentGrade, 8));
      setMathIndex(0);
      setMathLives(3);
      setMathCorrect(0);
      setMathCombo(0);
      setMathBestCombo(0);
      setMathSelected(null);
      setMathShowHint(false);
    } else if (gameId === 'memori-ilmu') {
      setMemoryDeck(generateMemoryGameDeck(studentGrade));
      setFlippedIds([]);
      setMatchedPairIds([]);
      setMemoryMoves(0);
      setMemoryLocked(false);
    } else {
      setFactRounds(generateQuickFactRounds(studentGrade, 8));
      setFactIndex(0);
      setFactCorrect(0);
      setFactCombo(0);
      setFactBestCombo(0);
      setFactPicked(null);
    }
  };

  const finishGame = (
    gameMeta: EduGameCatalogItem,
    correctCount: number,
    totalRounds: number,
    bestCombo: number,
    efficiencyBonus = 0
  ) => {
    const durationSeconds = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
    const reward = calculateEduGameRewards({
      correctCount,
      totalRounds,
      bestCombo,
      efficiencyBonus,
    });
    const result: EduGameResult = {
      gameId: gameMeta.id,
      gameTitle: gameMeta.title,
      subjectId: gameMeta.subjectId,
      subjectName: gameMeta.subjectName,
      grade: studentGrade,
      score: reward.score,
      accuracyPercent: reward.accuracyPercent,
      correctCount,
      totalRounds,
      bestCombo,
      starsEarned: reward.starsEarned,
      xpEarned: reward.xpEarned,
      durationSeconds,
    };
    setCompletedResult(result);
    onGameComplete(result);
  };

  const handleMathAnswer = (option: number) => {
    if (mathSelected !== null) return;
    const current = mathRounds[mathIndex];
    if (!current) return;

    const isRight = option === current.correctAnswer;
    const nextCorrect = isRight ? mathCorrect + 1 : mathCorrect;
    const nextCombo = isRight ? mathCombo + 1 : 0;
    const nextBestCombo = Math.max(mathBestCombo, nextCombo);
    const nextLives = isRight ? mathLives : Math.max(0, mathLives - 1);

    setMathSelected(option);
    setMathCorrect(nextCorrect);
    setMathCombo(nextCombo);
    setMathBestCombo(nextBestCombo);
    setMathLives(nextLives);
  };

  const handleMathNext = () => {
    const gameMeta = EDU_GAME_CATALOG.find((g) => g.id === 'hitung-cepat')!;
    if (mathLives <= 0 || mathIndex + 1 >= mathRounds.length) {
      finishGame(gameMeta, mathCorrect, mathRounds.length, mathBestCombo);
      return;
    }
    setMathIndex((prev) => prev + 1);
    setMathSelected(null);
    setMathShowHint(false);
  };

  const handleMemoryFlip = (tile: MemoryCardTile) => {
    if (memoryLocked) return;
    if (matchedPairIds.includes(tile.pairId) || flippedIds.includes(tile.tileId)) return;

    const nextFlipped = [...flippedIds, tile.tileId];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = memoryMoves + 1;
      setMemoryMoves(nextMoves);
      const firstTile = memoryDeck.find((t) => t.tileId === nextFlipped[0]);
      const secondTile = memoryDeck.find((t) => t.tileId === nextFlipped[1]);

      if (firstTile && secondTile && firstTile.pairId === secondTile.pairId) {
        const nextMatched = [...matchedPairIds, firstTile.pairId];
        setMatchedPairIds(nextMatched);
        setFlippedIds([]);

        if (nextMatched.length === memoryDeck.length / 2) {
          const gameMeta = EDU_GAME_CATALOG.find((g) => g.id === 'memori-ilmu')!;
          const efficiencyBonus = nextMoves <= 8 ? 20 : nextMoves <= 11 ? 12 : 5;
          const accuracyScoreRounds = nextMoves <= 9 ? 6 : nextMoves <= 13 ? 5 : 4;
          finishGame(gameMeta, accuracyScoreRounds, 6, Math.max(1, 10 - nextMoves), efficiencyBonus);
        }
      } else {
        setMemoryLocked(true);
        flipTimeoutRef.current = window.setTimeout(() => {
          setFlippedIds([]);
          setMemoryLocked(false);
        }, 720);
      }
    }
  };

  const handleFactPick = (choice: boolean) => {
    if (factPicked !== null) return;
    const current = factRounds[factIndex];
    if (!current) return;

    const isRight = choice === current.isTrue;
    const nextCorrect = isRight ? factCorrect + 1 : factCorrect;
    const nextCombo = isRight ? factCombo + 1 : 0;
    const nextBest = Math.max(factBestCombo, nextCombo);

    setFactPicked(choice);
    setFactCorrect(nextCorrect);
    setFactCombo(nextCombo);
    setFactBestCombo(nextBest);
  };

  const handleFactNext = () => {
    const gameMeta = EDU_GAME_CATALOG.find((g) => g.id === 'fakta-kilat')!;
    if (factIndex + 1 >= factRounds.length) {
      finishGame(gameMeta, factCorrect, factRounds.length, factBestCombo);
      return;
    }
    setFactIndex((prev) => prev + 1);
    setFactPicked(null);
  };

  const activeGameMeta = activeGameId
    ? EDU_GAME_CATALOG.find((g) => g.id === activeGameId) ?? null
    : null;

  // =========================================================================
  // GAME SUMMARY SCREEN
  // =========================================================================
  if (completedResult && activeGameMeta) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-pop-in">
        <GameCard tint="yellow" padding="lg" className="text-center space-y-5">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_6px_0_0_#C2410C]">
            <Trophy className="h-10 w-10" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
              {activeGameMeta.title} · Kelas {studentGrade} SD
            </p>
            <h2 className="font-display text-3xl font-bold text-slate-900">
              {completedResult.score >= 90
                ? 'Luar Biasa!'
                : completedResult.score >= 70
                  ? 'Hebat Sekali!'
                  : 'Bagus, Terus Berlatih!'}
            </h2>
            <p className="text-sm text-slate-600">
              Poin dan bintangmu langsung ditambahkan ke level &amp; pencapaian {studentName}.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2" aria-label={`Meraih ${completedResult.starsEarned} dari 3 bintang`}>
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`h-10 w-10 transition-transform ${
                  n <= completedResult.starsEarned
                    ? 'fill-amber-400 text-amber-500 scale-110'
                    : 'text-slate-300'
                }`}
                aria-hidden="true"
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white border border-amber-200 p-3">
              <p className="text-xs font-semibold text-slate-500">Skor</p>
              <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
                {completedResult.score}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-amber-200 p-3">
              <p className="text-xs font-semibold text-slate-500">Hadiah XP</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                +{completedResult.xpEarned}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-amber-200 p-3">
              <p className="text-xs font-semibold text-slate-500">Bintang</p>
              <p className="font-mono text-2xl font-bold text-amber-600 tabular-nums">
                +{completedResult.starsEarned}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <GameButton variant="primary" size="md" onClick={() => startGame(activeGameMeta.id)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Main Lagi
            </GameButton>
            <GameButton
              variant="secondary"
              size="md"
              onClick={() => {
                setActiveGameId(null);
                setCompletedResult(null);
              }}
            >
              Pilih Game Lain
            </GameButton>
            <GameButton variant="purple" size="md" onClick={() => onNavigate('student-progress')}>
              Lihat Level &amp; Badge
            </GameButton>
          </div>
        </GameCard>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE GAME 1: BALON HITUNG CEPAT
  // =========================================================================
  if (activeGameId === 'hitung-cepat' && mathRounds[mathIndex]) {
    const round = mathRounds[mathIndex];
    const progressPct = Math.round(((mathIndex + (mathSelected !== null ? 1 : 0)) / mathRounds.length) * 100);
    const isCorrectSelection = mathSelected === round.correctAnswer;

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveGameId(null)}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-700 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Game Edukasi
          </button>

          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-orange-600">
              <Flame className="h-4 w-4 fill-orange-400" aria-hidden="true" />
              Kombo {mathCombo}
            </span>
            <span className="inline-flex items-center gap-1" aria-label={`Sisa nyawa ${mathLives} dari 3`}>
              {[1, 2, 3].map((n) => (
                <Heart
                  key={n}
                  className={`h-5 w-5 ${
                    n <= mathLives ? 'fill-rose-500 text-rose-500' : 'text-slate-300'
                  }`}
                  aria-hidden="true"
                />
              ))}
            </span>
          </div>
        </div>

        <ProgressBar
          value={progressPct}
          theme="blue"
          label={`Ronde ${mathIndex + 1} dari ${mathRounds.length}`}
          showValue
        />

        <GameCard tint="blue" padding="lg" className="space-y-6 text-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-bold text-blue-800 border border-blue-200">
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              Balon Hitung Cepat · Kelas {studentGrade} SD
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 py-3">
              {round.prompt}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3.5 max-w-lg mx-auto">
            {round.options.map((opt) => {
              const picked = mathSelected === opt;
              const isAnswer = opt === round.correctAnswer;
              let btnStyle =
                'bg-white hover:bg-blue-50 border-blue-200 text-slate-900 shadow-[0_5px_0_0_#BFDBFE]';
              if (mathSelected !== null) {
                if (isAnswer) {
                  btnStyle =
                    'bg-emerald-500 border-emerald-600 text-white shadow-[0_5px_0_0_#047857]';
                } else if (picked) {
                  btnStyle =
                    'bg-rose-500 border-rose-600 text-white shadow-[0_5px_0_0_#BE123C]';
                } else {
                  btnStyle = 'bg-white/70 border-slate-200 text-slate-400';
                }
              }

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={mathSelected !== null}
                  onClick={() => handleMathAnswer(opt)}
                  className={`min-h-[68px] rounded-2xl border-2 font-mono text-2xl font-bold transition-all active:translate-y-[2px] ${btnStyle}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {mathSelected === null ? (
            <div className="pt-1">
              {mathShowHint ? (
                <p className="text-xs sm:text-sm font-semibold text-blue-900 bg-white/90 border border-blue-200 rounded-xl px-4 py-2.5 inline-block">
                  Petunjuk: {round.hint}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setMathShowHint(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Butuh petunjuk?
                </button>
              )}
            </div>
          ) : (
            <div
              role="status"
              className={`rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-left ${
                isCorrectSelection
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {isCorrectSelection ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <p className="font-display font-bold text-sm">
                    {isCorrectSelection
                      ? 'Benar! Keren sekali!'
                      : `Hampir tepat! Jawaban yang benar adalah ${round.correctAnswer}.`}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">{round.hint}</p>
                </div>
              </div>
              <GameButton variant={isCorrectSelection ? 'success' : 'primary'} size="sm" onClick={handleMathNext}>
                {mathLives <= 0 || mathIndex + 1 >= mathRounds.length ? 'Lihat Skor' : 'Soal Berikutnya'}
              </GameButton>
            </div>
          )}
        </GameCard>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE GAME 2: KARTU MEMORI ILMU
  // =========================================================================
  if (activeGameId === 'memori-ilmu') {
    const totalPairs = memoryDeck.length / 2;
    const progressPct = totalPairs > 0 ? Math.round((matchedPairIds.length / totalPairs) * 100) : 0;

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveGameId(null)}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-purple-700 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Game Edukasi
          </button>

          <div className="flex items-center gap-4 text-sm font-bold text-slate-700">
            <span>
              Cocok: <strong className="font-mono text-purple-700">{matchedPairIds.length}/{totalPairs}</strong>
            </span>
            <span>
              Langkah: <strong className="font-mono text-blue-700">{memoryMoves}</strong>
            </span>
          </div>
        </div>

        <ProgressBar
          value={progressPct}
          theme="purple"
          label="Pasangkan semua konsep yang cocok!"
          showValue
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
          {memoryDeck.map((tile) => {
            const isMatched = matchedPairIds.includes(tile.pairId);
            const isRevealed = isMatched || flippedIds.includes(tile.tileId);

            return (
              <button
                key={tile.tileId}
                type="button"
                disabled={isRevealed || memoryLocked}
                onClick={() => handleMemoryFlip(tile)}
                aria-label={isRevealed ? `${tile.category}: ${tile.text}` : 'Buka kartu tertutup'}
                className={`min-h-[116px] rounded-2xl border-2 p-3 flex flex-col items-center justify-center text-center transition-all ${
                  isMatched
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-[0_4px_0_0_#6EE7B7]'
                    : isRevealed
                      ? 'bg-white border-purple-400 text-slate-900 shadow-[0_4px_0_0_#C4B5FD]'
                      : 'bg-gradient-to-br from-violet-500 to-purple-700 border-purple-800 text-white shadow-[0_5px_0_0_#4C1D95] hover:brightness-105 active:translate-y-[2px]'
                }`}
              >
                {isRevealed ? (
                  <>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 mb-1">
                      {tile.category}
                    </span>
                    <span className="font-display font-bold text-sm sm:text-base leading-snug">
                      {tile.text}
                    </span>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <Sparkles className="h-6 w-6 text-amber-300" aria-hidden="true" />
                    <span className="font-display text-xs font-bold opacity-90">Buka Kartu</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE GAME 3: TEBAK FAKTA KILAT
  // =========================================================================
  if (activeGameId === 'fakta-kilat' && factRounds[factIndex]) {
    const round = factRounds[factIndex];
    const progressPct = Math.round(((factIndex + (factPicked !== null ? 1 : 0)) / factRounds.length) * 100);
    const isRight = factPicked === round.isTrue;

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveGameId(null)}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-emerald-700 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Game Edukasi
          </button>
          <span className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-orange-600">
            <Flame className="h-4 w-4 fill-orange-400" aria-hidden="true" />
            Kombo {factCombo}
          </span>
        </div>

        <ProgressBar
          value={progressPct}
          theme="green"
          label={`Fakta ${factIndex + 1} dari ${factRounds.length}`}
          showValue
        />

        <GameCard tint="green" padding="lg" className="space-y-6 text-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              {round.topic} · Kelas {studentGrade} SD
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-relaxed max-w-xl mx-auto py-3">
              &ldquo;{round.statement}&rdquo;
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md mx-auto">
            <GameButton
              variant="success"
              size="lg"
              fullWidth
              disabled={factPicked !== null}
              onClick={() => handleFactPick(true)}
            >
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              BENAR
            </GameButton>
            <GameButton
              variant="danger"
              size="lg"
              fullWidth
              disabled={factPicked !== null}
              onClick={() => handleFactPick(false)}
            >
              <XCircle className="h-5 w-5" aria-hidden="true" />
              SALAH
            </GameButton>
          </div>

          {factPicked !== null && (
            <div
              role="status"
              className={`rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-left ${
                isRight
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border border-rose-200 text-rose-900'
              }`}
            >
              <div className="space-y-0.5">
                <p className="font-display font-bold text-sm">
                  {isRight ? 'Tebakanmu Tepat!' : 'Yuk simak fakta sebenarnya:'}
                </p>
                <p className="text-xs sm:text-sm leading-relaxed">{round.explanation}</p>
              </div>
              <GameButton variant="primary" size="sm" onClick={handleFactNext}>
                {factIndex + 1 >= factRounds.length ? 'Lihat Hasil' : 'Fakta Selanjutnya'}
              </GameButton>
            </div>
          )}
        </GameCard>
      </div>
    );
  }

  // =========================================================================
  // GAME HUB LOBBY
  // =========================================================================
  return (
    <div className="space-y-6">
      <GameCard tint="purple" padding="lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-purple-200 px-3.5 py-1 text-xs font-bold text-purple-800">
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
              Game Edukasi SD · Kelas {studentGrade}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Belajar Sambil Bermain, {studentName}!
            </h2>
            <p className="text-sm text-slate-700 max-w-2xl">
              Pilih game interaktif favoritmu untuk melatih berhitung, daya ingat, dan wawasan ilmu. Setiap sesi yang selesai menambah XP dan bintang prestasimu!
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 rounded-2xl bg-white border border-purple-200 px-4 py-3">
            <Star className="h-7 w-7 fill-amber-400 text-amber-500" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-bold text-slate-500">Total Bintangmu</p>
              <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">{totalStars}</p>
            </div>
          </div>
        </div>
      </GameCard>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {EDU_GAME_CATALOG.map((game) => {
          const Icon = GAME_ICON[game.id];
          const style = GAME_ACCENT[game.accentTheme];
          return (
            <GameCard
              key={game.id}
              tint={style.cardTint}
              padding="lg"
              className="flex flex-col justify-between gap-5"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-white ${style.iconBg}`}
                  >
                    <Icon className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${style.badge}`}>
                    {game.badgeLabel}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-xl font-bold text-slate-900">{game.title}</h3>
                  <p className="text-xs font-bold text-slate-600">
                    {game.subjectName} · ~{game.estimatedMinutes} menit · Kelas {studentGrade} SD
                  </p>
                  <p className="text-sm text-slate-700 leading-relaxed pt-1">{game.subtitle}</p>
                </div>

                <div className="rounded-2xl bg-white/85 border border-white px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Cara main:</strong> {game.howToPlay}
                </div>
              </div>

              <GameButton
                variant={style.btn}
                size="md"
                fullWidth
                onClick={() => startGame(game.id)}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Mainkan Sekarang
              </GameButton>
            </GameCard>
          );
        })}
      </div>
    </div>
  );
}
